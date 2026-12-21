import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  X,
} from 'lucide-react';
import { formatTimeLabel, getClinicTodayStr } from '../../config/clinic';
import { api } from '../../lib/api';
import { downloadBookingReceipt } from '../../lib/receipt';
import type { BookingConfirmation, Clinic, Service, TimeSlot } from '../../types';
import { ServicePicker } from '../ServicePicker';

export function ManualBookingModal({
  open,
  clinics,
  defaultClinicId,
  onClose,
  onCreated,
}: {
  open: boolean;
  clinics: Clinic[];
  defaultClinicId?: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const activeClinics = useMemo(() => clinics.filter((c) => c.isActive), [clinics]);

  const [clinicId, setClinicId] = useState('');
  const [services, setServices] = useState<Service[]>([]);
  const [loadingServices, setLoadingServices] = useState(false);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [appointmentDate, setAppointmentDate] = useState(() => getClinicTodayStr());
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [startTime, setStartTime] = useState('');

  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [status, setStatus] = useState<'confirmed' | 'pending'>('confirmed');
  const [depositInput, setDepositInput] = useState('0');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdBooking, setCreatedBooking] = useState<BookingConfirmation | null>(null);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);
  const [receiptDownloaded, setReceiptDownloaded] = useState(false);

  const submittingRef = useRef(submitting);
  const onCloseRef = useRef(onClose);
  submittingRef.current = submitting;
  onCloseRef.current = onClose;

  // Reset form state cleanly every time the modal opens
  useEffect(() => {
    if (!open) return;
    const preferredClinic =
      defaultClinicId && activeClinics.some((c) => c.id === defaultClinicId)
        ? defaultClinicId
        : (activeClinics[0]?.id ?? '');
    setClinicId(preferredClinic);
    setServices([]);
    setSelectedServiceIds([]);
    setAppointmentDate(getClinicTodayStr());
    setSlots([]);
    setStartTime('');
    setPatientName('');
    setPatientPhone('');
    setPatientEmail('');
    setStatus('confirmed');
    setDepositInput('0');
    setPaymentReference('');
    setNotes('');
    setError('');
    setCreatedBooking(null);
    setReceiptDownloaded(false);
  }, [open, defaultClinicId, activeClinics]);

  // Body scroll lock and Escape handling
  useEffect(() => {
    if (!open) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [open]);

  // Load clinic-offered services (including add-ons for manual bookings)
  useEffect(() => {
    if (!open || !clinicId) return;
    let cancelled = false;
    setLoadingServices(true);
    setError('');
    api
      .getServices(clinicId)
      .then((res) => {
        if (cancelled) return;
        setServices(res.services);
        setSelectedServiceIds((prev) => {
          const valid = prev.filter((id) => res.services.some((s) => s.id === id));
          return valid.length > 0 ? valid : res.services[0] ? [res.services[0].id] : [];
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError((err as Error).message || 'Could not load services for this clinic.');
      })
      .finally(() => {
        if (!cancelled) setLoadingServices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, clinicId]);

  // Load open time slots strictly across all clinics
  useEffect(() => {
    if (!open || !clinicId || !appointmentDate || selectedServiceIds.length === 0) {
      setSlots([]);
      setStartTime('');
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    api
      .getAvailability(clinicId, appointmentDate, selectedServiceIds)
      .then((res) => {
        if (cancelled) return;
        setSlots(res.slots);
        setStartTime((prev) =>
          res.slots.some((s) => s.time === prev && s.status === 'open') ? prev : '',
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([]);
          setStartTime('');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, clinicId, appointmentDate, selectedServiceIds]);

  const openSlots = useMemo(() => slots.filter((s) => s.status === 'open'), [slots]);

  function handleToggleService(serviceId: string) {
    setSelectedServiceIds((prev) => {
      if (prev.includes(serviceId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== serviceId);
      }
      if (prev.length >= 5) return prev;
      return [...prev, serviceId];
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clinicId) {
      setError('Please select a clinic.');
      return;
    }
    if (selectedServiceIds.length === 0) {
      setError('Please select at least one service.');
      return;
    }
    if (!appointmentDate || !startTime) {
      setError('Please pick an open time slot.');
      return;
    }
    if (patientName.trim().length < 2) {
      setError('Please enter the patient name.');
      return;
    }
    const depositNum = Number(depositInput);
    const depositPhp = Number.isFinite(depositNum) && depositNum >= 0 ? Math.round(depositNum) : 0;

    setSubmitting(true);
    setError('');
    try {
      const res = await api.createAdminAppointment({
        clinicId,
        serviceIds: selectedServiceIds,
        appointmentDate,
        startTime,
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim(),
        patientEmail: patientEmail.trim(),
        status,
        depositPhp,
        paymentReference: paymentReference.trim(),
        notes: notes.trim(),
      });
      setCreatedBooking(res.appointment);
      await onCreated();
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not create appointment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadReceipt() {
    if (!createdBooking) return;
    setDownloadingReceipt(true);
    try {
      await downloadBookingReceipt(createdBooking);
      setReceiptDownloaded(true);
      window.setTimeout(() => setReceiptDownloaded(false), 2500);
    } catch {
      // ignore download error gracefully
    } finally {
      setDownloadingReceipt(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !submitting && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-booking-title"
            data-lenis-prevent
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 36, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-lg sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ece5f5] px-5 pt-5 pb-3.5 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6b3fa0]">
                  Assistant Entry
                </p>
                <h3
                  id="manual-booking-title"
                  className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824] sm:text-3xl"
                >
                  {createdBooking ? 'Booking Saved' : 'Manual Booking'}
                </h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9] disabled:opacity-50"
                aria-label="Close manual booking modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createdBooking ? (
              <>
                <div
                  data-lenis-prevent
                  className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-6 text-center sm:px-6"
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#603890]">
                      {createdBooking.status === 'confirmed'
                        ? 'Confirmed & Slot Locked'
                        : 'Saved as Pending'}
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[#1a1621]">
                      {createdBooking.patientName}
                    </p>
                    <p className="mt-1 font-mono text-base font-bold tracking-wider text-[#482770]">
                      {createdBooking.referenceCode}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#faf7fc] p-4 text-left text-xs text-[#4f475b] ring-1 ring-[#e8e0f3]">
                    <p className="font-semibold text-[#1c1824]">{createdBooking.clinicName}</p>
                    <p className="mt-1">
                      {createdBooking.appointmentDate} · {formatTimeLabel(createdBooking.startTime)}
                      {createdBooking.durationMinutes
                        ? ` (${createdBooking.durationMinutes} min est.)`
                        : ''}
                    </p>
                    <p className="mt-1 text-[#675f73]">{createdBooking.serviceName}</p>
                  </div>
                </div>

                <div className="pb-safe flex shrink-0 flex-col gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:flex-row sm:px-6 sm:pb-5">
                  <button
                    type="button"
                    disabled={downloadingReceipt}
                    onClick={handleDownloadReceipt}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border border-[#d6c9ea] px-5 text-xs font-semibold text-[#482770] transition hover:bg-[#f1ebf8] disabled:opacity-60"
                  >
                    {downloadingReceipt ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Preparing...
                      </>
                    ) : receiptDownloaded ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        Receipt Saved
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        Download Receipt
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c]"
                  >
                    Done
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div
                  data-lenis-prevent
                  className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
                >
                  {activeClinics.length === 0 ? (
                    <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
                      No active clinics available. Add or activate a clinic first.
                    </p>
                  ) : (
                    <>
                      {/* Clinic */}
                      <div>
                        <label className="block text-xs font-semibold text-[#4f475b]">
                          Clinic *
                        </label>
                        <select
                          required
                          value={clinicId}
                          onChange={(e) => setClinicId(e.target.value)}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                        >
                          {activeClinics.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Services */}
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#4f475b]">
                          Service(s) *
                        </label>
                        {loadingServices ? (
                          <div className="flex items-center gap-2 rounded-xl border border-[#e6def2] bg-[#faf7fc] px-3 py-3 text-xs text-[#675f73]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6b3fa0]" />
                            Loading clinic services...
                          </div>
                        ) : services.length === 0 ? (
                          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                            No active services are enabled for this clinic yet.
                          </p>
                        ) : (
                          <ServicePicker
                            id="manual-service-picker"
                            services={services}
                            selectedServiceIds={selectedServiceIds}
                            onToggleService={handleToggleService}
                            maxSelected={5}
                          />
                        )}
                      </div>

                      {/* Date */}
                      <div>
                        <label className="block text-xs font-semibold text-[#4f475b]">
                          Date *
                        </label>
                        <input
                          required
                          type="date"
                          value={appointmentDate}
                          onChange={(e) => setAppointmentDate(e.target.value)}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                        />
                      </div>

                      {/* Time Slots */}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-xs font-semibold text-[#4f475b]">
                            Open Time Slot *
                          </label>
                          <span className="text-[11px] text-[#756c82]">
                            Checks conflicts across all clinics
                          </span>
                        </div>
                        {loadingSlots ? (
                          <div className="flex items-center gap-2 rounded-xl border border-[#e6def2] bg-[#faf7fc] px-3 py-3 text-xs text-[#675f73]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6b3fa0]" />
                            Checking open slots...
                          </div>
                        ) : openSlots.length === 0 ? (
                          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>
                              No open slots on this date for the selected service duration. Pick another date or clinic.
                            </span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                            {openSlots.map((slot) => {
                              const active = startTime === slot.time;
                              return (
                                <button
                                  key={slot.time}
                                  type="button"
                                  onClick={() => setStartTime(slot.time)}
                                  className={`min-h-[38px] rounded-xl border px-2 text-xs font-semibold transition ${
                                    active
                                      ? 'border-[#6b3fa0] bg-[#6b3fa0] text-white shadow-xs'
                                      : 'border-[#e0d4f2] bg-[#faf7fc] text-[#3c3349] hover:border-[#6b3fa0]'
                                  }`}
                                >
                                  {slot.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Patient Details */}
                      <div>
                        <label className="block text-xs font-semibold text-[#4f475b]">
                          Patient Name *
                        </label>
                        <input
                          required
                          type="text"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          placeholder="Full name"
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-[#4f475b]">
                            Phone (optional)
                          </label>
                          <input
                            type="tel"
                            value={patientPhone}
                            onChange={(e) => setPatientPhone(e.target.value)}
                            placeholder="0917..."
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#4f475b]">
                            Messenger (optional)
                          </label>
                          <input
                            type="text"
                            value={patientEmail}
                            onChange={(e) => setPatientEmail(e.target.value)}
                            placeholder="Name or m.me link"
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Status + Deposit */}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-[#4f475b]">
                            Initial Status
                          </label>
                          <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-[#f1ebf8] p-1">
                            {(['confirmed', 'pending'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setStatus(st)}
                                className={`min-h-[36px] rounded-lg text-xs font-semibold capitalize transition ${
                                  status === st
                                    ? 'bg-[#6b3fa0] text-white shadow-xs'
                                    : 'text-[#4f475b] hover:text-[#6b3fa0]'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#4f475b]">
                            Deposit Paid (PHP)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500000}
                            value={depositInput}
                            onChange={(e) => setDepositInput(e.target.value)}
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#4f475b]">
                          Payment Ref / Source (optional)
                        </label>
                        <input
                          type="text"
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder="e.g. Walk-in, Cash, GCash ref"
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#4f475b]">
                          Notes (optional)
                        </label>
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Concerns, requested dentist notes, etc."
                          className="mt-1 w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] p-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  {error && (
                    <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onClose}
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      activeClinics.length === 0 ||
                      selectedServiceIds.length === 0 ||
                      !startTime
                    }
                    className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <span>Save Booking</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
