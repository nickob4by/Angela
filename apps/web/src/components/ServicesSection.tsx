import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { formatPhp, formatPriceRange, SERVICE_CATEGORIES } from '../config/clinic';
import type { Service } from '../types';

function formatClinicAvailability(service: Service): string {
  const pricing = service.clinicPricing;
  if (!pricing || pricing.length === 0) return 'Select clinic to view';
  if (pricing.length === 1) return pricing[0].clinicName;
  return `${pricing.length} clinics`;
}

function getDisplayPrice(service: Service): string {
  const pricing = service.clinicPricing;
  if (pricing && pricing.length > 0) {
    const mins = pricing.map((p) => p.pricePhp);
    const maxs = pricing.map((p) => p.priceMaxPhp ?? p.pricePhp);
    const low = Math.min(...mins);
    const high = Math.max(...maxs);
    return formatPriceRange(low, high > low ? high : null);
  }
  return formatPriceRange(service.pricePhp, service.priceMaxPhp);
}

function isServiceBookable(service: Service): boolean {
  const pricing = service.clinicPricing;
  if (pricing && pricing.length > 0) {
    return pricing.some((p) => p.isBookable !== false);
  }
  return service.isBookable !== false;
}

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
  const [activeCategory, setActiveCategory] = useState<string>('General');
  const [searchQuery, setSearchQuery] = useState('');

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

  // Only show active services that are explicitly offered at >= 1 clinic
  const visibleServices = useMemo(
    () => services.filter((s) => s.clinicPricing && s.clinicPricing.length > 0),
    [services],
  );

  // Ordered categories present in the active catalog
  const categories = useMemo(() => {
    const present = new Set(visibleServices.map((s) => s.category || 'General'));
    const ordered: string[] = [];
    for (const c of SERVICE_CATEGORIES) {
      if (present.has(c)) ordered.push(c);
    }
    for (const c of present) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered;
  }, [visibleServices]);

  // Fallback gracefully if 'General' has no active services yet
  useEffect(() => {
    if (categories.length === 0) return;
    if (activeCategory !== 'All' && !categories.includes(activeCategory)) {
      setActiveCategory(categories[0]);
    }
  }, [categories, activeCategory]);

  const countsByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of visibleServices) {
      const cat = s.category || 'General';
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return map;
  }, [visibleServices]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleServices.filter((s) => {
      const cat = s.category || 'General';
      if (!q && activeCategory !== 'All' && cat !== activeCategory) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          (s.priceUnit ?? '').toLowerCase().includes(q) ||
          (s.remarks ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [visibleServices, activeCategory, searchQuery]);

  // Group rows by category when searching or viewing 'All'
  const groupedServices = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const s of filteredServices) {
      const cat = s.category || 'General';
      const list = map.get(cat) ?? [];
      list.push(s);
      map.set(cat, list);
    }
    return Array.from(map.entries());
  }, [filteredServices]);

  return (
    <section id="services" className="bg-[#f1ebf8]/65 px-5 py-16 text-[#1a1621] sm:px-6 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="mb-8 flex flex-col gap-5 sm:mb-10 lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#603890]">
              Treatments &amp; Pricelist
            </p>
            <h2 className="mt-2 font-display text-4xl font-semibold leading-tight text-[#1a1621] sm:text-5xl">
              Services tailored to a healthier, brighter smile.
            </h2>
            <p className="mt-3 text-[15px] text-[#5b5267]">
              Browse treatments by category and tap any procedure for clinic rates, notes, and booking options.
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7c728a]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search treatments..."
              className="min-h-[44px] w-full rounded-full border border-[#ddd3eb] bg-white pr-4 pl-10 text-sm text-[#1c1824] placeholder:text-[#8f849d] focus:border-[#6b3fa0] focus:outline-none"
            />
          </div>
        </motion.div>

        {/* Scrollable Category Pills */}
        {categories.length > 0 && !searchQuery.trim() && (
          <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#6b3fa0] text-white shadow-sm'
                      : 'border border-[#dfd6ec] bg-white text-[#524861] hover:border-[#b99ae0] hover:bg-[#f7f2fc]'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-[#f1ebf8] text-[#6b3fa0]'
                    }`}
                  >
                    {countsByCategory.get(cat) ?? 0}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveCategory('All')}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition ${
                activeCategory === 'All'
                  ? 'bg-[#1a1621] text-white shadow-sm'
                  : 'border border-[#dfd6ec] bg-white text-[#524861] hover:border-[#b99ae0] hover:bg-[#f7f2fc]'
              }`}
            >
              <span>All</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  activeCategory === 'All' ? 'bg-white/20 text-white' : 'bg-[#f1ebf8] text-[#6b3fa0]'
                }`}
              >
                {visibleServices.length}
              </span>
            </button>
          </div>
        )}

        {/* Compact Treatment List */}
        {visibleServices.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#d8cce8] bg-white/70 p-10 text-center text-sm text-[#675f73]">
            Treatments are being updated. Please check back shortly or contact the clinic directly.
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#d8cce8] bg-white/70 p-10 text-center text-sm text-[#675f73]">
            No treatments matched &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="space-y-8">
            {groupedServices.map(([category, items]) => (
              <div key={category} className="space-y-3">
                {(activeCategory === 'All' || searchQuery.trim()) && (
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-2xl font-semibold text-[#1a1621]">
                      {category}
                    </h3>
                    <span className="rounded-full bg-[#e9dff5] px-2 py-0.5 text-[11px] font-bold text-[#603890]">
                      {items.length}
                    </span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((service) => {
                    const isSelected = service.id === selectedServiceId;
                    const bookable = isServiceBookable(service);
                    const priceText = getDisplayPrice(service);
                    const unit = service.clinicPricing?.[0]?.priceUnit || service.priceUnit || '';
                    const remarks = service.clinicPricing?.[0]?.remarks || service.remarks || '';

                    return (
                      <motion.button
                        key={service.id}
                        type="button"
                        layout="position"
                        whileTap={{ scale: 0.99 }}
                        onClick={() => setDetailService(service)}
                        className={`group flex h-full flex-col justify-between rounded-2xl border p-4 text-left transition sm:p-5 ${
                          isSelected
                            ? 'border-[#6b3fa0] bg-white shadow-sm ring-1 ring-[#6b3fa0]/25'
                            : 'border-[#e4dbf0] bg-white text-[#1a1621] hover:border-[#b99ae0] hover:shadow-sm'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h4 className="font-display text-xl font-semibold leading-snug text-[#1a1621]">
                              {service.name}
                            </h4>
                            <p className="shrink-0 text-right text-sm font-bold text-[#6b3fa0]">
                              {priceText}
                            </p>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebf8] px-2 py-0.5 text-[10px] font-semibold text-[#603890]">
                              <Clock className="h-3 w-3" />
                              {service.durationMinutes} min
                            </span>
                            {unit && (
                              <span className="rounded-full bg-[#faf7fc] px-2 py-0.5 text-[10px] font-medium text-[#5b5267] ring-1 ring-[#e6def2]">
                                {unit}
                              </span>
                            )}
                            {!bookable && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                Add-on
                              </span>
                            )}
                          </div>

                          {remarks && (
                            <p className="mt-2 text-[11px] font-medium text-[#603890]">
                              Note: {remarks}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#f0eaf7] pt-3 text-[11px] font-medium text-[#603890]">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate text-[#5b5267]">
                            <MapPin className="h-3 w-3 shrink-0 text-[#7c4fb8]" />
                            <span className="truncate">{formatClinicAvailability(service)}</span>
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 font-semibold">
                            Details
                            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full bg-[#efe7f9] px-2.5 py-1 text-[11px] font-semibold text-[#603890]">
                      {detailService.category || 'General'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebf8] px-2.5 py-1 text-[11px] font-semibold text-[#6b3fa0]">
                      <Clock className="h-3 w-3" />
                      {detailService.durationMinutes} min
                    </span>
                    {!isServiceBookable(detailService) && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                        In-clinic add-on
                      </span>
                    )}
                  </div>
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
                {detailService.description && (
                  <p className="text-[15px] leading-relaxed text-[#4f475b]">
                    {detailService.description}
                  </p>
                )}

                <div className="space-y-2 rounded-2xl bg-[#faf7fc] p-4 ring-1 ring-[#e8e0f3]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6b3fa0]">
                    Rates by Clinic
                  </p>
                  {detailService.clinicPricing && detailService.clinicPricing.length > 0 ? (
                    <div className="divide-y divide-[#e8e0f3]">
                      {detailService.clinicPricing.map((cp) => (
                        <div
                          key={cp.clinicId}
                          className="flex items-start justify-between gap-3 py-2.5 first:pt-1 last:pb-0.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7c4fb8]" />
                              <span className="truncate text-sm font-semibold text-[#1c1824]">
                                {cp.clinicName}
                              </span>
                            </div>
                            {(cp.priceUnit || cp.remarks) && (
                              <p className="mt-0.5 pl-5 text-[11px] text-[#655d73]">
                                {[cp.priceUnit, cp.remarks].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-bold text-[#1c1824]">
                              {formatPriceRange(cp.pricePhp, cp.priceMaxPhp)}
                            </p>
                            <p className="text-[11px] font-medium text-[#6b3fa0]">
                              {cp.depositPhp > 0
                                ? `Deposit ${formatPhp(cp.depositPhp)}`
                                : 'Deposit set by clinic'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#675f73]">
                      Exact pricing and deposit are shown after you pick a date and clinic.
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 rounded-2xl border border-[#ece5f5] p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#6b3fa0]">
                    What to expect
                  </p>
                  {[
                    'Final assessment and clear quote before any procedure begins',
                    'Prices listed are subject to case-to-case clinical evaluation',
                    isServiceBookable(detailService)
                      ? 'Your selected slot locks immediately upon proof upload'
                      : 'This add-on is quoted alongside your primary procedure in clinic',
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
                {isServiceBookable(detailService) ? (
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
                ) : (
                  <div className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#f4eefb] px-4 text-center text-xs font-semibold text-[#603890]">
                    Available as an in-clinic add-on
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
