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
      setError((err as Error).message || 'Invalid password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#111015] px-5 text-[#faf8fc]">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#181621] p-7 shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#603890]/30 text-[#d5bdf5]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-center font-display text-3xl font-semibold text-white">
          Dentist Portal
        </h1>
        <p className="mt-1 text-center text-xs text-white/60">{CLINIC_BRAND.fullTitle}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-white/75">
              Admin Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-[#111015] px-3.5 text-sm text-white placeholder:text-white/30 focus:border-[#9f75d4] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#7c4fb8] text-sm font-semibold text-white transition hover:bg-[#8d61c7] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
          </button>
        </form>

        <Link
          to="/"
          className="mt-5 flex items-center justify-center gap-1.5 text-xs text-white/55 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to public site
        </Link>
      </div>
    </div>
  );
}
