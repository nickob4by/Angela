import { useState, type FormEvent } from 'react';
import { CalendarCheck2, Loader2, MapPin, Search } from 'lucide-react';
import { formatPhp, formatTimeLabel } from '../config/clinic';
import { api } from '../lib/api';
import type { AppointmentStatus } from '../types';

const STATUS_META: Record<AppointmentStatus, { label: string; style: string }> = {
  pending: { label: 'Pending Verification', style: 'bg-amber-100 text-amber-800' },
  confirmed: { label: 'Confirmed', style: 'bg-emerald-100 text-emerald-800' },
  completed: { label: 'Completed', style: 'bg-slate-200 text-slate-700' },
  rejected: { label: 'Declined / Re-open', style: 'bg-rose-100 text-rose-800' },
  cancelled: { label: 'Cancelled', style: 'bg-zinc-200 text-zinc-700' },
};

export function StatusLookup() {
  const [refInput, setRefInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    referenceCode: string;
    status: AppointmentStatus;
    appointmentDate: string;
    startTime: string;
    clinicName: string;
    clinicAddress: string;
    serviceName: string;
    services?: Array<{ serviceId: string; serviceName: string; durationMinutes: number }>;
    durationMinutes?: number;
    depositPhp: number;
  } | null>(null);

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    const cleaned = refInput.trim().toUpperCase();
    if (!cleaned) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.lookupAppointment(cleaned);
      setResult(res.appointment);
    } catch (err: unknown) {
      setError((err as Error).message || 'Booking not found.');
    } finally {
      setLoading(false);
    }
  }

  const meta = result ? STATUS_META[result.status] : null;

  return (
    <div className="mt-6 rounded-3xl border border-[#e6def2] bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#6b3fa0]">
            Already Booked?
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#1c1824]">
            Check your appointment status with your reference code
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex w-full gap-2 sm:w-auto">
          <input
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder="e.g. ED-A1B2C3"
            className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[#ddd3eb] bg-[#faf7fc] px-4 font-mono text-xs uppercase text-[#1c1824] placeholder:font-sans placeholder:normal-case focus:border-[#6b3fa0] focus:outline-none sm:w-44"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#1c1824] px-4 text-xs font-semibold text-white transition hover:bg-[#31293d] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            <span>Check</span>
          </button>
        </form>
      </div>

      {error && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700">{error}</p>
      )}

      {result && meta && (
        <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-[#e6def2] bg-[#faf7fc] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#4e2a79]">
                {result.referenceCode}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.style}`}>
                {meta.label}
              </span>
            </div>
            <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#3f354e]">
              <CalendarCheck2 className="h-3.5 w-3.5 shrink-0 text-[#7c4fb8]" />
              <span>
                {result.appointmentDate} · {formatTimeLabel(result.startTime)}
                {result.durationMinutes ? ` (${result.durationMinutes} min)` : ''}
              </span>
            </p>
            {result.services && result.services.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {result.services.map((s) => (
                  <span
                    key={s.serviceId}
                    className="rounded-full bg-[#efe7f9] px-2 py-0.5 text-[11px] font-medium text-[#4e2a79]"
                  >
                    {s.serviceName}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#3f354e]">{result.serviceName}</p>
            )}
            <p className="flex items-center gap-1.5 text-xs text-[#655d73]">
              <MapPin className="h-3.5 w-3.5 text-[#7c4fb8]" />
              {result.clinicName} · Deposit {formatPhp(result.depositPhp)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
