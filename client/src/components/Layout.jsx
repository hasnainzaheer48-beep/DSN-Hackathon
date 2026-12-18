import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function PatientDisclaimer() {
  return (
    <footer className="mt-8 border-t border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs text-slate-600">
      AI-generated from your discharge summary. Verify with your care team. In an emergency, call
      your local emergency number.
    </footer>
  );
}

export function AppHeader({ title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const homePath = user?.role === 'doctor' ? '/doctor' : '/patient';

  return (
    <header className="border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <Link to={homePath} className="flex items-center gap-2 font-semibold text-teal-700">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white">
              CL
            </span>
            <span className="text-lg tracking-tight">CareLoop</span>
          </Link>
          {title && <span className="hidden text-sm text-slate-400 sm:inline">/ {title}</span>}
        </div>
        {user && (
          <div className="flex items-center gap-3">
            <div className="text-right text-xs sm:text-sm">
              <div className="font-medium text-slate-800">{user.name}</div>
              <div className="text-xs capitalize text-slate-500">{user.role}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
