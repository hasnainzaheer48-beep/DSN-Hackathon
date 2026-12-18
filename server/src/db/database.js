import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

let dbInstance = null;

function ensureColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function getDb() {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const db = new Database(config.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('doctor', 'patient')),
      doctor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      phone TEXT
    );

    CREATE TABLE IF NOT EXISTS care_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      doctor_id INTEGER NOT NULL,
      condition TEXT NOT NULL,
      plan_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'completed')) DEFAULT 'draft',
      day_number INTEGER NOT NULL DEFAULT 1,
      day_started_at TEXT,
      source_type TEXT NOT NULL DEFAULT 'text',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      care_plan_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      answers_json TEXT NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('green', 'yellow', 'red')),
      triggered_rules_json TEXT NOT NULL,
      missed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medicine_doses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      medicine_name TEXT NOT NULL,
      medicine_dose TEXT NOT NULL DEFAULT '',
      scheduled_time TEXT NOT NULL,
      is_suggested INTEGER NOT NULL DEFAULT 0,
      taken INTEGER NOT NULL DEFAULT 0,
      taken_at TEXT,
      FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS care_instruction_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      instruction_index INTEGER NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      UNIQUE (care_plan_id, day_number, instruction_index),
      FOREIGN KEY (care_plan_id) REFERENCES care_plans(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      checkin_id INTEGER NOT NULL UNIQUE,
      level TEXT NOT NULL CHECK (level IN ('red', 'yellow')),
      reason TEXT NOT NULL,
      email_status TEXT NOT NULL DEFAULT 'pending',
      acknowledged INTEGER NOT NULL DEFAULT 0,
      acknowledged_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (checkin_id) REFERENCES checkins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS contact_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doctor_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      method TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Safe migrations for databases created before these extensions
  ensureColumn(db, 'users', 'doctor_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL');
  ensureColumn(db, 'users', 'phone', 'TEXT');
  ensureColumn(db, 'care_plans', 'day_started_at', 'TEXT');
  ensureColumn(db, 'care_plans', 'source_type', "TEXT NOT NULL DEFAULT 'text'");
  ensureColumn(db, 'checkins', 'missed', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'alerts', 'acknowledged', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'alerts', 'acknowledged_at', 'TEXT');

  dbInstance = db;
  return db;
}

/**
 * Shared tenancy guard: returns the patient row only if it belongs to `doctorId`.
 */
export function getDoctorPatient(db, doctorId, patientId) {
  return db
    .prepare(
      "SELECT id, name, email, phone, role, doctor_id FROM users WHERE id = ? AND role = 'patient' AND doctor_id = ?"
    )
    .get(patientId, doctorId);
}
