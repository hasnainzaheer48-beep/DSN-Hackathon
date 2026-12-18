// Single config mapping natural-language dose timing phrases to 24h HH:MM times
export const TIME_TEXT_MAP = {
  'before breakfast': '07:30',
  'after breakfast': '08:00',
  'with breakfast': '08:00',
  morning: '08:00',
  'before lunch': '12:30',
  'after lunch': '13:00',
  'with lunch': '13:00',
  noon: '12:00',
  afternoon: '14:00',
  'before dinner': '19:30',
  'after dinner': '20:00',
  'with dinner': '20:00',
  evening: '19:00',
  bedtime: '22:00',
  'before bed': '22:00',
  night: '22:00',
};

function normalizeHHMM(raw) {
  const match = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseSingleTimeEntry(entry) {
  const direct = normalizeHHMM(entry);
  if (direct) return direct;

  const lower = String(entry || '').toLowerCase().trim();
  for (const [phrase, mapped] of Object.entries(TIME_TEXT_MAP)) {
    if (lower === phrase || lower.includes(phrase)) {
      return mapped;
    }
  }
  return null;
}

function fallbackTimesFromFrequency(medicine) {
  const combined = `${(medicine.times || []).join(' ')} ${medicine.instructions || ''} ${medicine.dose || ''}`.toLowerCase();

  if (
    combined.includes('three times') ||
    combined.includes('3 times') ||
    combined.includes('thrice') ||
    /\btid\b/.test(combined)
  ) {
    return ['08:00', '14:00', '20:00'];
  }

  if (
    combined.includes('twice') ||
    combined.includes('2 times') ||
    /\bbid\b/.test(combined)
  ) {
    return ['08:00', '20:00'];
  }

  // Once daily or unspecified frequency
  return ['08:00'];
}

/**
 * Expands a medicine object into individual scheduled doses sorted earliest-first.
 */
export function expandMedicineDoses(medicine) {
  const rawTimes = Array.isArray(medicine.times) ? medicine.times : [];
  const parsedTimes = rawTimes.map(parseSingleTimeEntry).filter(Boolean);

  if (parsedTimes.length > 0) {
    return parsedTimes.map((time) => ({
      medicine_name: medicine.name,
      medicine_dose: medicine.dose || '',
      scheduled_time: time,
      is_suggested: false,
    }));
  }

  const fallback = fallbackTimesFromFrequency(medicine);
  return fallback.map((time) => ({
    medicine_name: medicine.name,
    medicine_dose: medicine.dose || '',
    scheduled_time: time,
    is_suggested: true,
  }));
}

/**
 * Idempotently creates dose rows and care-instruction check rows for `(care_plan_id, day_number)`.
 * Returns all dose rows for that day sorted by `scheduled_time ASC, id ASC`.
 */
export function ensureDosesForDay(db, planRow, dayNumber = planRow.day_number) {
  const existingDoses = db
    .prepare(
      `SELECT id, care_plan_id, patient_id, day_number, medicine_name, medicine_dose, scheduled_time, is_suggested, taken, taken_at
       FROM medicine_doses
       WHERE care_plan_id = ? AND day_number = ?
       ORDER BY scheduled_time ASC, id ASC`
    )
    .all(planRow.id, dayNumber);

  const planJson = typeof planRow.plan_json === 'string'
    ? JSON.parse(planRow.plan_json)
    : planRow.plan_json;

  if (existingDoses.length === 0 && Array.isArray(planJson.medicines) && planJson.medicines.length > 0) {
    const expanded = planJson.medicines
      .flatMap(expandMedicineDoses)
      .sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time));

    const insertDose = db.prepare(
      `INSERT INTO medicine_doses (care_plan_id, patient_id, day_number, medicine_name, medicine_dose, scheduled_time, is_suggested, taken)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    );

    const tx = db.transaction(() => {
      for (const d of expanded) {
        insertDose.run(
          planRow.id,
          planRow.patient_id,
          dayNumber,
          d.medicine_name,
          d.medicine_dose,
          d.scheduled_time,
          d.is_suggested ? 1 : 0
        );
      }
    });
    tx();
  }

  // Ensure care instruction check rows exist for this day
  if (Array.isArray(planJson.care_instructions) && planJson.care_instructions.length > 0) {
    const insertInst = db.prepare(
      `INSERT OR IGNORE INTO care_instruction_checks (care_plan_id, patient_id, day_number, instruction_index, completed)
       VALUES (?, ?, ?, ?, 0)`
    );
    const txInst = db.transaction(() => {
      planJson.care_instructions.forEach((_, idx) => {
        insertInst.run(planRow.id, planRow.patient_id, dayNumber, idx);
      });
    });
    txInst();
  }

  return db
    .prepare(
      `SELECT id, care_plan_id, patient_id, day_number, medicine_name, medicine_dose, scheduled_time, is_suggested, taken, taken_at
       FROM medicine_doses
       WHERE care_plan_id = ? AND day_number = ?
       ORDER BY scheduled_time ASC, id ASC`
    )
    .all(planRow.id, dayNumber)
    .map((d) => ({
      ...d,
      is_suggested: Boolean(d.is_suggested),
      taken: Boolean(d.taken),
    }));
}

export function getInstructionChecksForDay(db, planId, dayNumber) {
  return db
    .prepare(
      `SELECT id, care_plan_id, patient_id, day_number, instruction_index, completed, completed_at
       FROM care_instruction_checks
       WHERE care_plan_id = ? AND day_number = ?
       ORDER BY instruction_index ASC`
    )
    .all(planId, dayNumber)
    .map((row) => ({
      ...row,
      completed: Boolean(row.completed),
    }));
}
