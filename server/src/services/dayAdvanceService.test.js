import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { advanceCarePlan, DAY_MS } from './dayAdvanceService.js';
import { MOCK_EXTRACTED_PLAN } from '../data/sampleData.js';

function createTestDb() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      doctor_id INTEGER,
      phone TEXT
    );
    CREATE TABLE care_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_id INTEGER NOT NULL,
      condition TEXT NOT NULL,
      plan_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      day_number INTEGER NOT NULL DEFAULT 1,
      day_started_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      care_plan_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      answers_json TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      triggered_rules_json TEXT NOT NULL,
      missed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE medicine_doses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      medicine_name TEXT NOT NULL,
      medicine_dose TEXT NOT NULL DEFAULT '',
      scheduled_time TEXT NOT NULL,
      is_suggested INTEGER NOT NULL DEFAULT 0,
      taken INTEGER NOT NULL DEFAULT 0,
      taken_at TEXT
    );
    CREATE TABLE care_instruction_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      instruction_index INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      UNIQUE (care_plan_id, day_number, instruction_index)
    );
    CREATE TABLE alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      checkin_id INTEGER NOT NULL UNIQUE,
      level TEXT NOT NULL,
      reason TEXT NOT NULL,
      email_status TEXT NOT NULL DEFAULT 'pending',
      acknowledged INTEGER NOT NULL DEFAULT 0,
      acknowledged_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return db;
}

function seedPlan(db, { followUpTimeframe = '7 days', dayNumber = 1, startMs }) {
  db.prepare(
    "INSERT INTO users (name, email, password_hash, role, doctor_id) VALUES ('Dr. Test', 'doc@test.local', 'x', 'doctor', NULL)"
  ).run();
  db.prepare(
    "INSERT INTO users (name, email, password_hash, role, doctor_id) VALUES ('Pat Test', 'pat@test.local', 'x', 'patient', 1)"
  ).run();

  const planJson = {
    ...MOCK_EXTRACTED_PLAN,
    follow_up: { date_or_timeframe: followUpTimeframe, with: 'Dr. Test' },
  };

  const res = db
    .prepare(
      "INSERT INTO care_plans (patient_id, doctor_id, condition, plan_json, status, day_number, day_started_at) VALUES (2, 1, ?, ?, 'approved', ?, ?)"
    )
    .run(planJson.condition, JSON.stringify(planJson), dayNumber, new Date(startMs).toISOString());

  return Number(res.lastInsertRowid);
}

describe('Automatic Day Advance Service', () => {
  let db;
  const t0 = Date.UTC(2026, 5, 1, 8, 0, 0);

  beforeEach(() => {
    db = createTestDb();
  });

  it('advances once after 24 hours, creates next day doses, and records missed check-in when none submitted', () => {
    const planId = seedPlan(db, { startMs: t0 });

    const res = advanceCarePlan(db, planId, new Date(t0 + DAY_MS));
    assert.equal(res.advancedDays, 1);
    assert.equal(res.missedDaysRecorded, 1);
    assert.equal(res.completed, false);

    const plan = db.prepare('SELECT * FROM care_plans WHERE id = ?').get(planId);
    assert.equal(plan.day_number, 2);

    const missed = db.prepare('SELECT * FROM checkins WHERE care_plan_id = ?').get(planId);
    assert.equal(missed.day_number, 1);
    assert.equal(missed.missed, 1);
    assert.equal(missed.risk_level, 'yellow');

    const day2Doses = db
      .prepare('SELECT * FROM medicine_doses WHERE care_plan_id = ? AND day_number = 2')
      .all(planId);
    assert.ok(day2Doses.length > 0);
  });

  it('does not mark day missed if patient already submitted a check-in for that day', () => {
    const planId = seedPlan(db, { startMs: t0 });
    db.prepare(
      "INSERT INTO checkins (patient_id, care_plan_id, day_number, answers_json, risk_level, triggered_rules_json, missed) VALUES (2, ?, 1, '{}', 'green', '[]', 0)"
    ).run(planId);

    const res = advanceCarePlan(db, planId, new Date(t0 + DAY_MS));
    assert.equal(res.advancedDays, 1);
    assert.equal(res.missedDaysRecorded, 0);
  });

  it('is idempotent and never double-advances within the same 24h window', () => {
    const planId = seedPlan(db, { startMs: t0 });

    const before24h = advanceCarePlan(db, planId, new Date(t0 + DAY_MS - 1000));
    assert.equal(before24h.advancedDays, 0);

    const first = advanceCarePlan(db, planId, new Date(t0 + DAY_MS + 60000));
    assert.equal(first.advancedDays, 1);

    const duplicate = advanceCarePlan(db, planId, new Date(t0 + DAY_MS + 120000));
    assert.equal(duplicate.advancedDays, 0);

    const plan = db.prepare('SELECT day_number FROM care_plans WHERE id = ?').get(planId);
    assert.equal(plan.day_number, 2);
  });

  it('catches up multiple days after server downtime and raises RED alert on 2-day missed streak', () => {
    const planId = seedPlan(db, { followUpTimeframe: '14 days', startMs: t0 });

    // Simulate 3 days (72h) downtime
    const res = advanceCarePlan(db, planId, new Date(t0 + 3 * DAY_MS));
    assert.equal(res.advancedDays, 3);
    assert.equal(res.missedDaysRecorded, 3);

    const plan = db.prepare('SELECT day_number FROM care_plans WHERE id = ?').get(planId);
    assert.equal(plan.day_number, 4);

    const checkins = db
      .prepare('SELECT day_number, risk_level, missed FROM checkins WHERE care_plan_id = ? ORDER BY day_number ASC')
      .all(planId);
    assert.equal(checkins.length, 3);
    assert.equal(checkins[0].risk_level, 'yellow'); // Day 1 missed
    assert.equal(checkins[1].risk_level, 'red'); // Day 2 consecutive miss -> RED
    assert.equal(checkins[2].risk_level, 'red'); // Day 3 consecutive miss -> RED

    const alerts = db.prepare('SELECT * FROM alerts WHERE patient_id = 2').all();
    assert.equal(alerts.length, 2);
  });

  it('stops advancing and marks plan completed when follow-up period ends', () => {
    const planId = seedPlan(db, { followUpTimeframe: '3 days', dayNumber: 2, startMs: t0 });

    // 48h later -> Day 2 ends -> Day 3 -> Day 3 ends -> completed!
    const res = advanceCarePlan(db, planId, new Date(t0 + 2 * DAY_MS));
    assert.equal(res.completed, true);

    const plan = db.prepare('SELECT status, day_number FROM care_plans WHERE id = ?').get(planId);
    assert.equal(plan.status, 'completed');
    assert.equal(plan.day_number, 3);

    // Subsequent call does nothing
    const afterComplete = advanceCarePlan(db, planId, new Date(t0 + 5 * DAY_MS));
    assert.equal(afterComplete.advancedDays, 0);
    assert.equal(afterComplete.completed, false);
  });

  it('defaults follow-up length to 14 days when plan has no timeframe', () => {
    const planId = seedPlan(db, { followUpTimeframe: '', dayNumber: 14, startMs: t0 });
    const res = advanceCarePlan(db, planId, new Date(t0 + DAY_MS));
    assert.equal(res.completed, true);

    const plan = db.prepare('SELECT status FROM care_plans WHERE id = ?').get(planId);
    assert.equal(plan.status, 'completed');
  });
});
