import { useState } from 'react';
import { Check, Copy, Eye, MapPin, Phone, X } from 'lucide-react';
import { CLINIC_BRAND, formatPhp, formatTimeLabel } from '../../config/clinic';
import type {
  AdminAppointment,
  AppointmentCounts,
  AppointmentStatus,
  Clinic,
} from '../../types';
import { ProofModal } from './ProofModal';

const STATUS_BADGE: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-slate-200 text-slate-700',
  rejected: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-zinc-200 text-zinc-700',
};

export function AppointmentsPanel({
  appointments,
  counts,
  clinics,
  statusFilter,
  clinicFilter,
  dateFilter,
  monthFilter,
  onStatusFilter,
  onClinicFilter,
  onDateFilter,
  onMonthFilter,
  onUpdateStatus,
}: {
  appointments: AdminAppointment[];
  counts: AppointmentCounts;
  clinics: Clinic[];
  statusFilter: string;
  clinicFilter: string;
  dateFilter: string;
  monthFilter: string;
  onStatusFilter: (val: string) => void;
  onClinicFilter: (val: string) => void;
  onDateFilter: (val: string) => void;
  onMonthFilter: (val: string) => void;
  onUpdateStatus: (id: string, status: AppointmentStatus) => Promise<void>;
}) {
  const [viewingProof, setViewingProof] = useState<AdminAppointment | null>(null);
  const [busyId, setBusyId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  async function copySms(appt: AdminAppointment) {
    const statusLine =
      appt.status === 'confirmed'
        ? 'is CONFIRMED'
        : appt.status === 'pending'
          ? 'is pending review'
          : `is ${appt.status}`;
    const message = `Hi ${appt.patientName}, your dental appointment (${appt.referenceCode}) with ${CLINIC_BRAND.fullTitle} for ${appt.serviceName} on ${appt.appointmentDate} at ${formatTimeLabel(appt.startTime)} (${appt.clinicName}) ${statusLine}. See you!`;
    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(appt.id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function act(id: string, status: AppointmentStatus) {
    setBusyId(id);
    try {
      await onUpdateStatus(id, status);
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip (tap to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Today', value: counts.today, accent: 'text-[#6b3fa0]', filter: null as string | null },
          { label: 'Pending Review', value: counts.pending, accent: 'text-amber-600', filter: 'pending' },
          { label: 'Confirmed', value: counts.confirmed, accent: 'text-emerald-600', filter: 'confirmed' },
          { label: 'Total Bookings', value: counts.total, accent: 'text-[#1c1824]', filter: 'all' },
        ].map((kpi) => {
          const isActive = kpi.filter !== null && statusFilter === kpi.filter;
          const Tag = kpi.filter ? 'button' : 'div';
          return (
            <Tag
              key={kpi.label}
              {...(kpi.filter
                ? { type: 'button' as const, onClick: () => onStatusFilter(kpi.filter!) }
                : {})}
              className={`rounded-2xl border bg-white p-4 text-left shadow-xs transition ${
                isActive
                  ? 'border-[#6b3fa0] ring-1 ring-[#6b3fa0]/25'
                  : 'border-[#e6def2] hover:border-[#c8b2e5]'
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7a7188]">
                {kpi.label}
              </p>
              <p className={`mt-1 text-2xl font-bold ${kpi.accent}`}>{kpi.value}</p>
            </Tag>
          );
        })}
      </div>

      {/* Organized Single-Row Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-full bg-[#ece3f6]/80 p-1">
          {[
            { key: 'all', label: 'All', count: counts.total },
            { key: 'pending', label: 'Pending', count: counts.pending },
            { key: 'confirmed', label: 'Confirmed', count: counts.confirmed },
            { key: 'completed', label: 'Completed', count: counts.completed },
            { key: 'rejected', label: 'Rejected', count: counts.rejected },
          ].map((st) => {
            const active = statusFilter === st.key;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => onStatusFilter(st.key)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#6b3fa0] text-white shadow-xs'
                    : 'text-[#4f475b] hover:text-[#6b3fa0]'
                }`}
              >
                <span>{st.label}</span>
                {st.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#6b3fa0]'
                    }`}
                  >
                    {st.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative shrink-0 sm:w-52">
          <MapPin className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7c4fb8]" />
          <select
            value={clinicFilter}
            onChange={(e) => onClinicFilter(e.target.value)}
            aria-label="Filter by clinic"
            className="min-h-[42px] w-full rounded-full border border-[#dfd5ee] bg-white pr-4 pl-8 text-xs font-semibold text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
          >
            <option value="all">All Clinics</option>
            {clinics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Date / Month Filter Bar */}
      <div className="grid grid-cols-1 gap-2.5 overflow-hidden rounded-2xl border border-[#e6def2] bg-white p-3 shadow-xs sm:grid-cols-[1fr_1fr_auto] sm:items-center">
        <div className="flex min-w-0 items-center gap-2">
          <label htmlFor="admin-date-filter" className="w-12 shrink-0 text-[11px] font-semibold text-[#5b5267]">
            Date
          </label>
          <input
            id="admin-date-filter"
            type="date"
            value={dateFilter}
            onChange={(e) => onDateFilter(e.target.value)}
            className="min-h-[40px] w-full min-w-0 flex-1 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs font-medium text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
          />
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <label htmlFor="admin-month-filter" className="w-12 shrink-0 text-[11px] font-semibold text-[#5b5267]">
            Month
          </label>
          <input
            id="admin-month-filter"
            type="month"
            value={monthFilter}
            onChange={(e) => onMonthFilter(e.target.value)}
            className="min-h-[40px] w-full min-w-0 flex-1 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs font-medium text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
          />
        </div>

        {(dateFilter || monthFilter) && (
          <button
            type="button"
            onClick={() => {
              onDateFilter('');
              onMonthFilter('');
            }}
            className="inline-flex min-h-[38px] w-full shrink-0 items-center justify-center gap-1 rounded-full bg-[#f1ebf8] px-3.5 text-[11px] font-bold text-[#6b3fa0] hover:bg-[#e7dcf5] sm:w-auto"
          >
            <X className="h-3.5 w-3.5" />
            Clear Date
          </button>
        )}
      </div>

      {/* Responsive List (cards on mobile & desktop for clean thumb-friendly actions) */}
      {appointments.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#ddd3eb] bg-white p-10 text-center text-sm text-[#766d84]">
          No appointments match this filter yet.
        </div>
      ) : (
        <div className="grid gap-3">
          {appointments.map((appt) => (
            <div
              key={appt.id}
              className="rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#1a1621]">{appt.patientName}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_BADGE[appt.status]}`}
                    >
                      {appt.status}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-[#756c82]">{appt.referenceCode}</p>
                </div>

                <div className="text-right">
                  <p className="text-sm font-semibold text-[#1a1621]">
                    {appt.appointmentDate} · {formatTimeLabel(appt.startTime)}
                  </p>
                  <p className="text-xs text-[#603890]">{appt.serviceName}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[#595066]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#7c4fb8]" />
                  {appt.clinicName}
                </span>
                <a
                  href={`tel:${appt.patientPhone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#6b3fa0] hover:underline"
                >
                  <Phone className="h-3.5 w-3.5 text-[#7c4fb8]" />
                  {appt.patientPhone}
                </a>
                <span>Deposit: {formatPhp(appt.depositPhp)}</span>
                {appt.paymentReference && <span>Ref: {appt.paymentReference}</span>}
              </div>

              {appt.notes && (
                <p className="mt-2.5 rounded-xl bg-[#faf8fc] px-3 py-2 text-xs text-[#50465e]">
                  Note: {appt.notes}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#f0eaf7] pt-3">
                <button
                  type="button"
                  onClick={() => setViewingProof(appt)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#d6c9ea] px-4 text-xs font-semibold text-[#482770] hover:bg-[#f1ebf8]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Proof
                </button>

                <button
                  type="button"
                  onClick={() => copySms(appt)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#d6c9ea] px-3.5 text-xs font-semibold text-[#482770] hover:bg-[#f1ebf8]"
                >
                  {copiedId === appt.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Copied SMS
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy SMS
                    </>
                  )}
                </button>

                {appt.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => act(appt.id, 'confirmed')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => act(appt.id, 'rejected')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject & Free Slot
                    </button>
                  </>
                )}

                {appt.status === 'confirmed' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => act(appt.id, 'completed')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#1a1621] px-4 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => act(appt.id, 'cancelled')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-rose-200 px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ProofModal
        proofKey={viewingProof?.paymentProofKey ?? null}
        patientName={viewingProof?.patientName ?? ''}
        referenceCode={viewingProof?.referenceCode ?? ''}
        paymentReference={viewingProof?.paymentReference ?? ''}
        onClose={() => setViewingProof(null)}
      />
    </div>
  );
}
