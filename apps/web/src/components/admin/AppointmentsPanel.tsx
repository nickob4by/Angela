import { useState } from 'react';
import { Calendar, Check, Clock, Copy, Eye, MapPin, Phone, Plus, Trash2, X } from 'lucide-react';
import { CLINIC_BRAND, formatPhp, formatPriceRange, formatTimeLabel, getClinicTodayStr } from '../../config/clinic';
import type {
  AdminAppointment,
  AppointmentCounts,
  AppointmentStatus,
  Clinic,
} from '../../types';
import { ConfirmModal } from './ConfirmModal';
import { ManualBookingModal } from './ManualBookingModal';
import { ProofModal } from './ProofModal';

const STATUS_BADGE: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-slate-200 text-slate-700',
  rejected: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-zinc-200 text-zinc-700',
};

const DELETABLE_STATUSES = new Set<AppointmentStatus>(['completed', 'rejected', 'cancelled']);

function formatCompactDateFilter(dateFilter: string, monthFilter: string): string | null {
  if (dateFilter) {
    const [y, m, d] = dateFilter.split('-').map(Number);
    if (!y || !m || !d) return dateFilter;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (monthFilter) {
    const [y, m] = monthFilter.split('-').map(Number);
    if (!y || !m) return monthFilter;
    const dt = new Date(y, m - 1, 1);
    return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
  return null;
}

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
  onDeleteAppointment,
  onAppointmentCreated,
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
  onDeleteAppointment: (id: string) => Promise<void>;
  onAppointmentCreated: () => Promise<void>;
}) {
  const [viewingProof, setViewingProof] = useState<AdminAppointment | null>(null);
  const [busyId, setBusyId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateMode, setDateMode] = useState<'day' | 'month'>(() => (monthFilter ? 'month' : 'day'));
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AdminAppointment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const activeDateLabel = formatCompactDateFilter(dateFilter, monthFilter);
  const todayIso = getClinicTodayStr();

  function toggleDatePicker() {
    if (!showDatePicker) {
      setDateMode(monthFilter ? 'month' : 'day');
    }
    setShowDatePicker((prev) => !prev);
  }

  function clearDateFilter() {
    onDateFilter('');
    onMonthFilter('');
  }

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

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDeleteAppointment(pendingDelete.id);
      setPendingDelete(null);
    } catch (err: unknown) {
      setDeleteError((err as Error).message || 'Could not delete appointment.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header + Manual Booking trigger */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1a1621] sm:text-3xl">
            Bookings
          </h2>
          <p className="text-xs text-[#675f73]">
            Review online bookings, add walk-ins manually, or clear old logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setManualModalOpen(true)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#6b3fa0] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#5c348c] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Manual Booking</span>
        </button>
      </div>

      {/* Compact Toolbar: Status pills + Clinic + Date pill */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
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

        <div className="flex items-center gap-2 lg:shrink-0">
          <div className="relative min-w-0 flex-1 lg:w-48 lg:flex-none">
            <MapPin className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7c4fb8]" />
            <select
              value={clinicFilter}
              onChange={(e) => onClinicFilter(e.target.value)}
              aria-label="Filter by clinic"
              className="min-h-[40px] w-full truncate rounded-full border border-[#dfd5ee] bg-white pr-3 pl-8 text-xs font-semibold text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
            >
              <option value="all">All Clinics</option>
              {clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div
            className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full border text-xs font-semibold transition ${
              activeDateLabel || showDatePicker
                ? 'border-[#6b3fa0] bg-[#f1ebf8] text-[#6b3fa0]'
                : 'border-[#dfd5ee] bg-white text-[#4f475b] hover:border-[#c8b2e5]'
            }`}
          >
            <button
              type="button"
              onClick={toggleDatePicker}
              aria-expanded={showDatePicker}
              className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full ${
                activeDateLabel ? 'pr-1.5 pl-3' : 'px-3.5'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>{activeDateLabel ?? 'Date'}</span>
            </button>
            {activeDateLabel && (
              <button
                type="button"
                onClick={clearDateFilter}
                aria-label="Clear date filter"
                className="mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-[#6b3fa0] hover:bg-[#e5d8f4]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible compact Day / Month picker */}
      {showDatePicker && (
        <div className="flex flex-col gap-2 overflow-hidden rounded-2xl border border-[#e6def2] bg-white p-2.5 shadow-xs sm:flex-row sm:items-center">
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="inline-flex rounded-full bg-[#f1ebf8] p-0.5">
              {(['day', 'month'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDateMode(mode)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold capitalize transition ${
                    dateMode === mode
                      ? 'bg-[#6b3fa0] text-white shadow-xs'
                      : 'text-[#5b5267] hover:text-[#6b3fa0]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setDateMode('day');
                onDateFilter(todayIso);
                setShowDatePicker(false);
              }}
              className="rounded-full border border-[#dfd5ee] bg-[#faf7fc] px-3 py-1.5 text-[11px] font-semibold text-[#5b5267] hover:border-[#6b3fa0] hover:text-[#6b3fa0]"
            >
              Today
            </button>
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2">
            {dateMode === 'day' ? (
              <input
                id="admin-date-filter"
                type="date"
                aria-label="Filter by date"
                value={dateFilter}
                onChange={(e) => onDateFilter(e.target.value)}
                className="min-h-[38px] w-full min-w-0 flex-1 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs font-medium text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
              />
            ) : (
              <input
                id="admin-month-filter"
                type="month"
                aria-label="Filter by month"
                value={monthFilter}
                onChange={(e) => onMonthFilter(e.target.value)}
                className="min-h-[38px] w-full min-w-0 flex-1 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs font-medium text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
              />
            )}

            <button
              type="button"
              onClick={() => setShowDatePicker(false)}
              className="shrink-0 rounded-full bg-[#1a1621] px-3.5 py-2 text-[11px] font-semibold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Responsive List (cards on mobile & desktop for clean thumb-friendly actions) */}
      {appointments.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#ddd3eb] bg-white p-10 text-center text-sm text-[#766d84]">
          No appointments match this filter yet.
        </div>
      ) : (
        <div className="grid gap-3">
          {appointments.map((appt) => {
            const canDelete = DELETABLE_STATUSES.has(appt.status);
            return (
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
                      {!appt.paymentProofKey && (
                        <span className="rounded-full bg-[#f3ecfb] px-2.5 py-0.5 text-[10px] font-semibold text-[#603890]">
                          Manual / No proof
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-[#756c82]">{appt.referenceCode}</p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-semibold text-[#1a1621]">
                      {appt.appointmentDate} · {formatTimeLabel(appt.startTime)}
                    </p>
                    <p className="text-xs text-[#603890]">
                      {appt.durationMinutes ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {appt.durationMinutes} min total
                        </span>
                      ) : (
                        appt.serviceName
                      )}
                    </p>
                  </div>
                </div>

                {appt.services && appt.services.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {appt.services.map((item) => (
                      <span
                        key={item.serviceId}
                        className="rounded-full bg-[#f3ecfb] px-2.5 py-0.5 text-[11px] font-medium text-[#482770]"
                      >
                        {item.serviceName} ({item.durationMinutes}m · {formatPriceRange(item.pricePhp, item.priceMaxPhp)})
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs font-medium text-[#603890]">{appt.serviceName}</p>
                )}

                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[#595066]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#7c4fb8]" />
                    {appt.clinicName}
                  </span>
                  {appt.patientPhone && (
                    <a
                      href={`tel:${appt.patientPhone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#6b3fa0] hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#7c4fb8]" />
                      {appt.patientPhone}
                    </a>
                  )}
                  {appt.patientEmail && (
                    <span className="inline-flex items-center gap-1">
                      <span className="font-semibold text-[#482770]">Messenger:</span>
                      {appt.patientEmail}
                    </span>
                  )}
                  <span>Est. Total: {formatPriceRange(appt.pricePhp, appt.priceMaxPhp)}</span>
                  <span>Deposit: {formatPhp(appt.depositPhp)}</span>
                  {appt.paymentReference && <span>Ref: {appt.paymentReference}</span>}
                </div>

                {appt.notes && (
                  <p className="mt-2.5 rounded-xl bg-[#faf8fc] px-3 py-2 text-xs text-[#50465e]">
                    Note: {appt.notes}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#f0eaf7] pt-3">
                  {appt.paymentProofKey && (
                    <button
                      type="button"
                      onClick={() => setViewingProof(appt)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#d6c9ea] px-4 text-xs font-semibold text-[#482770] hover:bg-[#f1ebf8]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Proof
                    </button>
                  )}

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

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setPendingDelete(appt);
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-rose-200 px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProofModal
        proofKey={viewingProof?.paymentProofKey ?? null}
        patientName={viewingProof?.patientName ?? ''}
        referenceCode={viewingProof?.referenceCode ?? ''}
        paymentReference={viewingProof?.paymentReference ?? ''}
        onClose={() => setViewingProof(null)}
      />

      <ManualBookingModal
        open={manualModalOpen}
        clinics={clinics}
        defaultClinicId={clinicFilter !== 'all' ? clinicFilter : undefined}
        onClose={() => setManualModalOpen(false)}
        onCreated={onAppointmentCreated}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Appointment Log?"
        message={
          pendingDelete
            ? `Are you sure you want to permanently delete ${pendingDelete.patientName}'s ${pendingDelete.status} booking (${pendingDelete.referenceCode} · ${pendingDelete.appointmentDate})? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Log"
        busy={deleting}
        error={deleteError}
        onConfirm={() => {
          void confirmDelete();
        }}
        onCancel={() => {
          setPendingDelete(null);
          setDeleteError('');
        }}
      />
    </div>
  );
}
