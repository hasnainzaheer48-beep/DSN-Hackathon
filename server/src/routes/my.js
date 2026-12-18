import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { evaluateCheckin } from '../rules/engine.js';
import { ensureDosesForDay, getInstructionChecksForDay } from '../utils/doseSchedule.js';
import { createRedAlertForCheckin } from '../services/alertService.js';

const router = express.Router();

const checkinBodySchema = z.object({
  answers: z.record(z.union([z.boolean(), z.number()])),
});

const toggleSchema = z.object({
  taken: z.boolean(),
});

const instructionToggleSchema = z.object({
  completed: z.boolean(),
});

router.get('/plan', requireAuth, requireRole('patient'), (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT cp.*, u.name AS doctor_name
       FROM care_plans cp
       JOIN users u ON u.id = cp.doctor_id
       WHERE cp.patient_id = ? AND cp.status IN ('approved', 'completed')
       ORDER BY cp.id DESC
       LIMIT 1`
    )
    .get(req.user.id);

  if (!row) {
    return res.json({
      plan: null,
      today_checkin: null,
      doses: [],
      instruction_checks: [],
    });
  }

  const doses = ensureDosesForDay(db, row, row.day_number);
  const instructionChecks = getInstructionChecksForDay(db, row.id, row.day_number);

  const todayCheckin = db
    .prepare(
      `SELECT id, day_number, risk_level, triggered_rules_json, missed, created_at
       FROM checkins
       WHERE patient_id = ? AND care_plan_id = ? AND day_number = ? AND missed = 0
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(req.user.id, row.id, row.day_number);

  return res.json({
    plan: {
      ...row,
      plan_json: JSON.parse(row.plan_json),
    },
    doses,
    instruction_checks: instructionChecks,
    today_checkin: todayCheckin
      ? {
          ...todayCheckin,
          missed: Boolean(todayCheckin.missed),
          triggered_rules: JSON.parse(todayCheckin.triggered_rules_json || '[]'),
        }
      : null,
  });
});

router.put('/doses/:id', requireAuth, requireRole('patient'), (req, res) => {
  const doseId = Number(req.params.id);
  if (!Number.isInteger(doseId) || doseId <= 0) {
    return res.status(400).json({ error: 'Invalid dose id' });
  }

  const parsed = toggleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'taken boolean is required' });
  }

  const db = getDb();
  const dose = db
    .prepare('SELECT * FROM medicine_doses WHERE id = ? AND patient_id = ?')
    .get(doseId, req.user.id);

  if (!dose) {
    return res.status(404).json({ error: 'Dose not found' });
  }

  const { taken } = parsed.data;
  const takenAt = taken ? new Date().toISOString() : null;
  db.prepare('UPDATE medicine_doses SET taken = ?, taken_at = ? WHERE id = ?').run(
    taken ? 1 : 0,
    takenAt,
    doseId
  );

  const updated = db.prepare('SELECT * FROM medicine_doses WHERE id = ?').get(doseId);
  return res.json({
    dose: {
      ...updated,
      is_suggested: Boolean(updated.is_suggested),
      taken: Boolean(updated.taken),
    },
  });
});

router.put('/instructions/:index', requireAuth, requireRole('patient'), (req, res) => {
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0) {
    return res.status(400).json({ error: 'Invalid instruction index' });
  }

  const parsed = instructionToggleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'completed boolean is required' });
  }

  const db = getDb();
  const planRow = db
    .prepare(
      `SELECT *
       FROM care_plans
       WHERE patient_id = ? AND status IN ('approved', 'completed')
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(req.user.id);

  if (!planRow) {
    return res.status(404).json({ error: 'No active care plan found' });
  }

  const { completed } = parsed.data;
  const completedAt = completed ? new Date().toISOString() : null;

  db.prepare(
    `INSERT INTO care_instruction_checks (care_plan_id, patient_id, day_number, instruction_index, completed, completed_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(care_plan_id, day_number, instruction_index)
     DO UPDATE SET completed = excluded.completed, completed_at = excluded.completed_at`
  ).run(planRow.id, req.user.id, planRow.day_number, index, completed ? 1 : 0, completedAt);

  const row = db
    .prepare(
      `SELECT * FROM care_instruction_checks
       WHERE care_plan_id = ? AND day_number = ? AND instruction_index = ?`
    )
    .get(planRow.id, planRow.day_number, index);

  return res.json({
    instruction_check: {
      ...row,
      completed: Boolean(row.completed),
    },
  });
});

router.post('/checkins', requireAuth, requireRole('patient'), (req, res) => {
  const parsed = checkinBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid answers payload', details: parsed.error.issues });
  }

  const db = getDb();
  const planRow = db
    .prepare(
      `SELECT *
       FROM care_plans
       WHERE patient_id = ? AND status = 'approved'
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(req.user.id);

  if (!planRow) {
    return res.status(404).json({ error: 'No approved care plan found' });
  }

  const planJson = JSON.parse(planRow.plan_json);
  const { answers } = parsed.data;
  const validatedAnswers = {};

  for (const q of planJson.checkin_questions) {
    const val = answers[q.id];
    if (q.type === 'yes_no') {
      if (typeof val !== 'boolean') {
        return res.status(400).json({ error: `Please answer yes or no for: "${q.text}"` });
      }
      validatedAnswers[q.id] = val;
    } else if (q.type === 'scale_1_10') {
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 1 || val > 10) {
        return res.status(400).json({ error: `Please choose a number from 1 to 10 for: "${q.text}"` });
      }
      validatedAnswers[q.id] = Math.round(val);
    } else if (q.type === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return res.status(400).json({ error: `Please enter a valid number for: "${q.text}"` });
      }
      validatedAnswers[q.id] = val;
    }
  }

  // Deterministic safety scoring — never delegated to AI
  const { risk_level: riskLevel, triggered_rules: triggeredRules } = evaluateCheckin(validatedAnswers);

  const insertRes = db
    .prepare(
      `INSERT INTO checkins (patient_id, care_plan_id, day_number, answers_json, risk_level, triggered_rules_json, missed)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      req.user.id,
      planRow.id,
      planRow.day_number,
      JSON.stringify(validatedAnswers),
      riskLevel,
      JSON.stringify(triggeredRules)
    );

  const saved = db.prepare('SELECT * FROM checkins WHERE id = ?').get(insertRes.lastInsertRowid);

  if (riskLevel === 'red') {
    try {
      createRedAlertForCheckin(db, {
        patientId: req.user.id,
        checkinId: saved.id,
        triggeredRules,
        timestamp: saved.created_at,
      });
    } catch (alertErr) {
      console.error('Non-fatal alert error:', alertErr);
    }
  }

  return res.status(201).json({
    checkin: {
      id: saved.id,
      patient_id: saved.patient_id,
      care_plan_id: saved.care_plan_id,
      day_number: saved.day_number,
      answers: JSON.parse(saved.answers_json),
      risk_level: saved.risk_level,
      triggered_rules: JSON.parse(saved.triggered_rules_json),
      missed: Boolean(saved.missed),
      created_at: saved.created_at,
    },
  });
});

export default router;
