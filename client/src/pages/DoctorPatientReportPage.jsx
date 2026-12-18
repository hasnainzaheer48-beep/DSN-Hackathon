import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppHeader } from '../components/Layout.jsx';
import { apiRequest } from '../api/client.js';

const RISK_STYLES = {
  red: 'bg-red-100 text-red-800 border-red-200',
  yellow: 'bg-amber-100 text-amber-800 border-amber-200',
  green: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  none: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function DoctorPatientReportPage() {
  const { id } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiRequest(`/api/patients/${id}/report`);
        if (active) setReport(res.report);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load follow-up report');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <AppHeader title="Follow-up Report" />
      <main className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:px-0 print:py-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            to={`/doctor/patients/${id}`}
            className="text-xs font-medium text-teal-700 hover:underline"
          >
            &larr; Back to Patient Detail
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!report}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
          >
            Print / Save as PDF
          </button>
        </div>

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Generating follow-up report...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!loading && report && (
          <article className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:p-2 print:shadow-none sm:p-8">
            {/* Header */}
            <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                  CareLoop Clinical Follow-up Report
                </p>
                <h1 className="mt-1 text-2xl font-semibold text-slate-900">
                  {report.patient.name}
                </h1>
                <p className="mt-0.5 text-xs text-slate-600">
                  {report.patient.email}
                  {report.patient.phone ? ` · ${report.patient.phone}` : ''}
                </p>
              </div>
              <div className="text-right text-xs text-slate-500">
                <div>Generated: {new Date(report.generated_at).toLocaleString()}</div>
                <div className="mt-1.5">
                  Highest Risk:{' '}
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 font-semibold uppercase ${
                      RISK_STYLES[report.highest_risk_level] || RISK_STYLES.none
                    }`}
                  >
                    {report.highest_risk_level}
                  </span>
                </div>
              </div>
            </header>

            {/* Narrative summary */}
            <section className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                Summary (from verified CareLoop metrics)
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-800">
                {report.narrative_summary}
              </p>
            </section>

            {/* Plan & KPI Grid */}
            <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">
                  Current Day / Period
                </div>
                <div className="mt-1 text-lg font-semibold text-slate-900">
                  {report.plan
                    ? `Day ${report.plan.day_number} / ${report.plan.follow_up_days}`
                    : 'No plan'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">Check-ins</div>
                <div className="mt-1 text-lg font-semibold text-slate-900">
                  {report.checkins_summary.completed} done · {report.checkins_summary.missed} missed
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">
                  Medicine Adherence
                </div>
                <div className="mt-1 text-lg font-semibold text-slate-900">
                  {report.medicine_adherence.overall.percentage === null
                    ? 'N/A'
                    : `${report.medicine_adherence.overall.percentage}%`}
                </div>
                <div className="text-[11px] text-slate-500">
                  {report.medicine_adherence.overall.taken} /{' '}
                  {report.medicine_adherence.overall.total} doses
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">
                  Alerts / Contacts
                </div>
                <div className="mt-1 text-lg font-semibold text-slate-900">
                  {report.alerts.length} alerts · {report.contact_log.length} contacts
                </div>
              </div>
            </section>

            {/* Plan Details */}
            {report.plan && (
              <section className="space-y-2 border-t border-slate-200 pt-5 text-sm">
                <h2 className="text-base font-semibold text-slate-900">Care Plan Details</h2>
                <div className="grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-3">
                  <div>
                    <span className="font-semibold text-slate-900">Condition:</span>{' '}
                    {report.plan.condition}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Status:</span>{' '}
                    <span className="capitalize">{report.plan.status}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Follow-up:</span>{' '}
                    {[
                      report.plan.follow_up?.date_or_timeframe,
                      report.plan.follow_up?.with,
                    ]
                      .filter(Boolean)
                      .join(' — ') || `${report.plan.follow_up_days} days`}
                  </div>
                </div>
              </section>
            )}

            {/* Adherence Per Day */}
            <section className="space-y-2 border-t border-slate-200 pt-5">
              <h2 className="text-base font-semibold text-slate-900">
                Medicine Adherence Per Day
              </h2>
              {report.medicine_adherence.per_day.length === 0 ? (
                <p className="text-xs text-slate-500">No medicine doses tracked yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {report.medicine_adherence.per_day.map((d) => (
                    <div key={d.day_number} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div className="font-semibold text-slate-800">Day {d.day_number}</div>
                      <div className="text-slate-600">
                        {d.percentage === null ? 'N/A' : `${d.percentage}%`} ({d.taken}/{d.total})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Red-Flag Symptoms */}
            <section className="space-y-2 border-t border-slate-200 pt-5">
              <h2 className="text-base font-semibold text-slate-900">
                Red-Flag Symptoms Reported
              </h2>
              {report.red_flag_symptoms.length === 0 ? (
                <p className="text-xs text-slate-500">None reported.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5 text-xs text-red-800">
                  {report.red_flag_symptoms.map((sym, idx) => (
                    <li key={idx}>{sym}</li>
                  ))}
                </ul>
              )}
            </section>

            {/* Day-by-Day Timeline */}
            <section className="space-y-2 border-t border-slate-200 pt-5">
              <h2 className="text-base font-semibold text-slate-900">Day-by-Day Risk Timeline</h2>
              {report.timeline.length === 0 ? (
                <p className="text-xs text-slate-500">No check-ins recorded yet.</p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Day</th>
                      <th className="py-2 pr-3">Risk</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Triggered Rules</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.timeline.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-3 font-semibold text-slate-900">
                          Day {item.day_number}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              RISK_STYLES[item.risk_level] || RISK_STYLES.none
                            }`}
                          >
                            {item.risk_level}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-600">
                          {item.missed ? 'Missed' : 'Completed'}
                        </td>
                        <td className="py-2 text-slate-700">
                          {item.triggered_rules.length > 0
                            ? item.triggered_rules.map((r) => r.description).join('; ')
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Alerts & Contact Log */}
            <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2">
              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Alerts Raised ({report.alerts.length})
                </h2>
                {report.alerts.length === 0 ? (
                  <p className="text-xs text-slate-500">No alerts raised.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {report.alerts.map((a) => (
                      <li key={a.id} className="rounded-lg bg-slate-50 px-3 py-2">
                        <div className="font-semibold text-slate-900">
                          {a.level.toUpperCase()} — {a.acknowledged ? 'Acknowledged' : 'Unread'}
                        </div>
                        <div className="text-slate-700">{a.reason}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(a.created_at).toLocaleString()} · Email: {a.email_status}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Doctor Contact Log ({report.contact_log.length})
                </h2>
                {report.contact_log.length === 0 ? (
                  <p className="text-xs text-slate-500">No contact attempts logged.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {report.contact_log.map((c) => (
                      <li key={c.id} className="rounded-lg bg-slate-50 px-3 py-2">
                        <div className="font-semibold uppercase text-slate-900">
                          {c.method.replace('_', ' ')}
                        </div>
                        {c.note && <div className="text-slate-700">{c.note}</div>}
                        <div className="text-[11px] text-slate-400">
                          {new Date(c.created_at).toLocaleString()} · {c.doctor_name}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
