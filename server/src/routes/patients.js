import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { getDb, getDoctorPatient } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { hashPassword } from '../utils/password.js';
import { sendEmail } from '../services/mailer.js';
import { buildPatientReport } from '../services/reportService.js';

const router = express.Router();

const RISK_RANK = { red: 3, yellow: 2, green: 1, none: 0 };

const createPatientSchema = z.object({
  name: z.string().trim().min(2, 'Patient name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(5, 'Phone number is required'),
  password: z
    .string()
    .optional()
    .refine((val) => !val || val.length >= 8, 'Password must be at least 8 characters if provided'),
});

const contactBodySchema = z.object({
  method: z.enum(['phone', 'mailto', 'careloop_email']),
  subject: z.string().trim().max(200).optional(),
  message: z.string().trim().max(2000).optional(),
});

router.get('/', requireAuth, requireRole('doctor'), (req, res) => {
  const db = getDb();
  const patients = db
    .prepare(
      "SELECT id, name, email, phone, doctor_id FROM users WHERE role = 'patient' AND doctor_id = ? ORDER BY id ASC"
    )
    .all(req.user.id);

  const getLatestPlan = db.prepare(`
    SELECT id, condition, status, day_number, day_started_at, created_at
    FROM care_plans
    WHERE patient_id = ?
    ORDER BY id DESC
    LIMIT 1
  `);

  const getLatestCheckin = db.prepare(`
    SELECT id, day_number, risk_level, triggered_rules_json, missed, created_at
    FROM checkins
    WHERE patient_id = ?
    ORDER BY id DESC
    LIMIT 1
  `);

  const enriched = patients.map((p) => {
    const latestPlan = getLatestPlan.get(p.id) || null;
    const latestCheckin = getLatestCheckin.get(p.id) || null;
    const riskLevel = latestCheckin ? latestCheckin.risk_level : 'none';
    const triggeredRules = latestCheckin
      ? JSON.parse(latestCheckin.triggered_rules_json || '[]')
      : [];

    return {
      ...p,
      latest_plan: latestPlan,
      latest_checkin: latestCheckin
        ? {
            id: latestCheckin.id,
            day_number: latestCheckin.day_number,
            risk_level: latestCheckin.risk_level,
            triggered_rules: triggeredRules,
            missed: Boolean(latestCheckin.missed),
            created_at: latestCheckin.created_at,
          }
        : null,
      risk_level: riskLevel,
    };
  });

  // Sort red > yellow > green > none (no check-ins yet)
  enriched.sort((a, b) => RISK_RANK[b.risk_level] - RISK_RANK[a.risk_level]);

  res.json({ patients: enriched });
});

router.post('/', requireAuth, requireRole('doctor'), (req, res) => {
  const parsed = createPatientSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid patient details',
      details: parsed.error.issues,
    });
  }

  const { name, email, phone, password } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
    .get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const generated = !password;
  const rawPassword = password || crypto.randomBytes(6).toString('base64url');

  const insertRes = db
    .prepare(
      "INSERT INTO users (name, email, password_hash, role, doctor_id, phone) VALUES (?, ?, ?, 'patient', ?, ?)"
    )
    .run(name.trim(), normalizedEmail, hashPassword(rawPassword), req.user.id, phone.trim());

  const created = db
    .prepare('SELECT id, name, email, phone, role, doctor_id FROM users WHERE id = ?')
    .get(insertRes.lastInsertRowid);

  return res.status(201).json({
    patient: created,
    temporary_password: generated ? rawPassword : null,
  });
});

