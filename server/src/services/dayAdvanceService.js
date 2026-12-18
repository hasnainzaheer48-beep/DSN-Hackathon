import { ensureDosesForDay } from '../utils/doseSchedule.js';
import { parseFollowUpDays } from '../utils/followUp.js';
import { createRedAlertForCheckin } from './alertService.js';

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Advances a single approved care plan for every 24h window elapsed since `day_started_at`.
 * Records missed check-ins for days without a submission, creates next day's medicine_doses,
 * and marks the plan `completed` once the follow-up period finishes.
 * Shared by both the real 24h cron scheduler and the doctor's Simulate Next Day button.
 */
export function advanceCarePlan(db, planId, now = new Date()) {
  const redAlertsToDispatch = [];

  const outcome = db.transaction(() => {
    const planRow = db.prepare('SELECT * FROM care_plans WHERE id = ?').get(planId);
    if (!planRow || planRow.status !== 'approved') {
      return { advancedDays: 0, completed: false, missedDaysRecorded: 0 };
    }

    const startedMs = new Date(planRow.day_started_at || planRow.created_at).getTime();
    if (Number.isNaN(startedMs)) {
      return { advancedDays: 0, completed: false, missedDaysRecorded: 0 };
    }

    const elapsedDays = Math.floor((now.getTime() - startedMs) / DAY_MS);
    if (elapsedDays <= 0) {
      return { advancedDays: 0, completed: false, missedDaysRecorded: 0 };
    }

    const planJson = JSON.parse(planRow.plan_json);
    const followUpDays = parseFollowUpDays(planJson.follow_up);

    let currentDay = planRow.day_number;
    let advancedDays = 0;
    let missedDaysRecorded = 0;
    let completed = false;

    for (let step = 0; step < elapsedDays; step++) {
      // Ensure doses existed for the day that just ended so missed doses are tracked as unchecked (taken=0)
      ensureDosesForDay(db, planRow, currentDay);

      // Check if patient submitted a check-in (or one was already recorded) for currentDay
      const existingCheckin = db
        .prepare('SELECT id FROM checkins WHERE care_plan_id = ? AND day_number = ? LIMIT 1')
        .get(planRow.id, currentDay);

      const windowEndIso = new Date(startedMs + (step + 1) * DAY_MS).toISOString();

      if (!existingCheckin) {
        // Check if previous day was also missed to detect a 2-day missed check-in streak
        const prevMissed =
          currentDay > 1
            ? db
                .prepare(
                  'SELECT id FROM checkins WHERE care_plan_id = ? AND day_number = ? AND missed = 1 LIMIT 1'
                )
                .get(planRow.id, currentDay - 1)
            : null;

        const isStreak = Boolean(prevMissed);
        const riskLevel = isStreak ? 'red' : 'yellow';
        const triggeredRules = isStreak
          ? [
              {
                id: 'missed_checkin_streak_2',
                level: 'red',
                description: 'Missed 2 consecutive daily check-ins',
              },
            ]
          : [
              {
                id: 'missed_checkin',
                level: 'yellow',
                description: 'Missed daily check-in',
              },
            ];

        const missedRes = db
          .prepare(
            `INSERT INTO checkins (patient_id, care_plan_id, day_number, answers_json, risk_level, triggered_rules_json, missed, created_at)
             VALUES (?, ?, ?, '{}', ?, ?, 1, ?)`
          )
          .run(
            planRow.patient_id,
            planRow.id,
            currentDay,
            riskLevel,
            JSON.stringify(triggeredRules),
            windowEndIso
          );

        missedDaysRecorded += 1;

        if (riskLevel === 'red') {
          redAlertsToDispatch.push({
            patientId: planRow.patient_id,
            checkinId: missedRes.lastInsertRowid,
            triggeredRules,
            timestamp: windowEndIso,
          });
        }
      }

      if (currentDay >= followUpDays) {
        db.prepare("UPDATE care_plans SET status = 'completed', day_started_at = ? WHERE id = ?").run(
          windowEndIso,
          planRow.id
        );
        completed = true;
        break;
      }

      currentDay += 1;
      advancedDays += 1;

      db.prepare('UPDATE care_plans SET day_number = ?, day_started_at = ? WHERE id = ?').run(
        currentDay,
        windowEndIso,
        planRow.id
      );

      ensureDosesForDay(db, { ...planRow, day_number: currentDay }, currentDay);
    }

    return { advancedDays, completed, missedDaysRecorded, finalDay: currentDay };
  })();

  // Dispatch any RED alerts outside the synchronous SQLite transaction
  for (const alertPayload of redAlertsToDispatch) {
    try {
      createRedAlertForCheckin(db, alertPayload);
    } catch (err) {
      console.error('Non-fatal alert dispatch error during day advance:', err);
    }
  }

  return outcome;
}

/**
 * Advances all approved care plans that have passed one or more 24-hour intervals.
 */
export function advanceAllDuePlans(db, now = new Date()) {
  // Backfill day_started_at for any legacy approved plans
  db.prepare(
    "UPDATE care_plans SET day_started_at = COALESCE(day_started_at, ?) WHERE status = 'approved' AND day_started_at IS NULL"
  ).run(now.toISOString());

  const activePlans = db
    .prepare("SELECT id FROM care_plans WHERE status = 'approved'")
    .all();

  let totalAdvanced = 0;
  let totalCompleted = 0;
  let totalMissed = 0;

  for (const row of activePlans) {
    const res = advanceCarePlan(db, row.id, now);
    if (res.advancedDays > 0) totalAdvanced += 1;
    if (res.completed) totalCompleted += 1;
    totalMissed += res.missedDaysRecorded;
  }

  return {
    plans_checked: activePlans.length,
    plans_advanced: totalAdvanced,
    plans_completed: totalCompleted,
    missed_checkins_recorded: totalMissed,
  };
}

/**
 * Demo helper: moves `day_started_at` back by 24h for the doctor's active plans
 * and runs the exact same `advanceCarePlan` engine.
 */
export function simulateNextDayForDoctor(db, doctorId, now = new Date()) {
  const plans = db
    .prepare(
      `SELECT cp.id, cp.day_started_at, cp.created_at
       FROM care_plans cp
       JOIN users u ON u.id = cp.patient_id
       WHERE cp.status = 'approved' AND u.doctor_id = ?`
    )
    .all(doctorId);

  let updatedCount = 0;
  for (const p of plans) {
    const baseMs = new Date(p.day_started_at || p.created_at || now.toISOString()).getTime();
    const shiftedIso = new Date(baseMs - DAY_MS).toISOString();
    db.prepare('UPDATE care_plans SET day_started_at = ? WHERE id = ?').run(shiftedIso, p.id);
    const res = advanceCarePlan(db, p.id, now);
    if (res.advancedDays > 0 || res.completed) {
      updatedCount += 1;
    }
  }

  const updatedPlans = db
    .prepare(
      `SELECT cp.id, cp.patient_id, u.name AS patient_name, cp.condition, cp.day_number, cp.status
       FROM care_plans cp
       JOIN users u ON u.id = cp.patient_id
       WHERE cp.status IN ('approved', 'completed') AND u.doctor_id = ?
       ORDER BY cp.patient_id ASC`
    )
    .all(doctorId);

  return {
    updated_count: updatedCount,
    plans: updatedPlans,
  };
}
