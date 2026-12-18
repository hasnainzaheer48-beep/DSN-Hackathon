import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AppHeader } from '../components/Layout.jsx';
import { ContactPatientModal } from '../components/ContactPatientModal.jsx';
import { apiRequest } from '../api/client.js';

const RISK_STYLES = {
  red: 'bg-red-100 text-red-800 border-red-200',
  yellow: 'bg-amber-100 text-amber-800 border-amber-200',
  green: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

function formatAnswer(val) {
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  return String(val);
}

export default function DoctorPatientDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const approvedNotice = location.state?.approvedNotice;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showContact, setShowContact] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const res = await apiRequest(`/api/patients/${id}/checkins`);
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load patient details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const patient = data?.patient;
  const plan = data?.plan;
  const checkins = data?.checkins || [];
  const contactLog = data?.contact_log || [];
  const latestRisk = checkins[0]?.risk_level;
  const needsContact = latestRisk === 'red' || latestRisk === 'yellow';

  const questionLookup = {};
  for (const q of plan?.plan_json?.checkin_questions || []) {
    questionLookup[q.id] = q.text;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader title="Patient Detail" />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link to="/doctor" className="text-xs font-medium text-teal-700 hover:underline">
          &larr; Back to Dashboard
        </Link>

        {approvedNotice && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
            Care plan approved and sent to the patient.
          </div>
        )}

        {loading && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading patient timeline...
          </div>
        )}

        {!loading && error && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!loading && patient && (
          <div className="mt-4 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">{patient.name}</h1>
                <p className="text-sm text-slate-500">
                  {patient.email}
                  {patient.phone ? ` · ${patient.phone}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/doctor/patients/${patient.id}/report`}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Follow-up report
                </Link>
                {needsContact && (
                  <button
                    type="button"
                    onClick={() => setShowContact(true)}
                    className="rounded-lg border border-teal-600 bg-white px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
                  >
                    Contact patient
                  </button>
                )}
                {!plan ? (
                  <Link
                    to={`/doctor/plans/new?patientId=${patient.id}`}
                    className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
                  >
                    + Create Care Plan
                  </Link>
                ) : plan.status === 'draft' ? (
                  <Link
                    to={`/doctor/plans/${plan.id}/review`}
                    className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
                  >
                    Review &amp; Approve Draft
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
              {/* Care Plan Summary + Contact Log */}
              <div className="space-y-6 lg:col-span-2">
                <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">Care Plan</h2>
                    {plan && (
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold uppercase text-teal-800">
                        {plan.status} · Day {plan.day_number}
                      </span>
                    )}
                  </div>

                  {!plan ? (
                    <p className="text-sm text-slate-500">
                      No care plan created for this patient yet.
                    </p>
                  ) : (
                    <div className="space-y-4 text-sm">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {plan.plan_json.condition}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {plan.plan_json.summary_plain}
                        </p>
                      </div>

                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Medicines ({plan.plan_json.medicines.length})
                        </div>
                        <ul className="mt-1.5 space-y-1.5 text-xs text-slate-700">
                          {plan.plan_json.medicines.map((m, i) => (
                            <li key={i} className="rounded-lg bg-slate-50 px-3 py-2">
                              <span className="font-semibold">{m.name}</span> {m.dose}
                              {m.times?.length > 0 && (
                                <span className="text-slate-500"> — {m.times.join(', ')}</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>

                      {(plan.plan_json.follow_up?.date_or_timeframe ||
                        plan.plan_json.follow_up?.with) && (
                        <div className="text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">Follow-up:</span>{' '}
                          {[
                            plan.plan_json.follow_up.date_or_timeframe,
                            plan.plan_json.follow_up.with,
                          ]
                            .filter(Boolean)
                            .join(' — ')}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Doctor Contact Log */}
                <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-base font-semibold text-slate-900">
                    Contact Log ({contactLog.length})
                  </h2>
                  {contactLog.length === 0 ? (
                    <p className="text-xs text-slate-500">No contact attempts recorded yet.</p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {contactLog.map((entry) => (
                        <li key={entry.id} className="rounded-lg bg-slate-50 px-3 py-2">
                          <div className="flex items-center justify-between font-medium text-slate-800">
                            <span className="uppercase">{entry.method.replace('_', ' ')}</span>
                            <span className="text-slate-400">
                              {new Date(entry.created_at).toLocaleString()}
                            </span>
                          </div>
                          {entry.note && <div className="mt-0.5 text-slate-600">{entry.note}</div>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Check-in Timeline */}
              <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Check-in Timeline ({checkins.length})
                </h2>

                {checkins.length === 0 ? (
                  <p className="text-sm text-slate-500">No check-ins submitted yet.</p>
                ) : (
                  <div className="space-y-4">
                    {checkins.map((c) => (
                      <div key={c.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              Day {c.day_number}
                            </span>
                            {c.missed && (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                Missed
                              </span>
                            )}
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${
                                RISK_STYLES[c.risk_level] || RISK_STYLES.green
                              }`}
                            >
                              {c.risk_level}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400">
                            {new Date(c.created_at).toLocaleString()}
                          </span>
                        </div>

                        {c.triggered_rules?.length > 0 && (
                          <div
                            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                              c.risk_level === 'red'
                                ? 'border-red-200 bg-red-50 text-red-900'
                                : 'border-amber-200 bg-amber-50 text-amber-900'
                            }`}
                          >
                            <div className="font-semibold">Triggered rules:</div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4">
                              {c.triggered_rules.map((r) => (
                                <li key={r.id}>{r.description}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {Object.keys(c.answers || {}).length > 0 && (
                          <div className="mt-3 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                            {Object.entries(c.answers || {}).map(([qId, val]) => (
                              <div
                                key={qId}
                                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5"
                              >
                                <span
                                  className="truncate pr-2 text-slate-600"
                                  title={questionLookup[qId] || qId}
                                >
                                  {qId.replace(/_/g, ' ')}
                                </span>
                                <span className="font-semibold text-slate-900">
                                  {formatAnswer(val)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      {showContact && patient && (
        <ContactPatientModal
          patient={patient}
          onClose={() => setShowContact(false)}
          onContactLogged={(entry) =>
            setData((prev) =>
              prev ? { ...prev, contact_log: [entry, ...(prev.contact_log || [])] } : prev
            )
          }
        />
      )}
    </div>
  );
}
