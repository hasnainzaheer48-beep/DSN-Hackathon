import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppHeader } from '../components/Layout.jsx';
import { apiRequest } from '../api/client.js';

export default function DoctorReviewPlanPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [meta, setMeta] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const extractionSource = location.state?.source;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiRequest(`/api/plans/${id}`);
        if (!active) return;
        setMeta(data.plan);
        setForm({
          unreadable_parts: [],
          ...data.plan.plan_json,
          medicines: (data.plan.plan_json.medicines || []).map((m) => ({
            confidence: 'high',
            note: '',
            ...m,
          })),
        });
      } catch (err) {
        if (active) setError(err.message || 'Failed to load care plan');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateMedicine(index, key, value) {
    setForm((prev) => {
      const meds = [...prev.medicines];
      // Editing a low-confidence medicine confirms that the doctor reviewed/corrected it
      meds[index] = {
        ...meds[index],
        [key]: value,
        confidence: 'high',
      };
      return { ...prev, medicines: meds };
    });
  }

  function confirmMedicine(index) {
    setForm((prev) => {
      const meds = [...prev.medicines];
      meds[index] = {
        ...meds[index],
        confidence: 'high',
      };
      return { ...prev, medicines: meds };
    });
  }

  function addMedicine() {
    setForm((prev) => ({
      ...prev,
      medicines: [
        ...prev.medicines,
        { name: '', dose: '', times: ['08:00'], instructions: '', confidence: 'high', note: '' },
      ],
    }));
  }

  function removeMedicine(index) {
    setForm((prev) => ({
      ...prev,
      medicines: prev.medicines.filter((_, i) => i !== index),
    }));
  }

  function updateInstruction(index, key, value) {
    setForm((prev) => {
      const list = [...prev.care_instructions];
      list[index] = { ...list[index], [key]: value };
      return { ...prev, care_instructions: list };
    });
  }

  function addInstruction() {
    setForm((prev) => ({
      ...prev,
      care_instructions: [...prev.care_instructions, { category: 'other', text: '' }],
    }));
  }

  function removeInstruction(index) {
    setForm((prev) => ({
      ...prev,
      care_instructions: prev.care_instructions.filter((_, i) => i !== index),
    }));
  }

  function updateWarningSign(index, value) {
    setForm((prev) => {
      const list = [...prev.warning_signs];
      list[index] = value;
      return { ...prev, warning_signs: list };
    });
  }

  function addWarningSign() {
    setForm((prev) => ({
      ...prev,
      warning_signs: [...prev.warning_signs, ''],
    }));
  }

  function removeWarningSign(index) {
    setForm((prev) => ({
      ...prev,
      warning_signs: prev.warning_signs.filter((_, i) => i !== index),
    }));
  }

  function updateQuestion(index, key, value) {
    setForm((prev) => {
      const list = [...prev.checkin_questions];
      list[index] = { ...list[index], [key]: value };
      return { ...prev, checkin_questions: list };
    });
  }

  function addQuestion() {
    if (form.checkin_questions.length >= 5) return;
    setForm((prev) => ({
      ...prev,
      checkin_questions: [
        ...prev.checkin_questions,
        {
          id: `custom_question_${prev.checkin_questions.length + 1}`,
          text: '',
          type: 'yes_no',
          red_flag_hint: '',
        },
      ],
    }));
  }

  function removeQuestion(index) {
    if (form.checkin_questions.length <= 3) return;
    setForm((prev) => ({
      ...prev,
      checkin_questions: prev.checkin_questions.filter((_, i) => i !== index),
    }));
  }

  function cleanPayload() {
    return {
      ...form,
      medicines: form.medicines
        .filter((m) => m.name.trim())
        .map((m) => ({
          ...m,
          confidence: m.confidence || 'high',
          note: m.note || '',
        })),
      care_instructions: form.care_instructions.filter((c) => c.text.trim()),
      warning_signs: form.warning_signs.map((w) => w.trim()).filter(Boolean),
      unreadable_parts: (form.unreadable_parts || []).map((u) => u.trim()).filter(Boolean),
      follow_up: {
        date_or_timeframe: form.follow_up?.date_or_timeframe?.trim() || null,
        with: form.follow_up?.with?.trim() || null,
      },
    };
  }

  const lowConfidenceCount = (form?.medicines || []).filter(
    (m) => m.confidence === 'low'
  ).length;
  const isImagePlan = meta?.source_type === 'image' || location.state?.fromImage;

  async function handleSaveDraft() {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const res = await apiRequest(`/api/plans/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ plan_json: cleanPayload() }),
      });
      setMeta(res.plan);
      setForm(res.plan.plan_json);
      setNotice('Draft saved.');
    } catch (err) {
      setError(err.message || 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  }

  async function handleApprove() {
    if (lowConfidenceCount > 0) {
      setError('Please verify or edit every flagged low-confidence medicine before approving.');
      return;
    }
    setError('');
    setNotice('');
    setApproving(true);
    try {
      if (meta?.status === 'draft') {
        await apiRequest(`/api/plans/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ plan_json: cleanPayload() }),
        });
      }
      await apiRequest(`/api/plans/${id}/approve`, { method: 'POST' });
      navigate(`/doctor/patients/${meta.patient_id}`, {
        state: { approvedNotice: true },
      });
    } catch (err) {
      setError(err.message || 'Failed to approve care plan');
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader title="Review & Approve Care Plan" />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <Link to="/doctor" className="text-xs font-medium text-teal-700 hover:underline">
          &larr; Back to Dashboard
        </Link>

        {loading && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading extracted care plan...
          </div>
        )}

        {!loading && error && !form && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!loading && form && meta && (
          <div className="mt-3 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">
                  Review Plan for {meta.patient_name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-medium uppercase text-slate-700">
                    {meta.status}
                  </span>
                  {isImagePlan && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-900">
                      Image extraction
                    </span>
                  )}
                  {extractionSource && (
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-teal-800">
                      Extracted via {extractionSource === 'gemini' ? 'Gemini' : 'Mock fallback'}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-2">
                  {meta.status === 'draft' && (
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={saving || approving}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save draft'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={
                      saving || approving || meta.status === 'approved' || lowConfidenceCount > 0
                    }
                    className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {approving
                      ? 'Approving...'
                      : meta.status === 'approved'
                        ? 'Approved'
                        : 'Approve and send to patient'}
                  </button>
                </div>
                {lowConfidenceCount > 0 && meta.status === 'draft' && (
                  <p className="text-xs font-medium text-amber-800">
                    Verify or edit {lowConfidenceCount} flagged medicine
                    {lowConfidenceCount > 1 ? 's' : ''} before approving.
                  </p>
                )}
              </div>
            </div>

            {isImagePlan && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900">
                AI read this image. Verify every medicine and dose before approving.
              </div>
            )}

            {form.unreadable_parts?.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <div className="font-semibold">Unreadable parts flagged by AI:</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-amber-800">
                  {form.unreadable_parts.map((part, idx) => (
                    <li key={idx}>{part}</li>
                  ))}
                </ul>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
                {notice}
              </div>
            )}

            {/* Overview */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Overview</h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Condition</label>
                <input
                  type="text"
                  value={form.condition}
                  onChange={(e) => updateField('condition', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Patient-friendly summary
                </label>
                <textarea
                  rows={3}
                  value={form.summary_plain}
                  onChange={(e) => updateField('summary_plain', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Follow-up timeframe
                  </label>
                  <input
                    type="text"
                    value={form.follow_up?.date_or_timeframe || ''}
                    onChange={(e) =>
                      updateField('follow_up', {
                        ...form.follow_up,
                        date_or_timeframe: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Follow-up with
                  </label>
                  <input
                    type="text"
                    value={form.follow_up?.with || ''}
                    onChange={(e) =>
                      updateField('follow_up', {
                        ...form.follow_up,
                        with: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </section>

            {/* Medicines */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Medicines</h2>
                <button
                  type="button"
                  onClick={addMedicine}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                >
                  + Add medicine
                </button>
              </div>
              {form.medicines.map((med, idx) => {
                const isLow = med.confidence === 'low';
                return (
                  <div
                    key={idx}
                    className={`space-y-3 rounded-xl border p-4 ${
                      isLow ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isLow ? (
                          <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            Please verify
                          </span>
                        ) : (
                          med.note && (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                              Verified
                            </span>
                          )
                        )}
                        {med.note && <span className="text-xs text-amber-900">{med.note}</span>}
                      </div>
                      {isLow && (
                        <button
                          type="button"
                          onClick={() => confirmMedicine(idx)}
                          className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          Confirm medicine
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        placeholder="Name"
                        value={med.name}
                        onChange={(e) => updateMedicine(idx, 'name', e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Dose (e.g. 500 mg)"
                        value={med.dose}
                        onChange={(e) => updateMedicine(idx, 'dose', e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Times (comma separated)"
                        value={(med.times || []).join(', ')}
                        onChange={(e) =>
                          updateMedicine(
                            idx,
                            'times',
                            e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        placeholder="Instructions"
                        value={med.instructions}
                        onChange={(e) => updateMedicine(idx, 'instructions', e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => removeMedicine(idx)}
                        className="text-xs text-slate-500 hover:text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Care Instructions */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Care Instructions</h2>
                <button
                  type="button"
                  onClick={addInstruction}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                >
                  + Add instruction
                </button>
              </div>
              {form.care_instructions.map((inst, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-3">
                  <select
                    value={inst.category}
                    onChange={(e) => updateInstruction(idx, 'category', e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="wound_care">Wound care</option>
                    <option value="diet">Diet</option>
                    <option value="activity">Activity</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="text"
                    value={inst.text}
                    onChange={(e) => updateInstruction(idx, 'text', e.target.value)}
                    className="min-w-60 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeInstruction(idx)}
                    className="text-xs text-slate-500 hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </section>

            {/* Warning Signs */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Warning Signs</h2>
                <button
                  type="button"
                  onClick={addWarningSign}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                >
                  + Add warning sign
                </button>
              </div>
              {form.warning_signs.map((sign, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <input
                    type="text"
                    value={sign}
                    onChange={(e) => updateWarningSign(idx, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeWarningSign(idx)}
                    className="text-xs text-slate-500 hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </section>

            {/* Check-in Questions */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Daily Check-in Questions ({form.checkin_questions.length}/5)
                  </h2>
                  <p className="text-xs text-slate-500">
                    3 to 5 questions. Evaluated deterministically by the safety rules engine.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addQuestion}
                  disabled={form.checkin_questions.length >= 5}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                >
                  + Add question
                </button>
              </div>
              {form.checkin_questions.map((q, idx) => (
                <div key={idx} className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      placeholder="snake_case_id"
                      value={q.id}
                      onChange={(e) => updateQuestion(idx, 'id', e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                    />
                    <select
                      value={q.type}
                      onChange={(e) => updateQuestion(idx, 'type', e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    >
                      <option value="yes_no">Yes / No</option>
                      <option value="scale_1_10">Scale 1–10</option>
                      <option value="number">Number</option>
                    </select>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={form.checkin_questions.length <= 3}
                        onClick={() => removeQuestion(idx)}
                        className="text-xs text-slate-500 hover:text-red-600 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Question text for patient"
                    value={q.text}
                    onChange={(e) => updateQuestion(idx, 'text', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Red-flag hint (informational only)"
                    value={q.red_flag_hint}
                    onChange={(e) => updateQuestion(idx, 'red_flag_hint', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600"
                  />
                </div>
              ))}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
