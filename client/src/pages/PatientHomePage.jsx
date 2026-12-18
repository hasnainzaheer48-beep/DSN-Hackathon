import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader, PatientDisclaimer } from '../components/Layout.jsx';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const CATEGORY_LABELS = {
  wound_care: 'Wound care',
  diet: 'Diet',
  activity: 'Activity',
  other: 'Daily care',
};

const RISK_STYLES = {
  green: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  yellow: 'border-amber-200 bg-amber-50 text-amber-800',
  red: 'border-red-200 bg-red-50 text-red-800',
};

function formatCountdown(dayStartedAt, nowMs) {
  if (!dayStartedAt) return '24:00';
  const targetMs = new Date(dayStartedAt).getTime() + 24 * 60 * 60 * 1000;
  const remainingMs = Math.max(0, targetMs - nowMs);
  const totalMinutes = Math.floor(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export default function PatientHomePage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [doses, setDoses] = useState([]);
  const [instructionChecks, setInstructionChecks] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiRequest('/api/my/plan');
        if (!active) return;
        setData(res);
        setDoses(res.doses || []);
        const checksMap = {};
        for (const item of res.instruction_checks || []) {
          checksMap[item.instruction_index] = item.completed;
        }
        setInstructionChecks(checksMap);
      } catch (err) {
        if (active) setError(err.message || 'Could not load your care plan');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  async function toggleDose(dose) {
    const nextTaken = !dose.taken;
    setError('');
    setSavingId(`dose_${dose.id}`);
    setDoses((prev) => prev.map((d) => (d.id === dose.id ? { ...d, taken: nextTaken } : d)));
    try {
      const res = await apiRequest(`/api/my/doses/${dose.id}`, {
        method: 'PUT',
        body: JSON.stringify({ taken: nextTaken }),
      });
      setDoses((prev) => prev.map((d) => (d.id === dose.id ? res.dose : d)));
    } catch (err) {
      setDoses((prev) => prev.map((d) => (d.id === dose.id ? { ...d, taken: dose.taken } : d)));
      setError(err.message || 'Failed to update dose');
    } finally {
      setSavingId(null);
    }
  }

  async function toggleInstruction(idx) {
    const prevVal = Boolean(instructionChecks[idx]);
    const nextVal = !prevVal;
    setError('');
    setSavingId(`inst_${idx}`);
    setInstructionChecks((prev) => ({ ...prev, [idx]: nextVal }));
    try {
      await apiRequest(`/api/my/instructions/${idx}`, {
        method: 'PUT',
        body: JSON.stringify({ completed: nextVal }),
      });
    } catch (err) {
      setInstructionChecks((prev) => ({ ...prev, [idx]: prevVal }));
      setError(err.message || 'Failed to update care instruction');
    } finally {
      setSavingId(null);
    }
  }

  const plan = data?.plan;
  const planJson = plan?.plan_json;
  const todayCheckin = data?.today_checkin;

  const medicineInstructionsMap = {};
  for (const m of planJson?.medicines || []) {
    medicineInstructionsMap[m.name] = m.instructions;
  }

  const takenCount = doses.filter((d) => d.taken).length;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader title="My Care Plan" />

      <main className="mx-auto w-full max-w-lg flex-1 space-y-5 px-4 py-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-teal-700">Welcome back</p>
          <h1 className="text-2xl font-semibold text-slate-900">Hello, {user?.name}</h1>
        </div>

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading your care plan...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!loading && !plan && !error && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">No active care plan yet</h2>
            <p className="mt-2 text-sm text-slate-600">
              Your doctor has not sent an approved recovery plan yet. Once your care plan is
              approved, your daily checklist and check-in will appear here.
            </p>
          </div>
        )}

        {!loading && plan && planJson && (
          <>
            {/* Summary card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                  {plan.status === 'completed'
                    ? `Day ${plan.day_number} · Recovery plan completed`
                    : `Day ${plan.day_number}, next day starts in ${formatCountdown(plan.day_started_at, nowMs)}`}
                </span>
                <span className="text-xs text-slate-500">Approved by {plan.doctor_name}</span>
              </div>
              <h2 className="mt-3 text-lg font-semibold text-slate-900">{planJson.condition}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{planJson.summary_plain}</p>
              {(planJson.follow_up?.date_or_timeframe || planJson.follow_up?.with) && (
                <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Follow-up:</span>{' '}
                  {[planJson.follow_up.date_or_timeframe, planJson.follow_up.with]
                    .filter(Boolean)
                    .join(' — ')}
                </div>
              )}
            </section>

            {/* Daily Check-in CTA */}
            <section className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5">
              <div className="flex flex-col gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Day {plan.day_number} Daily Check-in
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Answer {planJson.checkin_questions.length} quick questions so your care team
                    knows how you are feeling today.
                  </p>
                </div>

                {todayCheckin ? (
                  <div className="space-y-2">
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                        RISK_STYLES[todayCheckin.risk_level] || RISK_STYLES.green
                      }`}
                    >
                      Today&apos;s check-in submitted — Status:{' '}
                      <span className="uppercase">{todayCheckin.risk_level}</span>
                    </div>
                    <Link
                      to="/patient/checkin"
                      className="inline-block w-full rounded-xl border border-teal-600 bg-white px-4 py-2.5 text-center text-sm font-medium text-teal-700 hover:bg-teal-50"
                    >
                      Submit another update for Day {plan.day_number}
                    </Link>
                  </div>
                ) : (
                  <Link
                    to="/patient/checkin"
                    className="block w-full rounded-xl bg-teal-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-teal-700"
                  >
                    Start Day {plan.day_number} Check-in
                  </Link>
                )}
              </div>
            </section>

            {/* Today's Medicines (one checkbox per dose, sorted earliest first) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Today&apos;s Medicines</h2>
                {doses.length > 0 && (
                  <span className="text-xs font-medium text-teal-700">
                    {takenCount} of {doses.length} doses taken
                  </span>
                )}
              </div>
              {doses.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No medicine doses scheduled.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {doses.map((dose) => {
                    const instructions = medicineInstructionsMap[dose.medicine_name];
                    return (
                      <li key={dose.id}>
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={dose.taken}
                            disabled={savingId === `dose_${dose.id}`}
                            onChange={() => toggleDose(dose)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                          />
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-sm font-semibold ${
                                  dose.taken ? 'text-slate-400 line-through' : 'text-slate-900'
                                }`}
                              >
                                {dose.medicine_name}
                                {dose.medicine_dose ? ` ${dose.medicine_dose}` : ''},{' '}
                                {dose.scheduled_time}
                              </span>
                              {dose.is_suggested && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                  suggested time
                                </span>
                              )}
                            </div>
                            {instructions && (
                              <p className="mt-1 text-xs text-slate-600">{instructions}</p>
                            )}
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Care Instructions (separate section, persisted in SQLite) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Care Instructions</h2>
              {planJson.care_instructions.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No special care instructions listed.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {planJson.care_instructions.map((inst, idx) => {
                    const done = Boolean(instructionChecks[idx]);
                    return (
                      <li key={idx}>
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={done}
                            disabled={savingId === `inst_${idx}`}
                            onChange={() => toggleInstruction(idx)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                          />
                          <div className="flex-1">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                              {CATEGORY_LABELS[inst.category] || 'Care'}
                            </span>
                            <p
                              className={`mt-0.5 text-sm ${
                                done ? 'text-slate-400 line-through' : 'text-slate-800'
                              }`}
                            >
                              {inst.text}
                            </p>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Warning signs */}
            {planJson.warning_signs.length > 0 && (
              <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900">
                  When to Contact Your Care Team
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Report these warning signs in your check-in or call your clinic:
                </p>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                  {planJson.warning_signs.map((sign, idx) => (
                    <li key={idx}>{sign}</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>

      <PatientDisclaimer />
    </div>
  );
}
