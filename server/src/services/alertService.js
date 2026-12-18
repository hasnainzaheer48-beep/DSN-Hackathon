import { config } from '../config.js';
import { sendEmail } from './mailer.js';

/**
 * Synchronously creates at most one RED alert row per check-in and dispatches the doctor email
 * without blocking or failing the patient's check-in response.
 */
export function createRedAlertForCheckin(db, { patientId, checkinId, triggeredRules, timestamp }) {
  const existing = db.prepare('SELECT * FROM alerts WHERE checkin_id = ?').get(checkinId);
  if (existing) {
    return existing;
  }

  const patient = db
    .prepare("SELECT id, name, doctor_id FROM users WHERE id = ? AND role = 'patient'")
    .get(patientId);
  if (!patient) return null;

  const doctor = patient.doctor_id
    ? db.prepare("SELECT id, name, email FROM users WHERE id = ? AND role = 'doctor'").get(patient.doctor_id)
    : null;

  const reason =
    Array.isArray(triggeredRules) && triggeredRules.length > 0
      ? triggeredRules.map((r) => r.description).join('; ')
      : 'Red risk threshold triggered';

  let alertId;
  try {
    const insertRes = db
      .prepare(
        `INSERT INTO alerts (patient_id, checkin_id, level, reason, email_status, acknowledged)
         VALUES (?, ?, 'red', ?, 'pending', 0)`
      )
      .run(patientId, checkinId, reason);
    alertId = insertRes.lastInsertRowid;
  } catch {
    return db.prepare('SELECT * FROM alerts WHERE checkin_id = ?').get(checkinId);
  }

  const detailUrl = `${config.appBaseUrl.replace(/\/$/, '')}/doctor/patients/${patient.id}`;
  const when = timestamp || new Date().toISOString();

  if (!doctor?.email) {
    db.prepare("UPDATE alerts SET email_status = 'no_doctor_email' WHERE id = ?").run(alertId);
    return db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
  }

  const subject = `[CareLoop RED Alert] ${patient.name} requires review`;
  const text = [
    `Patient: ${patient.name}`,
    `Risk Level: RED`,
    `Triggered Rules: ${reason}`,
    `Time: ${when}`,
    `Review Patient Detail: ${detailUrl}`,
  ].join('\n');

  // Fire email asynchronously so slow/failing SMTP never blocks or fails the check-in request
  void sendEmail({
    to: doctor.email,
    subject,
    text,
  })
    .then((mailRes) => {
      db.prepare('UPDATE alerts SET email_status = ? WHERE id = ?').run(mailRes.status, alertId);
    })
    .catch(() => {
      db.prepare("UPDATE alerts SET email_status = 'failed' WHERE id = ?").run(alertId);
    });

  return db.prepare('SELECT * FROM alerts WHERE id = ?').get(alertId);
}
