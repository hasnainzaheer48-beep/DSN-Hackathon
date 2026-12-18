import { useState } from 'react';
import { apiRequest } from '../api/client.js';

export function ContactPatientModal({ patient, onClose, onContactLogged }) {
  const [subject, setSubject] = useState(`CareLoop Follow-up for ${patient.name}`);
  const [message, setMessage] = useState(
    'Hello, we reviewed your recent CareLoop check-in and would like to check how you are feeling. Please call our clinic or reply when you can.'
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function logAttempt(method, extra = {}) {
    setError('');
    try {
      const res = await apiRequest(`/api/patients/${patient.id}/contact`, {
        method: 'POST',
        body: JSON.stringify({ method, ...extra }),
      });
      if (onContactLogged) {
        onContactLogged(res.contact_log_entry);
      }
      return res;
    } catch (err) {
      setError(err.message || 'Failed to log contact attempt');
      return null;
    }
  }

  async function handleSendEmail(e) {
    e.preventDefault();
    setSuccess('');
    setSending(true);
    const res = await logAttempt('careloop_email', { subject, message });
    setSending(false);
    if (res) {
      setSuccess(`Email ${res.email_status === 'sent' ? 'sent' : 'logged'} and recorded in contact log.`);
    }
  }

  const mailtoHref = `mailto:${encodeURIComponent(patient.email)}?subject=${encodeURIComponent(
    `CareLoop Follow-up: ${patient.name}`
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Contact {patient.name}</h2>
            <p className="text-xs text-slate-500">
              Every contact action is recorded in the patient&apos;s contact log.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {patient.phone ? (
            <a
              href={`tel:${patient.phone}`}
              onClick={() => logAttempt('phone')}
              className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Call Phone
              </span>
              <span className="mt-0.5 text-sm font-medium text-teal-700">{patient.phone}</span>
            </a>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-400">
              No phone on file
            </div>
          )}

          <a
            href={mailtoHref}
            onClick={() => logAttempt('mailto')}
            className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 hover:border-teal-500 hover:bg-teal-50/40"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Open Email App
            </span>
            <span className="mt-0.5 truncate text-sm font-medium text-teal-700">
              {patient.email}
            </span>
          </a>
        </div>

        <form onSubmit={handleSendEmail} className="mt-5 space-y-3 border-t border-slate-200 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Send email via CareLoop</h3>
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
              {success}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Message</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {sending ? 'Sending...' : 'Send email via CareLoop'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
