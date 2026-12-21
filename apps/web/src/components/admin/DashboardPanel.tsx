import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  Clock,
  Eye,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import { formatPhp, formatTimeLabel } from '../../config/clinic';
import type {
  AdminAppointment,
  AppointmentCounts,
  AppointmentStatus,
} from '../../types';
import { ProofModal } from './ProofModal';

const STATUS_BADGE: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-slate-200 text-slate-700',
  rejected: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-zinc-200 text-zinc-700',
};

export function DashboardPanel({
  appointments,
  counts,
  clinicCount,
  serviceCount,
  todayDate,
  onUpdateStatus,
  onOpenBookings,
  onOpenTab,
}: {
  appointments: AdminAppointment[];
  counts: AppointmentCounts;
  clinicCount: number;
  serviceCount: number;
  todayDate: string;
  onUpdateStatus: (id: string, status: AppointmentStatus) => Promise<void>;
  onOpenBookings: (opts?: { status?: string; date?: string }) => void;
  onOpenTab: (tab: 'clinics' | 'services') => void;
}) {
  const [viewingProof, setViewingProof] = useState<AdminAppointment | null>(null);
  const [busyId, setBusyId] = useState<string>('');

  const pendingItems = appointments.filter((a) => a.status === 'pending');
  const todayItems = appointments.filter(
    (a) =>
      a.appointmentDate === todayDate &&
      (a.status === 'pending' || a.status === 'confirmed'),
  );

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
      {/* KPI Cards (tap to jump to filtered Bookings) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Today',
            value: counts.today,
            accent: 'text-[#6b3fa0]',
            onClick: () => onOpenBookings({ status: 'all', date: todayDate }),
          },
          {
            label: 'Pending Review',
            value: counts.pending,
            accent: 'text-amber-600',
            onClick: () => onOpenBookings({ status: 'pending', date: '' }),
          },
          {
            label: 'Confirmed',
            value: counts.confirmed,
            accent: 'text-emerald-600',
            onClick: () => onOpenBookings({ status: 'confirmed', date: '' }),
          },
          {
            label: 'Total Bookings',
            value: counts.total,
            accent: 'text-[#1c1824]',
            onClick: () => onOpenBookings({ status: 'all', date: '' }),
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="group rounded-2xl border border-[#e6def2] bg-white p-4 text-left shadow-xs transition hover:border-[#c8b2e5] hover:shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7a7188]">
                {kpi.label}
              </p>
              <ArrowRight className="h-3.5 w-3.5 text-[#c0b3d4] transition group-hover:translate-x-0.5 group-hover:text-[#6b3fa0]" />
            </div>
            <p className={`mt-1.5 text-2xl font-bold ${kpi.accent}`}>{kpi.value}</p>
          </button>
        ))}
      </div>

      {/* Overview Cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Needs Review Queue */}
        <section className="rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1a1621]">Needs Review</h2>
                <p className="text-[11px] text-[#766d84]">
                  {pendingItems.length === 0
                    ? 'All caught up'
                    : `${pendingItems.length} waiting for payment approval`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenBookings({ status: 'pending', date: '' })}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#6b3fa0] hover:bg-[#f1ebf8]"
            >
              View all <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {pendingItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#e2d9ef] bg-[#faf8fc] px-4 py-7 text-center text-xs text-[#766d84]">
              No pending bookings right now.
            </div>
          ) : (
            <div className="divide-y divide-[#f0eaf7]">
              {pendingItems.slice(0, 5).map((appt) => (
                <div key={appt.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1a1621]">
                        {appt.patientName}
                      </p>
                      <p className="mt-0.5 text-xs text-[#603890]">
                        {appt.serviceName}
                        {appt.durationMinutes ? ` (${appt.durationMinutes} min)` : ''} ·{' '}
                        {formatPhp(appt.depositPhp)}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#756c82]">
                        <MapPin className="h-3 w-3 text-[#7c4fb8]" />
                        {appt.clinicName} · {appt.appointmentDate} at {formatTimeLabel(appt.startTime)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setViewingProof(appt)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#d6c9ea] px-3 text-[11px] font-semibold text-[#482770] hover:bg-[#f1ebf8]"
                    >
                      <Eye className="h-3 w-3" /> Proof
                    </button>
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => act(appt.id, 'confirmed')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === appt.id}
                      onClick={() => act(appt.id, 'rejected')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-rose-600 px-3 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      <X className="h-3 w-3" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Today's Schedule */}
        <section className="rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f1ebf8] text-[#6b3fa0]">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1a1621]">Today&apos;s Schedule</h2>
                <p className="text-[11px] text-[#766d84]">{todayDate}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenBookings({ status: 'all', date: todayDate })}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#6b3fa0] hover:bg-[#f1ebf8]"
            >
              Open day <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {todayItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#e2d9ef] bg-[#faf8fc] px-4 py-7 text-center text-xs text-[#766d84]">
              No active bookings scheduled for today.
            </div>
          ) : (
            <div className="divide-y divide-[#f0eaf7]">
              {todayItems.map((appt) => (
                <div
                  key={appt.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#6b3fa0]">
                        {formatTimeLabel(appt.startTime)}
                      </span>
                      <span className="truncate text-sm font-semibold text-[#1a1621]">
                        {appt.patientName}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#595066]">
                      {appt.serviceName}
                      {appt.durationMinutes ? ` (${appt.durationMinutes} min)` : ''} · {appt.clinicName}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_BADGE[appt.status]}`}
                  >
                    {appt.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Compact Clinic Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onOpenTab('clinics')}
          className="flex items-center justify-between rounded-2xl border border-[#e6def2] bg-white px-4 py-3 text-left shadow-xs transition hover:border-[#c8b2e5]"
        >
          <span className="flex items-center gap-2.5 text-xs font-semibold text-[#1a1621]">
            <Building2 className="h-4 w-4 text-[#6b3fa0]" />
            Active Clinics
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6b3fa0]">
            {clinicCount}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenTab('services')}
          className="flex items-center justify-between rounded-2xl border border-[#e6def2] bg-white px-4 py-3 text-left shadow-xs transition hover:border-[#c8b2e5]"
        >
          <span className="flex items-center gap-2.5 text-xs font-semibold text-[#1a1621]">
            <Sparkles className="h-4 w-4 text-[#6b3fa0]" />
            Active Services
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6b3fa0]">
            {serviceCount}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </div>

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
