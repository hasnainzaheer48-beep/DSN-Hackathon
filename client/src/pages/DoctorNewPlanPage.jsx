import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppHeader } from '../components/Layout.jsx';
import { apiRequest } from '../api/client.js';

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export default function DoctorNewPlanPage() {
  const [searchParams] = useSearchParams();
  const initialPatientId = searchParams.get('patientId') || '';

  const [mode, setMode] = useState('text'); // 'text' | 'image'
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState(initialPatientId);
  const [summaryText, setSummaryText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragging, setDragging] = useState(false);

  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingSample, setLoadingSample] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiRequest('/api/patients');
        if (!active) return;
        setPatients(data.patients || []);
        if (!initialPatientId && data.patients?.length) {
          const withoutPlan = data.patients.find((p) => !p.latest_plan);
          setPatientId(String((withoutPlan || data.patients[0]).id));
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load patients');
      } finally {
        if (active) setLoadingPatients(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [initialPatientId]);

  useEffect(() => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  function handleFileChosen(file) {
    setError('');
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Unsupported file type. Please upload a JPEG, PNG, WebP image, or PDF.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('File exceeds the 8 MB limit. Please choose a smaller image or PDF.');
      return;
    }
    setSelectedFile(file);
  }

  async function handleLoadSample() {
    setError('');
    setLoadingSample(true);
    try {
      const data = await apiRequest('/api/plans/sample-summary');
      setSummaryText(data.summary_text || '');
    } catch (err) {
      setError(err.message || 'Failed to load sample summary');
    } finally {
      setLoadingSample(false);
    }
  }

  async function handleExtract(e) {
    e.preventDefault();
    if (!patientId) {
      setError('Please select a patient.');
      return;
    }

    if (mode === 'text') {
      if (summaryText.trim().length < 20) {
        setError('Please paste a discharge summary (at least 20 characters).');
        return;
      }

      setError('');
      setExtracting(true);
      try {
        const data = await apiRequest('/api/plans/extract', {
          method: 'POST',
          body: JSON.stringify({
            patient_id: Number(patientId),
            summary_text: summaryText,
          }),
        });
        navigate(`/doctor/plans/${data.plan.id}/review`, {
          state: { source: data.source, fromImage: false },
        });
      } catch (err) {
        setError(err.message || 'Extraction failed');
      } finally {
        setExtracting(false);
      }
      return;
    }

    // Image / PDF mode
    if (!selectedFile) {
      setError('Please select or drop a prescription or discharge summary image.');
      return;
    }

    setError('');
    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append('patient_id', String(Number(patientId)));
      formData.append('image', selectedFile);

      const data = await apiRequest('/api/plans/extract-image', {
        method: 'POST',
        body: formData,
      });
      navigate(`/doctor/plans/${data.plan.id}/review`, {
        state: { source: data.source, fromImage: true },
      });
    } catch (err) {
      setError(err.message || 'Image extraction failed');
    } finally {
      setExtracting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader title="New Care Plan" />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <Link to="/doctor" className="text-xs font-medium text-teal-700 hover:underline">
              &larr; Back to Dashboard
            </Link>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">
              Create Care Plan from Discharge Summary
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Paste discharge text or upload a prescription/summary photo. Gemini converts it into
              a structured draft for your review and approval.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={handleExtract}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          {/* Mode toggle */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              disabled={extracting}
              onClick={() => {
                setMode('text');
                setError('');
              }}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                mode === 'text'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paste text
            </button>
            <button
              type="button"
              disabled={extracting}
              onClick={() => {
                setMode('image');
                setError('');
              }}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                mode === 'image'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Upload image
            </button>
          </div>

          <div>
            <label htmlFor="patient" className="mb-1.5 block text-sm font-medium text-slate-800">
              Patient
            </label>
            <select
              id="patient"
              value={patientId}
              disabled={loadingPatients || extracting}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            >
              {loadingPatients ? (
                <option value="">Loading patients...</option>
              ) : (
                patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.email})
                    {p.latest_plan ? ` — ${p.latest_plan.status} plan` : ' — No plan yet'}
                  </option>
                ))
              )}
            </select>
          </div>

          {mode === 'text' ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="summary" className="block text-sm font-medium text-slate-800">
                  Hospital Discharge Summary
                </label>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  disabled={loadingSample || extracting}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-60"
                >
                  {loadingSample ? 'Loading...' : 'Load sample summary'}
                </button>
              </div>
              <textarea
                id="summary"
                rows={13}
                value={summaryText}
                disabled={extracting}
                onChange={(e) => setSummaryText(e.target.value)}
                placeholder="Paste hospital discharge summary text here (no real patient data)..."
                className="w-full rounded-xl border border-slate-300 p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-sm font-medium text-slate-800">
                Prescription or Summary Photo / PDF (max 8 MB)
              </label>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  handleFileChosen(file);
                }}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
                  dragging
                    ? 'border-teal-500 bg-teal-50/60'
                    : 'border-slate-300 bg-slate-50 hover:border-teal-400'
                }`}
              >
                <p className="text-sm font-medium text-slate-800">
                  Drag and drop a prescription photo here, or select from camera / files
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supports JPEG, PNG, WebP, or PDF up to 8 MB. Processed in memory only.
                </p>
                <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-teal-600 bg-white px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50">
                  Choose photo / Take picture
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    capture="environment"
                    disabled={extracting}
                    onChange={(e) => handleFileChosen(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>

              {selectedFile && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-3">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Prescription preview"
                        className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600">
                        PDF
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-medium text-slate-900">{selectedFile.name}</div>
                      <div className="text-xs text-slate-500">
                        {(selectedFile.size / 1024).toFixed(1)} KB · {selectedFile.type}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => setSelectedFile(null)}
                    className="text-xs font-medium text-slate-500 hover:text-red-600"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              AI structures the plan into a draft. You review and approve before the patient sees it.
            </p>
            <button
              type="submit"
              disabled={extracting || loadingPatients}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {extracting && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {extracting
                ? mode === 'image'
                  ? 'Reading image with Gemini...'
                  : 'Extracting with Gemini...'
                : mode === 'image'
                  ? 'Extract from Image'
                  : 'Extract with Gemini'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
