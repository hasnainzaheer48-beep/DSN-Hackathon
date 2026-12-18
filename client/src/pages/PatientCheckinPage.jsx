import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader, PatientDisclaimer } from '../components/Layout.jsx';
import { apiRequest } from '../api/client.js';

export default function PatientCheckinPage() {
  const [plan, setPlan] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiRequest('/api/my/plan');
        if (!active) return;
        setPlan(res.plan);
        if (res.plan?.plan_json?.checkin_questions) {
          const initial = {};
          for (const q of res.plan.plan_json.checkin_questions) {
            if (q.type === 'scale_1_10') initial[q.id] = 3;
            if (q.type === 'number') initial[q.id] = '';
          }
          setAnswers(initial);
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load check-in questions');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  function setAnswer(id, val) {
    setAnswers((prev) => ({ ...prev, [id]: val }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!plan) return;
    setError('');

    const payload = {};
    for (const q of plan.plan_json.checkin_questions) {
      const val = answers[q.id];
      if (q.type === 'yes_no') {
        if (typeof val !== 'boolean') {
          setError(`Please select Yes or No for: "${q.text}"`);
          return;
        }
        payload[q.id] = val;
      } else if (q.type === 'scale_1_10') {
        payload[q.id] = Number(val);
      } else if (q.type === 'number') {
        if (val === '' || val === undefined || Number.isNaN(Number(val))) {
          setError(`Please enter a number for: "${q.text}"`);
          return;
        }
        payload[q.id] = Number(val);
      }
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/api/my/checkins', {
        method: 'POST',
        body: JSON.stringify({ answers: payload }),
      });
      setResult(res.checkin);
    } catch (err) {
      setError(err.message || 'Could not submit check-in');
    } finally {
      setSubmitting(false);
    }
  }

  const questions = plan?.plan_json?.checkin_questions || [];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader title="Daily Check-in" />

      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <Link to="/patient" className="text-xs font-medium text-teal-700 hover:underline">
          &larr; Back to Care Plan
        </Link>

        {loading && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading check-in...
          </div>
        )}

        {!loading && !plan && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            No approved care plan available yet.
          </div>
        )}

        {!loading && plan && result && (
          <section className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h1 className="text-xl font-semibold text-slate-900">Check-in Recorded</h1>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${
                  result.risk_level === 'red'
                    ? 'bg-red-100 text-red-800'
                    : result.risk_level === 'yellow'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {result.risk_level}
              </span>
            </div>

            {result.risk_level === 'red' && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                <p className="font-semibold">Please contact your care team right away</p>
                <p className="mt-1 text-xs leading-relaxed text-red-800">
                  Your answers indicate symptoms that need prompt clinical review. Please call
                  your doctor&apos;s clinic now, or seek urgent / emergency medical care if symptoms
                  are severe or worsening.
                </p>
              </div>
            )}

            {result.risk_level === 'yellow' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-semibold">Flagged for your care team to review</p>
                <p className="mt-1 text-xs text-amber-800">
                  Thank you for sharing how you feel. Your doctor will review these symptoms on
                  the dashboard. If anything gets worse, contact your clinic.
                </p>
              </div>
            )}

            {result.risk_level === 'green' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                <p className="font-semibold">You&apos;re on track today</p>
                <p className="mt-1 text-xs text-emerald-800">
                  Thank you for completing your Day {result.day_number} check-in. Continue following
                  your daily medicines and care instructions.
                </p>
              </div>
            )}

            {result.triggered_rules?.length > 0 && (
              <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
                <div className="font-semibold text-slate-900">Noted symptoms:</div>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {result.triggered_rules.map((r) => (
                    <li key={r.id}>{r.description}</li>
                  ))}
                </ul>
              </div>
            )}

            <Link
              to="/patient"
              className="block w-full rounded-xl bg-teal-600 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-teal-700"
            >
              Return to My Care Plan
            </Link>
          </section>
        )}

        {!loading && plan && !result && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                Day {plan.day_number}
              </span>
              <h1 className="mt-2 text-xl font-semibold text-slate-900">Daily Health Check-in</h1>
              <p className="mt-1 text-xs text-slate-600">{plan.plan_json.condition}</p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {questions.map((q) => (
              <div
                key={q.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{q.text}</p>
                  {q.red_flag_hint && (
                    <p className="mt-1 text-xs text-slate-500">{q.red_flag_hint}</p>
                  )}
                </div>

                {q.type === 'yes_no' && (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setAnswer(q.id, true)}
                      className={`rounded-xl border py-2.5 text-sm font-medium transition ${
                        answers[q.id] === true
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnswer(q.id, false)}
                      className={`rounded-xl border py-2.5 text-sm font-medium transition ${
                        answers[q.id] === false
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      No
                    </button>
                  </div>
                )}

                {q.type === 'scale_1_10' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>1 (Very mild)</span>
                      <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-sm font-bold text-teal-800">
                        {answers[q.id] ?? 3} / 10
                      </span>
                      <span>10 (Severe)</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={answers[q.id] ?? 3}
                      onChange={(e) => setAnswer(q.id, Number(e.target.value))}
                      className="w-full accent-teal-600"
                    />
                  </div>
                )}

                {q.type === 'number' && (
                  <input
                    type="number"
                    step="any"
                    value={answers[q.id] ?? ''}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder="Enter value"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                  />
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting ? 'Submitting check-in...' : 'Submit Check-in'}
            </button>
          </form>
        )}
      </main>

      <PatientDisclaimer />
    </div>
  );
}
