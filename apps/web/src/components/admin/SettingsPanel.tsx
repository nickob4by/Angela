import { useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';

export function SettingsPanel() {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPin.trim().length < 4) {
      setError('New PIN / password must be at least 4 characters.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('New PIN / password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      await api.changeAdminPassword(currentPin, newPin.trim());
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setSuccess('Admin PIN updated! Use your new PIN next time you sign in.');
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not update PIN.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-lg space-y-4">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1a1621] sm:text-3xl">
          Admin Settings
        </h2>
        <p className="text-xs text-[#675f73]">
          Change your dentist portal PIN or password anytime.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-3xl border border-[#e6def2] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f2ecf9] text-[#6b3fa0]">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#1c1824]">Change Admin PIN / Password</h3>
            <p className="text-xs text-[#675f73]">Saved securely as a salted hash in your database.</p>
          </div>
        </div>

        <div>
          <label htmlFor="current-pin" className="block text-xs font-semibold text-[#4f475b]">
            Current PIN / Password
          </label>
          <input
            id="current-pin"
            type="password"
            required
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value)}
            placeholder="Enter current PIN"
            className="mt-1 min-h-[46px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3.5 text-sm focus:border-[#6b3fa0] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="new-pin" className="block text-xs font-semibold text-[#4f475b]">
            New PIN / Password (min 4 characters)
          </label>
          <input
            id="new-pin"
            type="password"
            required
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="Enter new PIN"
            className="mt-1 min-h-[46px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3.5 text-sm focus:border-[#6b3fa0] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="confirm-pin" className="block text-xs font-semibold text-[#4f475b]">
            Confirm New PIN / Password
          </label>
          <input
            id="confirm-pin"
            type="password"
            required
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value)}
            placeholder="Re-enter new PIN"
            className="mt-1 min-h-[46px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3.5 text-sm focus:border-[#6b3fa0] focus:outline-none"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </p>
        )}

        {success && (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-6 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Updating...
            </>
          ) : (
            <span>Update PIN</span>
          )}
        </button>
      </form>
    </div>
  );
}
