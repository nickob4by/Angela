import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import {
  DAY_NAMES,
  formatPhp,
  formatPriceRange,
  formatTimeLabel,
  summarizeOpenDays,
} from '../config/clinic';
import { api } from '../lib/api';
import type { BookingConfirmation, Clinic, DaySummary, Service, TimeSlot } from '../types';
import { BookingSuccess } from './BookingSuccess';
import { StatusLookup } from './StatusLookup';

function toMonthStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function toDateStr(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const STEPS = [
  { num: 1, label: 'Date & Clinic' },
  { num: 2, label: 'Service & Time' },
  { num: 3, label: 'Details & Pay' },
] as const;

export function BookingSection({
  clinics,
  services,
  selectedServiceId,
  onSelectService,
  openRequestKey,
}: {
  clinics: Clinic[];
  services: Service[];
  selectedServiceId: string;
  onSelectService: (id: string) => void;
  openRequestKey?: number;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [selectedClinicId, setSelectedClinicId] = useState<string>('');
  const [clinicServices, setClinicServices] = useState<Service[]>([]);
  const [loadingClinicServices, setLoadingClinicServices] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [monthDays, setMonthDays] = useState<DaySummary[]>([]);
  const [loadingMonth, setLoadingMonth] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [patientName, setPatientName] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>('');
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [servicePickerOpen, setServicePickerOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState('');

  const todayStr = useMemo(() => {
    const d = new Date();
    return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  useEffect(() => {
    if (openRequestKey && openRequestKey > 0) {
      setConfirmation(null);
      setStep(1);
      setError('');
      setModalOpen(true);
    }
  }, [openRequestKey]);

  const dayMap = useMemo(() => {
    const m = new Map<string, DaySummary>();
    for (const d of monthDays) m.set(d.date, d);
    return m;
  }, [monthDays]);

  const availableClinicsForDate = useMemo(() => {
    if (!selectedDate) return [];
    const summary = dayMap.get(selectedDate);
    if (!summary || !summary.clinicIds) return [];
    const openSet = new Set(summary.clinicIds);
    return clinics.filter((c) => openSet.has(c.id));
  }, [selectedDate, dayMap, clinics]);

  // Keep selectedClinicId valid for the picked date (auto-select if only 1 clinic is open)
  useEffect(() => {
    if (!selectedDate) {
      if (selectedClinicId) setSelectedClinicId('');
      return;
    }
    if (availableClinicsForDate.length === 0) {
      if (selectedClinicId) setSelectedClinicId('');
      return;
    }
    const stillValid = availableClinicsForDate.some((c) => c.id === selectedClinicId);
    if (!stillValid) {
      setSelectedClinicId(availableClinicsForDate[0].id);
      setSelectedTime('');
    }
  }, [selectedDate, availableClinicsForDate, selectedClinicId]);

  const selectedClinic = clinics.find((c) => c.id === selectedClinicId) ?? null;

  // Load clinic-specific bookable services & pricing whenever clinic changes
  useEffect(() => {
    if (!selectedClinicId) {
      setClinicServices([]);
      return;
    }
    let cancelled = false;
    setLoadingClinicServices(true);
    api
      .getServices(selectedClinicId, { bookableOnly: true })
      .then((res) => {
        if (cancelled) return;
        setClinicServices(res.services);
      })
      .catch(() => {
        if (!cancelled) setClinicServices([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingClinicServices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedClinicId]);

  // Keep selectedServiceId valid for the active clinic's offered services
  useEffect(() => {
    if (clinicServices.length === 0) return;
    if (!clinicServices.some((s) => s.id === selectedServiceId)) {
      onSelectService(clinicServices[0].id);
    }
  }, [clinicServices, selectedServiceId, onSelectService]);

  const activeServices = selectedClinicId
    ? clinicServices
    : services.filter((s) => s.isBookable !== false);

  const groupedActiveServices = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const s of activeServices) {
      const cat = s.category || 'General';
      const list = map.get(cat) ?? [];
      list.push(s);
      map.set(cat, list);
    }
    return Array.from(map.entries());
  }, [activeServices]);

  const filteredGroupedServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return groupedActiveServices;
    const result: Array<[string, Service[]]> = [];
    for (const [cat, items] of groupedActiveServices) {
      const matches = items.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          (s.priceUnit ?? '').toLowerCase().includes(q) ||
          (s.remarks ?? '').toLowerCase().includes(q),
      );
      if (matches.length > 0) result.push([cat, matches]);
    }
    return result;
  }, [groupedActiveServices, serviceSearch]);

  const selectedService =
    activeServices.find((s) => s.id === selectedServiceId) ?? activeServices[0] ?? null;

  const monthStr = toMonthStr(viewMonth);

  const loadMonth = useCallback(async () => {
    setLoadingMonth(true);
    try {
      const res = await api.getMonthAvailability(null, monthStr);
      setMonthDays(res.days);
    } catch {
      setMonthDays([]);
    } finally {
      setLoadingMonth(false);
    }
  }, [monthStr]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  // Auto-select the first upcoming open day across all clinics when month loads
  useEffect(() => {
    if (selectedDate || monthDays.length === 0) return;
    const firstOpen = monthDays.find((d) => d.date >= todayStr && d.status === 'open');
    if (firstOpen) {
      setSelectedDate(firstOpen.date);
    }
  }, [monthDays, selectedDate, todayStr]);

  const loadSlots = useCallback(async (clinicId: string, date: string, serviceId?: string) => {
    if (!clinicId || !date) return;
    setLoadingSlots(true);
    try {
      const res = await api.getAvailability(clinicId, date, serviceId);
      setSlots(res.slots);
    } catch {
      setSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (selectedClinicId && selectedDate) {
      loadSlots(selectedClinicId, selectedDate, selectedService?.id);
    } else {
      setSlots([]);
    }
  }, [selectedClinicId, selectedDate, selectedService?.id, loadSlots]);

  useEffect(() => {
    return () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview);
    };
  }, [proofPreview]);

  useEffect(() => {
    if (!modalOpen) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [modalOpen]);

  const firstDayOffset = viewMonth.getDay();
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

  function handleDateSelect(dateStr: string) {
    setSelectedDate(dateStr);
    setSelectedTime('');
    setSlots([]);
    setError('');
  }

  function handleClinicChange(clinicId: string) {
    setSelectedClinicId(clinicId);
    setSelectedTime('');
    setError('');
  }

  function handleBookFromSlot(time: string) {
    setSelectedTime(time);
    setConfirmation(null);
    setError('');
    setStep(selectedService && activeServices.length > 0 ? 3 : 2);
    setModalOpen(true);
  }

  function handleProofChange(file: File | null) {
    if (proofPreview) URL.revokeObjectURL(proofPreview);
    if (!file) {
      setProofFile(null);
      setProofPreview('');
      return;
    }
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setError('Please upload a JPG, PNG, or WebP screenshot.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    setError('');
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!selectedClinicId || !selectedService || !selectedDate || !selectedTime) {
      setError('Please complete all booking steps first.');
      return;
    }
    if (!proofFile) {
      setError('Please upload your proof-of-payment screenshot to lock your slot.');
      return;
    }

    const form = new FormData();
    form.append('clinicId', selectedClinicId);
    form.append('serviceId', selectedService.id);
    form.append('patientName', patientName.trim());
    form.append('patientEmail', patientEmail.trim());
    form.append('patientPhone', patientPhone.trim());
    form.append('appointmentDate', selectedDate);
    form.append('startTime', selectedTime);
    form.append('paymentReference', paymentReference.trim());
    form.append('notes', notes.trim());
    form.append('paymentProof', proofFile);

    setSubmitting(true);
    try {
      const res = await api.createAppointment(form);
      setConfirmation(res.appointment);
      await Promise.all([loadMonth(), loadSlots(selectedClinicId, selectedDate, selectedService?.id)]);
    } catch (err: unknown) {
      const e2 = err as Error & { status?: number };
      setError(e2.message || 'Could not submit booking.');
      if (e2.status === 409) {
        setSelectedTime('');
        await Promise.all([loadSlots(selectedClinicId, selectedDate, selectedService?.id), loadMonth()]);
        setStep(2);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function resetBooking() {
    setConfirmation(null);
    setStep(1);
    setSelectedDate('');
    setSelectedTime('');
    setPatientName('');
    setPatientEmail('');
    setPatientPhone('');
    setPaymentReference('');
    setNotes('');
    handleProofChange(null);
    setError('');
  }

  const calendarGrid = (compact = false) => (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#655d73]">
          All Open Clinic Dates
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1));
              setSelectedDate('');
              setSelectedTime('');
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[116px] text-center text-xs font-bold text-[#1c1824]">
            {MONTH_LABELS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
          </span>
          <button
            type="button"
            onClick={() => {
              setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1));
              setSelectedDate('');
              setSelectedTime('');
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-[#8a8098]">
        {DAY_NAMES.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className={`grid grid-cols-7 gap-1.5 ${loadingMonth ? 'opacity-60' : ''}`}>
        {Array.from({ length: firstDayOffset }).map((_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const dayNum = idx + 1;
          const dateStr = toDateStr(viewMonth.getFullYear(), viewMonth.getMonth(), dayNum);
          const summary = dayMap.get(dateStr);
          const isPast = dateStr < todayStr;
          const isClosed = !summary || summary.status === 'closed';
          const isFull = summary?.status === 'full';
          const disabled = isPast || isClosed;
          const active = dateStr === selectedDate;

          return (
            <button
              key={dateStr}
              type="button"
              disabled={disabled}
              onClick={() => handleDateSelect(dateStr)}
              className={`relative flex flex-col items-center justify-center rounded-xl font-semibold transition ${
                compact ? 'min-h-[40px] text-xs' : 'min-h-[44px] text-sm'
              } ${
                active
                  ? 'bg-[#6b3fa0] text-white shadow-sm'
                  : disabled
                    ? 'cursor-not-allowed text-[#c6bed1]'
                    : isFull
                      ? 'bg-[#f8f3f4] text-[#9b7a85]'
                      : 'bg-[#f4eefb] text-[#1c1824] hover:bg-[#e8dcf7]'
              }`}
            >
              <span>{dayNum}</span>
              {!disabled && (
                <span
                  className={`mt-0.5 h-1 w-1 rounded-full ${
                    active ? 'bg-white' : isFull ? 'bg-[#c07386]' : 'bg-[#6b3fa0]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-[#675f73]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#6b3fa0]" /> Open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#c07386]" /> Full
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#d2cbd9]" /> Closed
        </span>
      </div>
    </div>
  );

  return (
    <section id="booking" className="bg-[#faf7fc] px-5 py-16 text-[#1c1824] sm:px-6 sm:py-24">
      <div className="mx-auto max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="mb-8 text-center"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6b3fa0]">
            Available Schedules
          </p>
          <h2 className="mt-2 font-display text-4xl font-semibold leading-tight text-[#1c1824] sm:text-5xl">
            Check Open Dates &amp; Clinics
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-[15px] text-[#5c5369]">
            Pick your preferred date first to see which clinic is open, then choose a time slot to book.
          </p>
        </motion.div>

        {/* Inline Calendar Card — Date First */}
        <div className="rounded-3xl border border-[#e6def2] bg-white p-5 shadow-xs sm:p-7">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">{calendarGrid(false)}</div>

            <div className="space-y-4 lg:col-span-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#4f475b]">
                  <MapPin className="h-4 w-4 text-[#7c4fb8]" />
                  <span>
                    {selectedDate
                      ? `Available clinics on ${selectedDate}`
                      : 'Select an open date'}
                  </span>
                </div>

                {!selectedDate ? (
                  <div className="mt-2.5 rounded-2xl border border-dashed border-[#ddd3eb] bg-[#faf7fc] p-5 text-center text-sm text-[#766d84]">
                    Tap any highlighted day on the calendar to see available clinics and times.
                  </div>
                ) : availableClinicsForDate.length === 0 ? (
                  <div className="mt-2.5 rounded-2xl bg-[#faf7fc] p-5 text-center text-sm text-[#766d84]">
                    No clinics have open slots on this date. Try another highlighted day.
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {availableClinicsForDate.map((clinic) => {
                      const active = clinic.id === selectedClinicId;
                      return (
                        <button
                          key={clinic.id}
                          type="button"
                          onClick={() => handleClinicChange(clinic.id)}
                          className={`flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-[#6b3fa0] bg-[#f5effc] ring-1 ring-[#6b3fa0]'
                              : 'border-[#e6def2] bg-white hover:border-[#b99ae0]'
                          }`}
                        >
                          <MapPin
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              active ? 'text-[#6b3fa0]' : 'text-[#8c8299]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#1c1824]">
                              {clinic.name}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#655d73]">
                              {clinic.rules ? summarizeOpenDays(clinic.rules) : clinic.address}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedDate && selectedClinic && (
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#4f475b]">
                    <CalendarDays className="h-4 w-4 text-[#7c4fb8]" />
                    <span>Open times at {selectedClinic.name}</span>
                  </div>

                  {loadingSlots ? (
                    <div className="mt-4 flex items-center justify-center gap-2 text-sm text-[#655d73]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading schedules...
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="mt-2.5 rounded-2xl bg-[#faf7fc] p-5 text-center text-sm text-[#766d84]">
                      No clinic hours scheduled for this date.
                    </div>
                  ) : (
                    <div
                      data-lenis-prevent
                      className="mt-2.5 grid max-h-[240px] grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-3 lg:grid-cols-2"
                    >
                      {slots.map((slot) => {
                        const isOpen = slot.status === 'open';
                        return (
                          <button
                            key={slot.time}
                            type="button"
                            disabled={!isOpen}
                            onClick={() => handleBookFromSlot(slot.time)}
                            className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition ${
                              isOpen
                                ? 'border-[#dfd5ee] bg-white text-[#1c1824] hover:border-[#6b3fa0] hover:bg-[#f5effc]'
                                : 'cursor-not-allowed border-[#eee8f5] bg-[#f5f3f7] text-[#9a90a8]'
                            }`}
                          >
                            <span className="text-sm font-semibold">{slot.label}</span>
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7c4fb8]">
                              {isOpen
                                ? 'Tap to Book'
                                : slot.status === 'pending'
                                  ? 'Pending'
                                  : slot.status === 'confirmed'
                                    ? 'Booked'
                                    : 'Blocked'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Already booked? Status lookup by reference code */}
        <StatusLookup />
      </div>

      {/* 3-Step Pop-up Booking Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => !submitting && setModalOpen(false)}
          >
            <motion.div
              data-lenis-prevent
              initial={{ y: 40, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 40, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-h-[88dvh] sm:max-w-xl sm:rounded-3xl"
            >
              {/* Pinned Modal Header + Progress Bar */}
              <div className="shrink-0 px-5 pt-5 pb-3 sm:px-7 sm:pt-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6b3fa0]">
                    {confirmation ? 'Booking Complete' : 'Set an Appointment'}
                  </p>
                  <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824] sm:text-3xl">
                    {confirmation
                      ? 'Slot Reserved'
                      : step === 1
                        ? 'Choose Date & Clinic'
                        : step === 2
                          ? 'Pick Service & Time'
                          : 'Details & Payment Proof'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
                  aria-label="Close booking window"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 3-Step Progress Bar */}
              {!confirmation && (
                <div className="mt-4">
                  <div className="grid grid-cols-3 gap-2">
                    {STEPS.map((s) => {
                      const done = step > s.num;
                      const active = step === s.num;
                      const clickable = s.num < step;
                      return (
                        <button
                          key={s.num}
                          type="button"
                          disabled={!clickable}
                          onClick={() => clickable && setStep(s.num)}
                          className="text-left disabled:cursor-default"
                        >
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              active || done ? 'bg-[#6b3fa0]' : 'bg-[#ebe3f5]'
                            }`}
                          />
                          <div className="mt-1.5 flex items-center gap-1">
                            {done ? (
                              <Check className="h-3 w-3 shrink-0 text-[#6b3fa0]" />
                            ) : (
                              <span
                                className={`text-[10px] font-bold ${
                                  active ? 'text-[#6b3fa0]' : 'text-[#9b90aa]'
                                }`}
                              >
                                {s.num}.
                              </span>
                            )}
                            <span
                              className={`truncate text-[11px] font-semibold ${
                                active
                                  ? 'text-[#1c1824]'
                                  : done
                                    ? 'text-[#6b3fa0]'
                                    : 'text-[#9b90aa]'
                              }`}
                            >
                              {s.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>

              {/* Independently Scrollable Modal Body */}
              <div
                data-lenis-prevent
                className="pb-safe min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pb-6 sm:px-7 sm:pb-7"
              >
                <AnimatePresence mode="wait">
                  {confirmation ? (
                    <BookingSuccess
                      key="done"
                      confirmation={confirmation}
                      onBookAnother={resetBooking}
                    />
                  ) : step === 1 ? (
                    <motion.div
                      key="step-1"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-4"
                    >
                      {calendarGrid(true)}

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[#4f475b]">
                          {selectedDate
                            ? `Available clinics on ${selectedDate}`
                            : 'Select an open date above first'}
                        </p>

                        {!selectedDate ? (
                          <div className="rounded-2xl border border-dashed border-[#ddd3eb] bg-[#faf7fc] p-4 text-center text-xs text-[#766d84]">
                            Pick a highlighted date on the calendar to view available clinics.
                          </div>
                        ) : availableClinicsForDate.length === 0 ? (
                          <div className="rounded-2xl bg-[#faf7fc] p-4 text-center text-xs text-[#766d84]">
                            No clinics are open on this date. Please choose another day.
                          </div>
                        ) : (
                          availableClinicsForDate.map((clinic) => {
                            const active = clinic.id === selectedClinicId;
                            return (
                              <button
                                key={clinic.id}
                                type="button"
                                onClick={() => handleClinicChange(clinic.id)}
                                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                                  active
                                    ? 'border-[#6b3fa0] bg-[#f5effc] ring-1 ring-[#6b3fa0]'
                                    : 'border-[#e6def2] bg-white hover:border-[#b99ae0]'
                                }`}
                              >
                                <div className="flex items-start gap-2.5">
                                  <MapPin
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      active ? 'text-[#6b3fa0]' : 'text-[#8c8299]'
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#1c1824]">
                                      {clinic.name}
                                    </p>
                                    <p className="mt-0.5 text-xs text-[#655d73]">
                                      {clinic.rules ? summarizeOpenDays(clinic.rules) : clinic.address}
                                    </p>
                                  </div>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!selectedDate || !selectedClinicId}
                        onClick={() => setStep(2)}
                        className="mt-2 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-6 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-50"
                      >
                        <span>Next: Service &amp; Time</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </motion.div>
                  ) : step === 2 ? (
                    <motion.div
                      key="step-2"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-4"
                    >
                      <div className="rounded-2xl border border-[#e3d7f5] bg-[#f5effc] px-3.5 py-2.5 text-xs text-[#35264a]">
                        <p className="font-bold text-[#1c1824]">
                          {selectedDate} · {selectedClinic?.name}
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="modal-service-select"
                          className="block text-xs font-semibold text-[#4f475b]"
                        >
                          Treatment / Service at {selectedClinic?.name}
                        </label>
                        {loadingClinicServices ? (
                          <div className="mt-1.5 flex min-h-[48px] items-center gap-2 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3.5 text-xs text-[#655d73]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6b3fa0]" />
                            Loading clinic pricing...
                          </div>
                        ) : activeServices.length === 0 ? (
                          <div className="mt-1.5 rounded-xl border border-dashed border-[#ddd3eb] bg-[#faf7fc] p-3.5 text-xs text-[#766d84]">
                            No services are currently offered at this clinic. Try choosing another clinic.
                          </div>
                        ) : (
                          <select
                            id="modal-service-select"
                            value={selectedService?.id ?? ''}
                            onChange={(e) => {
                              onSelectService(e.target.value);
                              setSelectedTime('');
                            }}
                            className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3.5 text-sm font-medium text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
                          >
                            {groupedActiveServices.map(([category, items]) => (
                              <optgroup key={category} label={category}>
                                {items.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name} — {formatPriceRange(s.pricePhp, s.priceMaxPhp)}
                                    {s.priceUnit ? ` (${s.priceUnit})` : ''}
                                    {s.depositPhp > 0 ? ` · Deposit ${formatPhp(s.depositPhp)}` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        )}
                        {selectedService && (selectedService.priceUnit || selectedService.remarks) && (
                          <p className="mt-1.5 text-[11px] text-[#655d73]">
                            {[selectedService.priceUnit, selectedService.remarks]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4f475b]">
                          <CalendarDays className="h-3.5 w-3.5 text-[#7c4fb8]" />
                          <span>
                            {selectedDate ? `Tap a time for ${selectedDate}` : 'Select an open day'}
                          </span>
                        </div>

                        {loadingSlots ? (
                          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#655d73]">
                            <Loader2 className="h-4 w-4 animate-spin" /> Loading slots...
                          </div>
                        ) : selectedDate && slots.length > 0 ? (
                          <div
                            data-lenis-prevent
                            className="mt-2.5 grid max-h-[240px] grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-3"
                          >
                            {slots.map((slot) => {
                              const isOpen = slot.status === 'open';
                              return (
                                <button
                                  key={slot.time}
                                  type="button"
                                  disabled={!isOpen || !selectedService}
                                  onClick={() => {
                                    setSelectedTime(slot.time);
                                    setError('');
                                    setStep(3);
                                  }}
                                  className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl border px-2 text-center transition ${
                                    isOpen
                                      ? 'border-[#dfd5ee] bg-white text-[#1c1824] hover:border-[#6b3fa0] hover:bg-[#f5effc]'
                                      : 'cursor-not-allowed border-[#eee8f5] bg-[#f5f3f7] text-[#9a90a8]'
                                  }`}
                                >
                                  <span className="text-xs font-bold">{slot.label}</span>
                                  {!isOpen && (
                                    <span className="text-[9px] font-semibold uppercase tracking-wide">
                                      {slot.status === 'pending'
                                        ? 'Pending'
                                        : slot.status === 'confirmed'
                                          ? 'Booked'
                                          : 'Blocked'}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="mt-3 rounded-xl bg-[#faf7fc] p-4 text-center text-xs text-[#766d84]">
                            No open time slots for this service duration on {selectedDate}.
                          </p>
                        )}
                      </div>

                      {error && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{error}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 text-xs font-semibold text-[#5b5369] hover:text-[#6b3fa0]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Date &amp; Clinic
                      </button>
                    </motion.div>
                  ) : (
                    <motion.form
                      key="step-3"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={handleSubmit}
                      className="space-y-3.5"
                    >
                      <div className="space-y-3 rounded-2xl border border-[#e3d7f5] bg-[#f5effc] p-3.5 text-xs text-[#35264a]">
                        <div>
                          <p className="font-bold text-[#1c1824]">
                            {selectedDate} · {formatTimeLabel(selectedTime)} · {selectedClinic?.name}
                          </p>
                          <div className="relative mt-2">
                            <p className="mb-1 text-[11px] font-semibold text-[#55446b]">
                              Service (tap to change)
                            </p>
                            <button
                              type="button"
                              onClick={() => setServicePickerOpen((v) => !v)}
                              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#d6c7ee] bg-white px-3 py-2.5 text-left transition hover:border-[#6b3fa0]"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold leading-snug text-[#1c1824]">
                                  {selectedService?.name ?? 'Select a service'}
                                </p>
                                {selectedService && (
                                  <p className="mt-0.5 text-[11px] text-[#655d73]">
                                    {formatPriceRange(selectedService.pricePhp, selectedService.priceMaxPhp)}
                                    {selectedService.priceUnit ? ` · ${selectedService.priceUnit}` : ''}
                                    {selectedService.depositPhp > 0
                                      ? ` · Deposit ${formatPhp(selectedService.depositPhp)}`
                                      : ''}
                                  </p>
                                )}
                              </div>
                              <ChevronRight
                                className={`h-4 w-4 shrink-0 text-[#6b3fa0] transition-transform ${
                                  servicePickerOpen ? 'rotate-90' : ''
                                }`}
                              />
                            </button>

                            <AnimatePresence>
                              {servicePickerOpen && (
                                <motion.div
                                  initial={{ opacity: 0, y: -4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -4 }}
                                  transition={{ duration: 0.16 }}
                                  className="mt-1.5 rounded-xl border border-[#e0d4f2] bg-white p-2 shadow-sm"
                                >
                                  <div className="relative mb-2">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8098]" />
                                    <input
                                      type="search"
                                      value={serviceSearch}
                                      onChange={(e) => setServiceSearch(e.target.value)}
                                      placeholder="Search treatments..."
                                      className="min-h-[36px] w-full rounded-lg border border-[#e0d4f2] bg-[#faf7fc] pr-2.5 pl-8 text-xs text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
                                    />
                                  </div>
                                  <div
                                    data-lenis-prevent
                                    className="max-h-56 space-y-2 overflow-y-auto overscroll-contain pr-0.5"
                                  >
                                    {filteredGroupedServices.length === 0 ? (
                                      <p className="py-4 text-center text-[11px] text-[#766d84]">
                                        No matching treatments.
                                      </p>
                                    ) : (
                                      filteredGroupedServices.map(([category, items]) => (
                                        <div key={category} className="space-y-1">
                                          <p className="px-2 pt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6b3fa0]">
                                            {category}
                                          </p>
                                          {items.map((s) => {
                                            const active = s.id === selectedService?.id;
                                            return (
                                              <button
                                                key={s.id}
                                                type="button"
                                                onClick={() => {
                                                  onSelectService(s.id);
                                                  setServicePickerOpen(false);
                                                  setServiceSearch('');
                                                }}
                                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                                                  active
                                                    ? 'bg-[#f3ecfb] text-[#4e2a79]'
                                                    : 'text-[#1c1824] hover:bg-[#faf7fc]'
                                                }`}
                                              >
                                                <div className="min-w-0 flex-1">
                                                  <p className="text-xs font-semibold leading-snug">
                                                    {s.name}
                                                  </p>
                                                  <p className="text-[11px] text-[#655d73]">
                                                    {formatPriceRange(s.pricePhp, s.priceMaxPhp)}
                                                    {s.priceUnit ? ` · ${s.priceUnit}` : ''}
                                                    {s.depositPhp > 0
                                                      ? ` · Deposit ${formatPhp(s.depositPhp)}`
                                                      : ''}
                                                  </p>
                                                </div>
                                                {active && (
                                                  <Check className="h-3.5 w-3.5 shrink-0 text-[#6b3fa0]" />
                                                )}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        <div className="border-t border-[#e1d5f3] pt-3">
                          <p className="font-semibold text-[#1c1824]">
                            Deposit Due:{' '}
                            {selectedService
                              ? selectedService.depositPhp > 0
                                ? formatPhp(selectedService.depositPhp)
                                : 'To be confirmed by clinic'
                              : '—'}
                          </p>
                          {selectedService?.remarks && (
                            <p className="mt-0.5 text-[11px] font-medium text-[#603890]">
                              Clinic note: {selectedService.remarks}
                            </p>
                          )}

                          {selectedClinic?.qrCodeKey ? (
                            <div className="mt-2.5 flex flex-col items-center gap-2.5 rounded-2xl bg-white p-3.5 text-center ring-1 ring-[#e2d7f0] sm:flex-row sm:text-left">
                              <a
                                href={`/api/clinics/${encodeURIComponent(selectedClinic.id)}/qr?v=${encodeURIComponent(selectedClinic.qrCodeKey)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="shrink-0"
                                title="Tap to open full-size QR code"
                              >
                                <img
                                  src={`/api/clinics/${encodeURIComponent(selectedClinic.id)}/qr?v=${encodeURIComponent(selectedClinic.qrCodeKey)}`}
                                  alt={`${selectedClinic.name} GCash QR code`}
                                  className="h-44 w-44 rounded-xl border border-[#ece5f5] bg-white object-contain p-1.5 sm:h-36 sm:w-36"
                                />
                              </a>
                              <div className="space-y-2">
                                <p className="text-xs font-bold text-[#1c1824]">
                                  Scan to pay via GCash
                                </p>
                                <p className="text-[11px] leading-relaxed text-[#55446b]">
                                  Save the QR code, pay the deposit in GCash, then upload your receipt screenshot below.
                                </p>
                                <a
                                  href={`/api/clinics/${encodeURIComponent(selectedClinic.id)}/qr?v=${encodeURIComponent(selectedClinic.qrCodeKey)}`}
                                  download={`${selectedClinic.id}-gcash-qr.png`}
                                  className="inline-flex min-h-[38px] items-center rounded-full bg-[#6b3fa0] px-4 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#5c348c]"
                                >
                                  Save QR Code
                                </a>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2.5 rounded-2xl border border-dashed border-[#d4c7ea] bg-white/80 p-4 text-center text-[11px] text-[#675f73]">
                              GCash QR code has not been uploaded for this clinic yet. Please upload it in Admin → Clinics.
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="patient-name" className="block text-xs font-semibold text-[#4f475b]">
                            Full Name *
                          </label>
                          <input
                            id="patient-name"
                            required
                            type="text"
                            value={patientName}
                            onChange={(e) => setPatientName(e.target.value)}
                            placeholder="Juan Dela Cruz"
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="patient-phone" className="block text-xs font-semibold text-[#4f475b]">
                            Mobile Number *
                          </label>
                          <input
                            id="patient-phone"
                            required
                            type="tel"
                            value={patientPhone}
                            onChange={(e) => setPatientPhone(e.target.value)}
                            placeholder="0917 123 4567"
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="patient-email" className="block text-xs font-semibold text-[#4f475b]">
                            Email Address *
                          </label>
                          <input
                            id="patient-email"
                            required
                            type="email"
                            value={patientEmail}
                            onChange={(e) => setPatientEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="payment-ref" className="block text-xs font-semibold text-[#4f475b]">
                            GCash / Bank Ref No.
                          </label>
                          <input
                            id="payment-ref"
                            type="text"
                            value={paymentReference}
                            onChange={(e) => setPaymentReference(e.target.value)}
                            placeholder="Optional"
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="patient-notes" className="block text-xs font-semibold text-[#4f475b]">
                          Notes (Optional)
                        </label>
                        <textarea
                          id="patient-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Sensitivity, focus area, etc."
                          className="mt-1 w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] p-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                        />
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-[#4f475b]">
                          Proof of Payment Screenshot * (max 5 MB)
                        </p>
                        {proofPreview ? (
                          <div className="mt-1.5 flex items-center gap-3 rounded-2xl border border-[#ddd3eb] bg-[#faf7fc] p-2.5">
                            <img
                              src={proofPreview}
                              alt="Proof preview"
                              className="h-14 w-14 rounded-xl object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-[#1c1824]">
                                {proofFile?.name}
                              </p>
                              <p className="text-[11px] text-[#655d73]">
                                {proofFile ? `${(proofFile.size / 1024).toFixed(0)} KB` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleProofChange(null)}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#ddd3eb] text-[#5b5369]"
                              aria-label="Remove proof"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <label className="mt-1.5 flex min-h-[84px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#d4c7ea] bg-[#faf7fc] px-4 py-3.5 text-center transition hover:border-[#6b3fa0] hover:bg-[#f5effc]">
                            <ImagePlus className="h-5 w-5 text-[#7c4fb8]" />
                            <span className="mt-1 text-xs font-semibold text-[#1c1824]">
                              Tap to upload screenshot
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(e) => handleProofChange(e.target.files?.[0] ?? null)}
                            />
                          </label>
                        )}
                      </div>

                      {error && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{error}</span>
                        </div>
                      )}

                      <div className="sticky -bottom-6 -mx-5 mt-4 flex items-center gap-2 border-t border-[#ece5f5] bg-white/95 px-5 pt-3 pb-4 backdrop-blur-xs sm:-bottom-7 sm:-mx-7 sm:px-7 sm:pb-5">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setStep(2)}
                          className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] bg-white px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
                        >
                          {submitting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Locking slot...
                            </>
                          ) : (
                            <span>Submit & Lock Slot</span>
                          )}
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
