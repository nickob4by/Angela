import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  X,
} from 'lucide-react';
import {
  CLINIC_BRAND,
  formatTimeLabel,
  FULL_DAY_NAMES,
  summarizeOpenDays,
} from '../config/clinic';
import { getClinicMapLinks } from '../lib/maps';
import type { Clinic } from '../types';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function AboutSection({ clinics }: { clinics: Clinic[] }) {
  const [selectedClinic, setSelectedClinic] = useState<Clinic | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  useEffect(() => {
    if (!selectedClinic) return;
    setMapLoaded(false);
    setCopiedAddress(false);

    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedClinic(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [selectedClinic]);

  const mapLinks = useMemo(
    () => (selectedClinic ? getClinicMapLinks(selectedClinic) : null),
    [selectedClinic],
  );

  const orderedRules = useMemo(() => {
    if (!selectedClinic?.rules || selectedClinic.rules.length === 0) return [];
    const byDay = new Map(selectedClinic.rules.map((r) => [r.dayOfWeek, r]));
    return DAY_ORDER.map((d) => byDay.get(d)).filter(
      (r): r is NonNullable<typeof r> => Boolean(r),
    );
  }, [selectedClinic]);

  async function handleCopyAddress(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  return (
    <section id="about" className="bg-[#faf8fc] px-5 py-16 text-[#1a1621] sm:px-6 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#603890]">
              Meet Your Dentist
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight text-[#1a1621] sm:text-5xl">
              {CLINIC_BRAND.fullTitle}
            </h2>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#603890]">
              <Award className="h-4 w-4" />
              {CLINIC_BRAND.degree} · {CLINIC_BRAND.almaMater}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4 lg:col-span-7"
          >
            {CLINIC_BRAND.bio.map((paragraph, idx) => (
              <p key={idx} className="text-[15px] leading-relaxed text-[#4f475b] sm:text-base">
                {paragraph}
              </p>
            ))}

            <div className="grid gap-3 pt-4 sm:grid-cols-3">
              {CLINIC_BRAND.highlights.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7c4fb8]">
                    {item.label}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-[#1a1621]">{item.value}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Clinic Locations Attending */}
        <div id="clinics" className="mt-16 border-t border-[#e7e0f0] pt-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6 }}
            className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#603890]">
                Where to Find Me
              </p>
              <h3 className="mt-2 font-display text-3xl font-semibold text-[#1a1621] sm:text-4xl">
                Clinic Locations &amp; Schedules
              </h3>
            </div>
            <p className="text-sm text-[#675f73]">
              Tap any clinic to view the map, directions, and full weekly schedule.
            </p>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-2">
            {clinics.map((clinic, idx) => (
              <motion.button
                key={clinic.id}
                type="button"
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                whileTap={{ scale: 0.99 }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                onClick={() => setSelectedClinic(clinic)}
                className="group flex h-full flex-col justify-between rounded-3xl border border-[#e6def2] bg-white p-5 text-left shadow-xs transition hover:border-[#b99ae0] hover:shadow-sm sm:p-6"
              >
                <div>
                  <h4 className="font-display text-2xl font-semibold text-[#1a1621]">
                    {clinic.name}
                  </h4>
                  <p className="mt-2 flex items-start gap-2 text-sm text-[#574f63]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
                    <span>{clinic.address}</span>
                  </p>
                  {clinic.rules && (
                    <p className="mt-2 flex items-start gap-2 text-sm text-[#574f63]">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
                      <span>{summarizeOpenDays(clinic.rules)}</span>
                    </p>
                  )}
                  {clinic.phone && (
                    <p className="mt-2 flex items-center gap-2 text-sm text-[#574f63]">
                      <Phone className="h-4 w-4 shrink-0 text-[#7c4fb8]" />
                      <span>{clinic.phone}</span>
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#f0eaf7] pt-3.5 text-xs font-semibold text-[#603890]">
                  <span className="inline-flex items-center gap-1.5 text-[#5b5267]">
                    <Navigation className="h-3.5 w-3.5 text-[#7c4fb8]" />
                    <span>Google Maps</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1">
                    View Map &amp; Details
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      {/* Clinic Location Pop-up Modal */}
      <AnimatePresence>
        {selectedClinic && mapLinks && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setSelectedClinic(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="clinic-modal-title"
              data-lenis-prevent
              initial={{ y: 36, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-lg sm:rounded-3xl"
            >
              {/* Pinned Header */}
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ece5f5] px-5 pt-5 pb-4 sm:px-6">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#efe7f9] px-2.5 py-1 text-[11px] font-semibold text-[#603890]">
                    <MapPin className="h-3 w-3" />
                    Clinic Location
                  </span>
                  <h3
                    id="clinic-modal-title"
                    className="mt-2.5 font-display text-3xl font-semibold leading-tight text-[#1c1824]"
                  >
                    {selectedClinic.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClinic(null)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
                  aria-label="Close clinic location modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div
                data-lenis-prevent
                className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
              >
                {/* Embedded Google Map */}
                <div className="overflow-hidden rounded-2xl border border-[#e6def2] bg-[#faf7fc]">
                  <div className="relative h-56 w-full bg-[#f1ebf8] sm:h-64">
                    {!mapLoaded && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs font-medium text-[#6b3fa0]/80">
                        <MapPin className="h-5 w-5 animate-pulse" />
                        <span>Loading map...</span>
                      </div>
                    )}
                    <iframe
                      key={mapLinks.embedUrl}
                      title={`${selectedClinic.name} location map`}
                      src={mapLinks.embedUrl}
                      loading="lazy"
                      allowFullScreen
                      referrerPolicy="no-referrer-when-downgrade"
                      onLoad={() => setMapLoaded(true)}
                      className={`relative h-full w-full border-0 transition-opacity duration-300 ${
                        mapLoaded ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e0f3] bg-[#faf7fc] px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopyAddress(selectedClinic.address)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#ddd3eb] bg-white px-3 text-[11px] font-semibold text-[#4f475b] transition hover:border-[#6b3fa0] hover:text-[#603890]"
                    >
                      {copiedAddress ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Address copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#7c4fb8]" />
                          <span>Copy address</span>
                        </>
                      )}
                    </button>
                    <a
                      href={mapLinks.openUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 px-1 text-[11px] font-semibold text-[#603890] hover:underline"
                    >
                      <span>Open in Google Maps</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {/* Location & Contact Details */}
                <div className="space-y-3 rounded-2xl bg-[#faf7fc] p-4 ring-1 ring-[#e8e0f3]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6b3fa0]">
                    Location &amp; Contact
                  </p>
                  <p className="flex items-start gap-2.5 text-sm leading-relaxed text-[#3c3349]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
                    <span>{selectedClinic.address}</span>
                  </p>
                  {selectedClinic.phone && (
                    <a
                      href={`tel:${selectedClinic.phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#603890] hover:underline"
                    >
                      <Phone className="h-4 w-4 shrink-0 text-[#7c4fb8]" />
                      <span>{selectedClinic.phone}</span>
                    </a>
                  )}
                </div>

                {/* Full Weekly Schedule */}
                {orderedRules.length > 0 && (
                  <div className="space-y-2.5 rounded-2xl border border-[#ece5f5] p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#6b3fa0]">
                      <Clock className="h-3.5 w-3.5" />
                      {CLINIC_BRAND.shortName}&apos;s Schedule
                    </p>
                    <div className="divide-y divide-[#f0eaf7]">
                      {orderedRules.map((rule) => (
                        <div
                          key={rule.dayOfWeek}
                          className="flex items-center justify-between gap-3 py-2 text-xs first:pt-1 last:pb-0.5"
                        >
                          <span
                            className={`font-semibold ${
                              rule.isOpen ? 'text-[#1c1824]' : 'text-[#8a8098]'
                            }`}
                          >
                            {FULL_DAY_NAMES[rule.dayOfWeek]}
                          </span>
                          <span
                            className={
                              rule.isOpen
                                ? 'font-medium text-[#4f475b]'
                                : 'font-medium text-[#968ca5]'
                            }
                          >
                            {rule.isOpen
                              ? `${formatTimeLabel(rule.startTime)} – ${formatTimeLabel(rule.endTime)}`
                              : 'Not available'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Pinned Footer */}
              <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
                <button
                  type="button"
                  onClick={() => setSelectedClinic(null)}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
                >
                  Close
                </button>
                <a
                  href={mapLinks.directionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] active:scale-[0.98]"
                >
                  <Navigation className="h-4 w-4" />
                  <span>Get Directions</span>
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
