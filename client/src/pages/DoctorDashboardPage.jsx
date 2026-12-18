import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '../components/Layout.jsx';
import { ContactPatientModal } from '../components/ContactPatientModal.jsx';
import { apiRequest } from '../api/client.js';

const RISK_BADGE = {
  red: { label: 'HIGH RISK (RED)', cls: 'bg-red-100 text-red-800 border-red-200' },
  yellow: { label: 'WATCH (YELLOW)', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  green: { label: 'ON TRACK (GREEN)', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  none: { label: 'NO CHECK-IN', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DoctorDashboardPage() {
  const [patients, setPatients] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState(null);
  const [error, setError] = useState('');
  const [simMessage, setSimMessage] = useState('');

  // Add patient form state
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [addingPatient, setAddingPatient] = useState(false);
  const [addError, setAddError] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState(null);

  // Contact patient modal state
  const [contactPatient, setContactPatient] = useState(null);

  const loadDashboard = useCallback(async () => {
    setError('');
    try {
      const [patData, alertData] = await Promise.all([
        apiRequest('/api/patients'),
        apiRequest('/api/alerts'),
      ]);
      setPatients(patData.patients || []);
      setAlerts(alertData.alerts || []);
      setUnreadCount(alertData.unread_count || 0);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleAcknowledge(alertId) {
    setAcknowledgingId(alertId);
    try {
      await apiRequest(`/api/alerts/${alertId}/acknowledge`, { method: 'POST' });
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Failed to acknowledge alert');
    } finally {
      setAcknowledgingId(null);
    }
  }

  async function handleSimulateNextDay() {
    setError('');
    setSimMessage('');
    setSimulating(true);
    try {
      const res = await apiRequest('/api/demo/simulate-next-day', { method: 'POST' });
      setSimMessage(
        `Advanced ${res.updated_count} active care plan(s) to the next day. Patients can now submit a new daily check-in.`
      );
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Failed to simulate next day');
    } finally {
      setSimulating(false);
    }
  }

  async function handleAddPatient(e) {
    e.preventDefault();
    setAddError('');
    setAddingPatient(true);
    try {
      const payload = {
        name: newName,
        email: newEmail,
        phone: newPhone,
        ...(newPassword.trim() ? { password: newPassword } : {}),
      };
      const res = await apiRequest('/api/patients', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCreatedCredentials({
        name: res.patient.name,
        email: res.patient.email,
        temporary_password: res.temporary_password,
      });
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setShowAddPatient(false);
      await loadDashboard();
    } catch (err) {
      setAddError(err.message || 'Failed to add patient');
    } finally {
      setAddingPatient(false);
    }
  }

  const unreadAlerts = alerts.filter((a) => !a.acknowledged);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader title="Doctor Dashboard" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold text-slate-900">Patient Risk Triage</h1>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                  {unreadCount} Unread Alert{unreadCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Patients are automatically sorted by deterministic risk score (Red &gt; Yellow &gt;
              Green).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowAddPatient((v) => !v);
                setAddError('');
              }}
              className="rounded-lg border border-teal-600 bg-white px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
            >
              {showAddPatient ? 'Close' : '+ Add Patient'}
            </button>
            <Link
              to="/doctor/plans/new"
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
            >
              + New Care Plan
            </Link>
            <button
              type="button"
              onClick={handleSimulateNextDay}
              disabled={simulating}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {simulating ? 'Advancing day...' : 'Simulate Next Day'}
            </button>
          </div>
        </div>

        {/* Unread Alerts Section */}
        {unreadAlerts.length > 0 && (
          <section className="mt-5 space-y-2.5 rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-red-900">
                Unread Red Alerts ({unreadAlerts.length})
              </h2>
            </div>
            <div className="space-y-2">
              {unreadAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {alert.patient_name}{' '}
                      <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-bold uppercase text-red-800">
                        {alert.level}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-red-800">{alert.reason}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {formatTime(alert.created_at)} · Email: {alert.email_status}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/doctor/patients/${alert.patient_id}`}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Open patient
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(alert.id)}
                      disabled={acknowledgingId === alert.id}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {acknowledgingId === alert.id ? 'Saving...' : 'Acknowledge'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {createdCredentials && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm text-teal-900">
            <div>
              <span className="font-semibold">Patient created:</span> {createdCredentials.name} (
              {createdCredentials.email})
              {createdCredentials.temporary_password && (
                <span className="ml-2">
                  — Temporary password (shown once):{' '}
                  <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-teal-900">
                    {createdCredentials.temporary_password}
                  </code>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="text-xs font-medium text-teal-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {showAddPatient && (
          <form
            onSubmit={handleAddPatient}
            className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Add New Patient</h2>
              <span className="text-xs text-slate-500">
                Leave password blank to generate a one-time temporary password
              </span>
            </div>
            {addError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {addError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                required
                placeholder="Full name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email address"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="tel"
                required
                placeholder="Phone (e.g. +92-300-1234567)"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="Password (optional, min 8)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddPatient(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingPatient}
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-60"
              >
                {addingPatient ? 'Creating...' : 'Create Patient'}
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {simMessage && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
            {simMessage}
          </div>
        )}

        {loading ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading patients...
          </div>
        ) : patients.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No patients yet. Click <strong>+ Add Patient</strong> above to enroll your first patient.
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Patient &amp; Triage Reason</th>
                  <th className="px-5 py-3.5">Care Plan</th>
                  <th className="px-5 py-3.5">Risk Level</th>
                  <th className="px-5 py-3.5">Latest Check-in</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {patients.map((p) => {
                  const badge = RISK_BADGE[p.risk_level] || RISK_BADGE.none;
                  const triggered = p.latest_checkin?.triggered_rules || [];
                  const showReason =
                    (p.risk_level === 'red' || p.risk_level === 'yellow') && triggered.length > 0;
                  const needsContact = p.risk_level === 'red' || p.risk_level === 'yellow';

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 align-top">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {p.email}
                          {p.phone ? ` · ${p.phone}` : ''}
                        </div>
                        {showReason && (
                          <div
                            className={`mt-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                              p.risk_level === 'red'
                                ? 'border-red-200 bg-red-50 text-red-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            <span className="font-semibold">Triggered:</span>{' '}
                            {triggered.map((r) => r.description).join(' • ')}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top">
                        {p.latest_plan ? (
                          <div>
                            <div className="font-medium text-slate-800">
                              {p.latest_plan.condition}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              <span className="capitalize">{p.latest_plan.status}</span> · Day{' '}
                              {p.latest_plan.day_number}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No plan yet</span>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 align-top text-xs text-slate-600">
                        {p.latest_checkin ? (
                          <div>
                            <div>Day {p.latest_checkin.day_number}</div>
                            <div className="text-slate-400">
                              {formatTime(p.latest_checkin.created_at)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right align-top">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          {needsContact && (
                            <button
                              type="button"
                              onClick={() => setContactPatient(p)}
                              className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                            >
                              Contact patient
                            </button>
                          )}
                          {!p.latest_plan && (
                            <Link
                              to={`/doctor/plans/new?patientId=${p.id}`}
                              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
                            >
                              Create plan
                            </Link>
                          )}
                          {p.latest_plan?.status === 'draft' && (
                            <Link
                              to={`/doctor/plans/${p.latest_plan.id}/review`}
                              className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                            >
                              Review draft
                            </Link>
                          )}
                          <Link
                            to={`/doctor/patients/${p.id}/report`}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Report
                          </Link>
                          <Link
                            to={`/doctor/patients/${p.id}`}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            View detail
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {contactPatient && (
        <ContactPatientModal
          patient={contactPatient}
          onClose={() => setContactPatient(null)}
          onContactLogged={() => {}}
        />
      )}
    </div>
  );
}
