import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const DEMO_ACCOUNTS = [
  { label: 'Dr. Ayesha Khan', role: 'Doctor', email: 'doctor@careloop.test' },
  { label: 'Bilal Hussain', role: 'Patient (No plan yet)', email: 'bilal@careloop.test' },
  { label: 'Sara Ahmed', role: 'Patient (Yellow)', email: 'sara@careloop.test' },
  { label: 'Ali Raza', role: 'Patient (Green)', email: 'ali@careloop.test' },
];

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  async function submitLogin(loginEmail, loginPassword) {
    setError('');
    setLoading(true);
    try {
      const user = await login(loginEmail, loginPassword);
      navigate(user.role === 'doctor' ? '/doctor' : '/patient', { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitLogin(email, password);
  }

  function handleQuickFill(demoEmail) {
    setEmail(demoEmail);
    setPassword('demo1234');
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-base font-bold text-white">
            CL
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">CareLoop</h1>
          <p className="mt-1 text-sm text-slate-600">
            Post-discharge care plans &amp; daily safety check-ins
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@careloop.test"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          New doctor?{' '}
          <Link to="/register-doctor" className="font-medium text-teal-700 hover:underline">
            Create a doctor account
          </Link>
        </p>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-2.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            Quick-fill demo accounts (password: demo1234)
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => handleQuickFill(acct.email)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-teal-500 hover:bg-teal-50/40"
              >
                <div className="text-xs font-semibold text-slate-800">{acct.label}</div>
                <div className="text-[11px] text-slate-500">{acct.role}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
