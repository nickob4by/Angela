import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, Search, X } from 'lucide-react';
import { formatPriceRange } from '../config/clinic';
import type { Service } from '../types';

export function ServicePicker({
  services,
  selectedServiceIds,
  onToggleService,
  maxSelected = 5,
  id,
}: {
  services: Service[];
  selectedServiceIds: string[];
  onToggleService: (serviceId: string) => void;
  maxSelected?: number;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedServiceIds), [selectedServiceIds]);
  const selectedServices = useMemo(
    () =>
      selectedServiceIds
        .map((sid) => services.find((s) => s.id === sid))
        .filter((s): s is Service => Boolean(s)),
    [services, selectedServiceIds],
  );

  const totalDuration = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.durationMinutes, 0),
    [selectedServices],
  );
  const totalMinPrice = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.pricePhp, 0),
    [selectedServices],
  );
  const hasRange = useMemo(
    () => selectedServices.some((s) => s.priceMaxPhp !== null && s.priceMaxPhp !== undefined && s.priceMaxPhp > s.pricePhp),
    [selectedServices],
  );
  const totalMaxPrice = useMemo(
    () => (hasRange ? selectedServices.reduce((sum, s) => sum + (s.priceMaxPhp ?? s.pricePhp), 0) : null),
    [selectedServices, hasRange],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const s of services) {
      const cat = s.category || 'General';
      const list = map.get(cat) ?? [];
      list.push(s);
      map.set(cat, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const aHigh = a.priceMaxPhp ?? a.pricePhp;
        const bHigh = b.priceMaxPhp ?? b.pricePhp;
        const aKey = a.pricePhp > 0 ? a.pricePhp : aHigh > 0 ? aHigh : Number.MAX_SAFE_INTEGER;
        const bKey = b.pricePhp > 0 ? b.pricePhp : bHigh > 0 ? bHigh : Number.MAX_SAFE_INTEGER;
        if (aKey !== bKey) return aKey - bKey;
        if (aHigh !== bHigh) return aHigh - bHigh;
        return a.name.localeCompare(b.name);
      });
    }
    return Array.from(map.entries());
  }, [services]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return grouped;
    const out: Array<[string, Service[]]> = [];
    for (const [cat, items] of grouped) {
      const matches = items.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          (s.priceUnit ?? '').toLowerCase().includes(q) ||
          (s.remarks ?? '').toLowerCase().includes(q),
      );
      if (matches.length > 0) out.push([cat, matches]);
    }
    return out;
  }, [grouped, query]);

  const atLimit = selectedServices.length >= maxSelected;

  const triggerTitle =
    selectedServices.length === 0
      ? 'Select service(s)'
      : selectedServices.length === 1
        ? selectedServices[0].name
        : `${selectedServices[0].name} + ${selectedServices.length - 1} more`;

  return (
    <div className="relative space-y-2">
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#d6c7ee] bg-white px-3 py-2.5 text-left transition hover:border-[#6b3fa0]"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold leading-snug text-[#1c1824]">{triggerTitle}</p>
          {selectedServices.length > 0 && (
            <p className="mt-0.5 text-[11px] text-[#655d73]">
              {selectedServices.length > 1 ? `${selectedServices.length} services · ` : ''}
              {totalDuration} min · {formatPriceRange(totalMinPrice, totalMaxPrice)}
            </p>
          )}
        </div>
        <ChevronRight
          className={`h-4 w-4 shrink-0 text-[#6b3fa0] transition-transform ${
            open ? 'rotate-90' : ''
          }`}
        />
      </button>

      {/* Removable chips for selected services */}
      {selectedServices.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedServices.map((s) => {
            const onlyOne = selectedServices.length === 1;
            return (
              <span
                key={s.id}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#d6c7ee] bg-[#f7f2fc] py-1 pr-2 pl-2.5 text-[11px] font-medium text-[#3c2459]"
              >
                <span className="truncate">{s.name}</span>
                <span className="shrink-0 text-[10px] text-[#7a6894]">{s.durationMinutes}m</span>
                {!onlyOne && (
                  <button
                    type="button"
                    onClick={() => onToggleService(s.id)}
                    aria-label={`Remove ${s.name}`}
                    className="ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[#6b3fa0] hover:bg-[#e5d8f5]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="rounded-xl border border-[#e0d4f2] bg-white p-2 shadow-sm"
          >
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8098]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search treatments to add..."
                className="min-h-[36px] w-full rounded-lg border border-[#e0d4f2] bg-[#faf7fc] pr-2.5 pl-8 text-xs text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
              />
            </div>

            <div className="mb-1.5 flex items-center justify-between px-1 text-[10px] font-semibold text-[#756c82]">
              <span>
                {selectedServices.length}/{maxSelected} selected
                {atLimit ? ' (limit reached)' : ''}
              </span>
              <span>{totalDuration} min total</span>
            </div>

            <div
              data-lenis-prevent
              className="max-h-56 space-y-2 overflow-y-auto overscroll-contain pr-0.5"
            >
              {filtered.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-[#766d84]">
                  No matching treatments.
                </p>
              ) : (
                filtered.map(([category, items]) => (
                  <div key={category} className="space-y-1">
                    <p className="px-2 pt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6b3fa0]">
                      {category}
                    </p>
                    {items.map((s) => {
                      const active = selectedSet.has(s.id);
                      const disabled = !active && atLimit;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => onToggleService(s.id)}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                            active
                              ? 'bg-[#f3ecfb] text-[#4e2a79]'
                              : disabled
                                ? 'cursor-not-allowed text-[#a79cb8] opacity-60'
                                : 'text-[#1c1824] hover:bg-[#faf7fc]'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              active
                                ? 'border-[#6b3fa0] bg-[#6b3fa0] text-white'
                                : 'border-[#c8b9df] bg-white'
                            }`}
                          >
                            {active && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold leading-snug">{s.name}</p>
                            <p className="text-[11px] text-[#655d73]">
                              {s.durationMinutes} min · {formatPriceRange(s.pricePhp, s.priceMaxPhp)}
                              {s.priceUnit ? ` · ${s.priceUnit}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="mt-2 flex items-center justify-end border-t border-[#efe9f7] pt-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                }}
                className="min-h-[34px] rounded-full bg-[#6b3fa0] px-4 text-[11px] font-bold text-white transition hover:bg-[#5c348c]"
              >
                Done ({selectedServices.length})
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