router.get('/:id/checkins', requireAuth, requireRole('doctor'), (req, res) => {
  const patientId = Number(req.params.id);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Invalid patient id' });
  }

  const db = getDb();
  const patient = getDoctorPatient(db, req.user.id, patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  const planRow = db
    .prepare(
      `SELECT *
       FROM care_plans
       WHERE patient_id = ?
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(patientId);

  const checkinsRows = db
    .prepare(
      `SELECT id, care_plan_id, day_number, answers_json, risk_level, triggered_rules_json, missed, created_at
       FROM checkins
       WHERE patient_id = ?
       ORDER BY id DESC`
    )
    .all(patientId);

  const alertsRows = db
    .prepare(
      `SELECT id, checkin_id, level, reason, email_status, acknowledged, acknowledged_at, created_at
       FROM alerts
       WHERE patient_id = ?
       ORDER BY id DESC`
    )
    .all(patientId)
    .map((a) => ({ ...a, acknowledged: Boolean(a.acknowledged) }));

  const contactRows = db
    .prepare(
      `SELECT cl.id, cl.method, cl.note, cl.created_at, u.name AS doctor_name
       FROM contact_log cl
       JOIN users u ON u.id = cl.doctor_id
       WHERE cl.patient_id = ?
       ORDER BY cl.id DESC`
    )
    .all(patientId);

  return res.json({
    patient: {
      id: patient.id,
      name: patient.name,
      email: patient.email,
      phone: patient.phone,
    },
    plan: planRow
      ? {
          ...planRow,
          plan_json: JSON.parse(planRow.plan_json),
        }
      : null,
    checkins: checkinsRows.map((c) => ({
      id: c.id,
      care_plan_id: c.care_plan_id,
      day_number: c.day_number,
      answers: JSON.parse(c.answers_json || '{}'),
      risk_level: c.risk_level,
      triggered_rules: JSON.parse(c.triggered_rules_json || '[]'),
      missed: Boolean(c.missed),
      created_at: c.created_at,
    })),
    alerts: alertsRows,
    contact_log: contactRows,
  });
});

router.post('/:id/contact', requireAuth, requireRole('doctor'), async (req, res) => {
  const patientId = Number(req.params.id);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Invalid patient id' });
  }

  const parsed = contactBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid contact request', details: parsed.error.issues });
  }

  const db = getDb();
  const patient = getDoctorPatient(db, req.user.id, patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  const { method, subject, message } = parsed.data;
  let emailStatus = null;

  if (method === 'careloop_email') {
    if (!message || message.trim().length < 2) {
      return res.status(400).json({ error: 'Please write a message to send to the patient' });
    }
    const emailSubject = subject || `Follow-up from ${req.user.name} via CareLoop`;
    const mailRes = await sendEmail({
      to: patient.email,
      subject: emailSubject,
      text: `${message}\n\n— ${req.user.name}`,
    });
    emailStatus = mailRes.status;
  }

  const note =
    method === 'careloop_email'
      ? `${subject || 'Follow-up email'} (${emailStatus})`
      : method === 'phone'
        ? `Phone call link opened (${patient.phone || 'no phone'})`
        : `Email client link opened (${patient.email})`;

  const insertRes = db
    .prepare('INSERT INTO contact_log (doctor_id, patient_id, method, note) VALUES (?, ?, ?, ?)')
    .run(req.user.id, patient.id, method, note);

  const entry = db
    .prepare(
      `SELECT cl.id, cl.doctor_id, cl.patient_id, cl.method, cl.note, cl.created_at, u.name AS doctor_name
       FROM contact_log cl
       JOIN users u ON u.id = cl.doctor_id
       WHERE cl.id = ?`
    )
    .get(insertRes.lastInsertRowid);

  return res.status(201).json({ contact_log_entry: entry, email_status: emailStatus });
});

router.get('/:id/report', requireAuth, requireRole('doctor'), async (req, res, next) => {
  const patientId = Number(req.params.id);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Invalid patient id' });
  }

  const db = getDb();
  const patient = getDoctorPatient(db, req.user.id, patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  try {
    const report = await buildPatientReport(db, patient);
    return res.json({ report });
  } catch (err) {
    return next(err);
  }
});

export default router;
