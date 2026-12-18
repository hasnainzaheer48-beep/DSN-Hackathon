import { parseFollowUpDays } from '../utils/followUp.js';
import { summarizeReportNumbers } from './geminiService.js';

const RISK_PRIORITY = { none: 0, green: 1, yellow: 2, red: 3 };

/**
 * Computes a deterministic SQL-backed follow-up report for a single patient.
 */
export async function buildPatientReport(db, patient) {
  const planRow = db
    .prepare(
      `SELECT cp.*, u.name AS doctor_name
       FROM care_plans cp
       JOIN users u ON u.id = cp.doctor_id
       WHERE cp.patient_id = ?
       ORDER BY cp.id DESC
       LIMIT 1`
    )
    .get(patient.id);

  const planJson = planRow ? JSON.parse(planRow.plan_json) : null;
  const followUpDays = planJson ? parseFollowUpDays(planJson.follow_up) : 14;

  const checkinRows = db
    .prepare(
      `SELECT id, care_plan_id, day_number, answers_json, risk_level, triggered_rules_json, missed, created_at
       FROM checkins
       WHERE patient_id = ?
       ORDER BY day_number ASC, id ASC`
    )
    .all(patient.id);

  const completedCount = checkinRows.filter((c) => !c.missed).length;
  const missedCount = checkinRows.filter((c) => Boolean(c.missed)).length;

  let highestRiskLevel = 'none';
  const redFlagSet = new Set();

  const timeline = checkinRows.map((c) => {
    const triggered = JSON.parse(c.triggered_rules_json || '[]');
    if (RISK_PRIORITY[c.risk_level] > RISK_PRIORITY[highestRiskLevel]) {
      highestRiskLevel = c.risk_level;
    }
    for (const rule of triggered) {
      if (rule.level === 'red') {
        redFlagSet.add(rule.description);
      }
    }
    return {
      id: c.id,
      day_number: c.day_number,
      risk_level: c.risk_level,
      missed: Boolean(c.missed),
      triggered_rules: triggered,
      created_at: c.created_at,
    };
  });

  // Medicine adherence overall and per day from SQL
  const overallDoseAgg = db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(taken), 0) AS taken
       FROM medicine_doses
       WHERE patient_id = ? ${planRow ? 'AND care_plan_id = ?' : ''}`
    )
    .get(...(planRow ? [patient.id, planRow.id] : [patient.id]));

  const perDayDoseRows = db
    .prepare(
      `SELECT day_number, COUNT(*) AS total, COALESCE(SUM(taken), 0) AS taken
       FROM medicine_doses
       WHERE patient_id = ? ${planRow ? 'AND care_plan_id = ?' : ''}
       GROUP BY day_number
       ORDER BY day_number ASC`
    )
    .all(...(planRow ? [patient.id, planRow.id] : [patient.id]));

  const totalDoses = overallDoseAgg?.total || 0;
  const takenDoses = overallDoseAgg?.taken || 0;
  const overallAdherencePct = totalDoses > 0 ? Math.round((takenDoses / totalDoses) * 100) : null;

  const perDayAdherence = perDayDoseRows.map((row) => ({
    day_number: row.day_number,
    taken: row.taken,
    total: row.total,
    percentage: row.total > 0 ? Math.round((row.taken / row.total) * 100) : null,
  }));

  const alerts = db
    .prepare(
      `SELECT id, checkin_id, level, reason, email_status, acknowledged, acknowledged_at, created_at
       FROM alerts
       WHERE patient_id = ?
       ORDER BY id DESC`
    )
    .all(patient.id)
    .map((a) => ({ ...a, acknowledged: Boolean(a.acknowledged) }));

  const contactLog = db
    .prepare(
      `SELECT cl.id, cl.method, cl.note, cl.created_at, u.name AS doctor_name
       FROM contact_log cl
       JOIN users u ON u.id = cl.doctor_id
       WHERE cl.patient_id = ?
       ORDER BY cl.id DESC`
    )
    .all(patient.id);

  const summaryInput = {
    patient_name: patient.name,
    condition: planRow ? planRow.condition : 'No active care plan',
    current_day: planRow ? planRow.day_number : 0,
    follow_up_days: followUpDays,
    checkins_completed: completedCount,
    checkins_missed: missedCount,
    doses_taken: takenDoses,
    doses_total: totalDoses,
    adherence_percentage: overallAdherencePct,
    highest_risk_level: highestRiskLevel,
    alerts_count: alerts.length,
    red_flags_count: redFlagSet.size,
  };

  const { summary: narrativeSummary, source: summarySource } = await summarizeReportNumbers(
    summaryInput
  );

  return {
    generated_at: new Date().toISOString(),
    patient: {
      id: patient.id,
      name: patient.name,
      email: patient.email,
      phone: patient.phone,
    },
    plan: planRow
      ? {
          id: planRow.id,
          condition: planRow.condition,
          status: planRow.status,
          day_number: planRow.day_number,
          doctor_name: planRow.doctor_name,
          follow_up: planJson.follow_up,
          follow_up_days: followUpDays,
          created_at: planRow.created_at,
        }
      : null,
    checkins_summary: {
      completed: completedCount,
      missed: missedCount,
      total_recorded: checkinRows.length,
    },
    medicine_adherence: {
      overall: {
        taken: takenDoses,
        total: totalDoses,
        percentage: overallAdherencePct,
      },
      per_day: perDayAdherence,
    },
    highest_risk_level: highestRiskLevel,
    red_flag_symptoms: Array.from(redFlagSet),
    timeline,
    alerts,
    contact_log: contactLog,
    narrative_summary: narrativeSummary,
    narrative_source: summarySource,
  };
}
