import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CalendarCheck2, CheckCircle2, Clock, X } from 'lucide-react';
import { formatPhp } from '../config/clinic';
import type { Service } from '../types';

export function ServicesSection({
  services,
  selectedServiceId,
  onBookService,
}: {
  services: Service[];
  selectedServiceId: string;
  onBookService: (serviceId: string) => void;
}) {
  const [detailService, setDetailService] = useState<Service | null>(null);

  useEffect(() => {
    if (!detailService) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [detailService]);

  return (
    <section id="services" className="bg-[#f1ebf8]/65 px-5 py-16 text-[#1a1621] sm:px-6 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="mb-10 max-w-xl"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#603890]">
            Treatments Offered
          </p>
          <h2 className="mt-2 font-display text-4xl font-semibold leading-tight text-[#1a1621] sm:text-5xl">
            Services tailored to a healthier, brighter smile.
          </h2>
          <p className="mt-3 text-[15px] text-[#5b5267]">
            Tap any service to view full details, duration, and deposit info.
          </p>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service, idx) => {
            const isSelected = service.id === selectedServiceId;
            return (
              <motion.button
                key={service.id}
                type="button"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.5, delay: Math.min(idx * 0.06, 0.3) }}
                whileTap={{ scale: 0.985 }}
                onClick={() => setDetailService(service)}
                className={`group flex h-full flex-col justify-between rounded-3xl border p-5 text-left transition sm:p-6 ${
                  isSelected
                    ? 'border-[#6b3fa0] bg-white shadow-md ring-1 ring-[#6b3fa0]/30'
                    : 'border-[#e4dbf0] bg-white text-[#1a1621] hover:border-[#b99ae0] hover:shadow-md'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebf8] px-2.5 py-1 text-[11px] font-medium text-[#603890]">
                      <Clock className="h-3 w-3" />
                      {service.durationMinutes} min
                    </span>
                    <span className="text-sm font-bold text-[#482770]">
                      {formatPhp(service.pricePhp)}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-2xl font-semibold leading-snug text-[#1a1621]">
                    {service.name}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#5b5267]">
                    {service.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#eee8f6] pt-3.5 text-xs font-medium text-[#603890]">
                  <span>Deposit: {formatPhp(service.depositPhp)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    View Details
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Service Details Pop-up Modal */}
      <AnimatePresence>
        {detailService && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setDetailService(null)}
          >
            <motion.div
              data-lenis-prevent
              initial={{ y: 36, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-lg sm:rounded-3xl"
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ece5f5] px-5 pt-5 pb-4 sm:px-6">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebf8] px-2.5 py-1 text-[11px] font-semibold text-[#6b3fa0]">
                    <Clock className="h-3 w-3" />
                    {detailService.durationMinutes} min session
                  </span>
                  <h3 className="mt-2.5 font-display text-3xl font-semibold leading-tight text-[#1c1824]">
                    {detailService.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailService(null)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
                  aria-label="Close service details"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div
                data-lenis-prevent
                className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
              >
                <p className="text-[15px] leading-relaxed text-[#4f475b]">
                  {detailService.description}
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#faf7fc] p-4 ring-1 ring-[#e8e0f3]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#756b84]">
                      Estimated Rate
                    </p>
                    <p className="mt-1 text-xl font-bold text-[#1c1824]">
                      {formatPhp(detailService.pricePhp)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#f4eefb] p-4 ring-1 ring-[#dfd3f2]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6b3fa0]">
                      Deposit to Hold
                    </p>
                    <p className="mt-1 text-xl font-bold text-[#4e2a79]">
                      {formatPhp(detailService.depositPhp)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-2xl border border-[#ece5f5] p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6b3fa0]">
                    What to expect
                  </p>
                  {[
                    'Unhurried consultation and gentle care approach',
                    'Clear breakdown before any procedure begins',
                    'Your selected slot locks immediately upon proof upload',
                  ].map((item) => (
                    <p key={item} className="flex items-start gap-2 text-xs leading-relaxed text-[#4f475b]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6b3fa0]" />
                      <span>{item}</span>
                    </p>
                  ))}
                </div>
              </div>

              <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
                <button
                  type="button"
                  onClick={() => setDetailService(null)}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = detailService.id;
                    setDetailService(null);
                    onBookService(id);
                  }}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] active:scale-[0.98]"
                >
                  <CalendarCheck2 className="h-4 w-4" />
                  <span>Book Now</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
