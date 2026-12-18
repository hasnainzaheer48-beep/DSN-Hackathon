import { getDb } from './database.js';
import { hashPassword } from '../utils/password.js';
import { ALI_PLAN, SARA_PLAN } from '../data/sampleData.js';
import { ensureDosesForDay } from '../utils/doseSchedule.js';

export function seedDatabase({ reset = false } = {}) {
  const db = getDb();

  if (reset) {
    db.exec(`
      DELETE FROM contact_log;
      DELETE FROM alerts;
      DELETE FROM care_instruction_checks;
      DELETE FROM medicine_doses;
      DELETE FROM checkins;
      DELETE FROM care_plans;
      DELETE FROM users;
      DELETE FROM sqlite_sequence;
    `);
  } else {
    const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get();
    if (existingUsers.count > 0) {
      const doctor = db.prepare("SELECT id FROM users WHERE email = 'doctor@careloop.test'").get();
      if (doctor) {
        db.prepare("UPDATE users SET doctor_id = ? WHERE role = 'patient' AND doctor_id IS NULL").run(
          doctor.id
        );
      }
      return { seeded: false, message: 'Database already populated' };
    }
  }

  const insertDoctor = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, doctor_id, phone) VALUES (?, ?, ?, ?, NULL, ?)'
  );
  const insertPatient = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, doctor_id, phone) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const doctorRes = insertDoctor.run(
    'Dr. Ayesha Khan',
    'doctor@careloop.test',
    hashPassword('demo1234'),
    'doctor',
    '+92-300-0000000'
  );
  const doctorId = doctorRes.lastInsertRowid;

  const aliRes = insertPatient.run(
    'Ali Raza',
    'ali@careloop.test',
    hashPassword('demo1234'),
    'patient',
    doctorId,
    '+92-300-0000001'
  );
  const saraRes = insertPatient.run(
    'Sara Ahmed',
    'sara@careloop.test',
    hashPassword('demo1234'),
    'patient',
    doctorId,
    '+92-300-0000002'
  );
  insertPatient.run(
    'Bilal Hussain',
    'bilal@careloop.test',
    hashPassword('demo1234'),
    'patient',
    doctorId,
    '+92-300-0000003'
  );

  const aliId = aliRes.lastInsertRowid;
  const saraId = saraRes.lastInsertRowid;

  const insertPlan = db.prepare(`
    INSERT INTO care_plans (patient_id, doctor_id, condition, plan_json, status, day_number, day_started_at, created_at)
    VALUES (?, ?, ?, ?, 'approved', ?, ?, ?)
  `);

  const nowIso = new Date().toISOString();

  const aliPlanRes = insertPlan.run(
    aliId,
    doctorId,
    ALI_PLAN.condition,
    JSON.stringify(ALI_PLAN),
    3,
    nowIso,
    new Date(Date.now() - 2 * 86400000).toISOString()
  );

  const saraPlanRes = insertPlan.run(
    saraId,
    doctorId,
    SARA_PLAN.condition,
    JSON.stringify(SARA_PLAN),
    2,
    nowIso,
    new Date(Date.now() - 1 * 86400000).toISOString()
  );

  const aliPlan = db.prepare('SELECT * FROM care_plans WHERE id = ?').get(aliPlanRes.lastInsertRowid);
  const saraPlan = db.prepare('SELECT * FROM care_plans WHERE id = ?').get(saraPlanRes.lastInsertRowid);

  // Seed dose rows for Ali (Days 1-3) and mark Days 1-2 taken
  for (let d = 1; d <= 3; d++) {
    ensureDosesForDay(db, aliPlan, d);
    if (d < 3) {
      db.prepare('UPDATE medicine_doses SET taken = 1, taken_at = ? WHERE care_plan_id = ? AND day_number = ?').run(
        new Date(Date.now() - (3 - d) * 86400000).toISOString(),
        aliPlan.id,
        d
      );
    }
  }

  // Seed dose rows for Sara (Days 1-2) and mark Day 1 partially taken (2 of 3)
  ensureDosesForDay(db, saraPlan, 1);
  ensureDosesForDay(db, saraPlan, 2);
  const saraDay1Doses = db
    .prepare('SELECT id FROM medicine_doses WHERE care_plan_id = ? AND day_number = 1 ORDER BY id ASC')
    .all(saraPlan.id);
  saraDay1Doses.slice(0, 2).forEach((row) => {
    db.prepare('UPDATE medicine_doses SET taken = 1, taken_at = ? WHERE id = ?').run(
      new Date(Date.now() - 1 * 86400000).toISOString(),
      row.id
    );
  });

  const insertCheckin = db.prepare(`
    INSERT INTO checkins (patient_id, care_plan_id, day_number, answers_json, risk_level, triggered_rules_json, missed, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);

  insertCheckin.run(
    aliId,
    aliPlan.id,
    1,
    JSON.stringify({
      chest_pain: false,
      shortness_of_breath: false,
      pain_level: 2,
      dizziness: false,
    }),
    'green',
    JSON.stringify([]),
    new Date(Date.now() - 2 * 86400000).toISOString()
  );

  insertCheckin.run(
    aliId,
    aliPlan.id,
    2,
    JSON.stringify({
      chest_pain: false,
      shortness_of_breath: false,
      pain_level: 1,
      dizziness: false,
    }),
    'green',
    JSON.stringify([]),
    new Date(Date.now() - 1 * 86400000).toISOString()
  );

  insertCheckin.run(
    saraId,
    saraPlan.id,
    1,
    JSON.stringify({
      shortness_of_breath: false,
      fever: true,
      pain_level: 4,
      cough_worsening: false,
    }),
    'yellow',
    JSON.stringify([
      {
        id: 'moderate_fever',
        level: 'yellow',
        description: 'Reported fever or chills (moderate warning)',
      },
    ]),
    new Date(Date.now() - 6 * 3600000).toISOString()
  );

  return { seeded: true, message: 'Demo data seeded successfully' };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/db/seed.js');
if (isDirectRun) {
  const result = seedDatabase({ reset: true });
  console.log(result.message);
}
