import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock } from 'lucide-react';
import { CLINIC_BRAND } from '../../config/clinic';
import { api } from '../../lib/api';

export function AdminLogin({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.adminLogin(password);
      onLoggedIn();
    } catch (err: unknown) {
      setError((err as Error).message || 'Invalid PIN or password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf7fc] px-5 text-[#1c1824]">
      <div className="w-full max-w-sm rounded-3xl border border-[#e6def2] bg-white p-7 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f1ebf8] text-[#6b3fa0]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-center font-display text-3xl font-semibold text-[#1c1824]">
          Dentist Portal
        </h1>
        <p className="mt-1 text-center text-xs text-[#655d73]">{CLINIC_BRAND.fullTitle}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold text-[#4f475b]">
              Admin PIN / Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter PIN or password"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3.5 text-sm text-[#1c1824] placeholder:text-[#9a90a8] focus:border-[#6b3fa0] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#6b3fa0] text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
          </button>
        </form>

        <Link
          to="/"
          className="mt-5 flex items-center justify-center gap-1.5 text-xs font-medium text-[#655d73] hover:text-[#6b3fa0]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to public site
        </Link>
      </div>
    </div>
  );
}
