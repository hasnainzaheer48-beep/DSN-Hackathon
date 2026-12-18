import express from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import { getDb, getDoctorPatient } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { extractCarePlanFromSummary, extractFromImage } from '../services/geminiService.js';
import { SAMPLE_DISCHARGE_SUMMARY } from '../data/sampleData.js';
import { planJsonSchema } from '../schemas/planSchema.js';
import { ensureDosesForDay } from '../utils/doseSchedule.js';

const router = express.Router();

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const extractionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many extraction requests. Please try again in a few minutes.' },
});

// Memory-only storage: uploaded prescription images are never written to disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Only JPEG, PNG, WebP images or PDF files are allowed');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const extractBodySchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  summary_text: z.string().trim().min(20, 'Please paste a discharge summary (at least 20 characters)'),
});

const extractImageBodySchema = z.object({
  patient_id: z.coerce.number().int().positive(),
});

const updatePlanBodySchema = z.object({
  plan_json: planJsonSchema,
});

function formatPlanRow(row) {
  return {
    ...row,
    plan_json: JSON.parse(row.plan_json),
  };
}

function getOwnedPlan(db, doctorId, planId) {
  return db
    .prepare(
      `SELECT cp.*, u.name AS patient_name, u.email AS patient_email
       FROM care_plans cp
       JOIN users u ON u.id = cp.patient_id
       WHERE cp.id = ? AND u.doctor_id = ?`
    )
    .get(planId, doctorId);
}

function handleSingleImageUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File exceeds the 8 MB size limit' });
      }
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    }
    return res.status(err.status || 400).json({ error: err.message || 'Invalid file upload' });
  });
}

router.get('/sample-summary', requireAuth, requireRole('doctor'), (_req, res) => {
  res.json({ summary_text: SAMPLE_DISCHARGE_SUMMARY });
});

router.post('/extract', extractionLimiter, requireAuth, requireRole('doctor'), async (req, res, next) => {
  const parsed = extractBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid request body',
      details: parsed.error.issues,
    });
  }

  const { patient_id, summary_text } = parsed.data;
  const db = getDb();

  const patient = getDoctorPatient(db, req.user.id, patient_id);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  try {
    const { plan, source } = await extractCarePlanFromSummary(summary_text);

    const insertRes = db
      .prepare(
        `INSERT INTO care_plans (patient_id, doctor_id, condition, plan_json, status, day_number, source_type)
         VALUES (?, ?, ?, ?, 'draft', 1, 'text')`
      )
      .run(patient.id, req.user.id, plan.condition, JSON.stringify(plan));

    const created = db.prepare('SELECT * FROM care_plans WHERE id = ?').get(insertRes.lastInsertRowid);

    return res.status(201).json({
      plan: {
        ...formatPlanRow(created),
        patient_name: patient.name,
      },
      source,
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message, details: err.details });
    }
    return next(err);
  }
});

router.post(
  '/extract-image',
  extractionLimiter,
  requireAuth,
  requireRole('doctor'),
  handleSingleImageUpload,
  async (req, res, next) => {
    const parsed = extractImageBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid patient_id is required' });
    }

    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      return res.status(400).json({ error: 'Please upload a prescription or summary image/PDF' });
    }

    if (!ALLOWED_MIME_TYPES.has(req.file.mimetype)) {
      return res.status(400).json({ error: 'Only JPEG, PNG, WebP images or PDF files are allowed' });
    }

    const { patient_id } = parsed.data;
    const db = getDb();
    const patient = getDoctorPatient(db, req.user.id, patient_id);
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    try {
      const { plan, source } = await extractFromImage(req.file.buffer, req.file.mimetype);

      const insertRes = db
        .prepare(
          `INSERT INTO care_plans (patient_id, doctor_id, condition, plan_json, status, day_number, source_type)
           VALUES (?, ?, ?, ?, 'draft', 1, 'image')`
        )
        .run(patient.id, req.user.id, plan.condition, JSON.stringify(plan));

      const created = db
        .prepare('SELECT * FROM care_plans WHERE id = ?')
        .get(insertRes.lastInsertRowid);

      return res.status(201).json({
        plan: {
          ...formatPlanRow(created),
          patient_name: patient.name,
        },
        source,
      });
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({ error: err.message, details: err.details });
      }
      return next(err);
    }
  }
);

router.get('/:id', requireAuth, requireRole('doctor'), (req, res) => {
  const planId = Number(req.params.id);
  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({ error: 'Invalid plan id' });
  }

  const db = getDb();
  const row = getOwnedPlan(db, req.user.id, planId);
  if (!row) {
    return res.status(404).json({ error: 'Care plan not found' });
  }

  return res.json({ plan: formatPlanRow(row) });
});

router.put('/:id', requireAuth, requireRole('doctor'), (req, res) => {
  const planId = Number(req.params.id);
  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({ error: 'Invalid plan id' });
  }

  const parsed = updatePlanBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid plan data',
      details: parsed.error.issues,
    });
  }

  const db = getDb();
  const existing = getOwnedPlan(db, req.user.id, planId);
  if (!existing) {
    return res.status(404).json({ error: 'Care plan not found' });
  }
  if (existing.status !== 'draft') {
    return res.status(400).json({ error: 'Only draft plans can be edited' });
  }

  const updatedPlanJson = parsed.data.plan_json;
  db.prepare('UPDATE care_plans SET condition = ?, plan_json = ? WHERE id = ?').run(
    updatedPlanJson.condition,
    JSON.stringify(updatedPlanJson),
    planId
  );

  const updated = getOwnedPlan(db, req.user.id, planId);
  return res.json({ plan: formatPlanRow(updated) });
});

router.post('/:id/approve', requireAuth, requireRole('doctor'), (req, res) => {
  const planId = Number(req.params.id);
  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({ error: 'Invalid plan id' });
  }

  const db = getDb();
  const existing = getOwnedPlan(db, req.user.id, planId);
  if (!existing) {
    return res.status(404).json({ error: 'Care plan not found' });
  }

  const currentPlanJson = JSON.parse(existing.plan_json);
  const hasUnverified = (currentPlanJson.medicines || []).some((m) => m.confidence === 'low');
  if (hasUnverified) {
    return res.status(400).json({
      error: 'Please verify or edit every low-confidence medicine before approving this plan.',
    });
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    "UPDATE care_plans SET status = 'approved', day_started_at = COALESCE(day_started_at, ?) WHERE id = ?"
  ).run(nowIso, planId);

  const approved = getOwnedPlan(db, req.user.id, planId);
  ensureDosesForDay(db, approved, approved.day_number);
  return res.json({ plan: formatPlanRow(approved) });
});

export default router;
