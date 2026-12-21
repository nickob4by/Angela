import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, Search } from 'lucide-react';
import { formatPhp, formatPriceRange } from '../config/clinic';
import type { Service } from '../types';

export function ServicePicker({
  services,
  selectedService,
  onSelect,
  id,
}: {
  services: Service[];
  selectedService: Service | null;
  onSelect: (serviceId: string) => void;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const grouped = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const s of services) {
      const cat = s.category || 'General';
      const list = map.get(cat) ?? [];
      list.push(s);
      map.set(cat, list);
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

  return (
    <div className="relative">
      <button
        id={id}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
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
            open ? 'rotate-90' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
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
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search treatments..."
                className="min-h-[36px] w-full rounded-lg border border-[#e0d4f2] bg-[#faf7fc] pr-2.5 pl-8 text-xs text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
              />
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
                      const active = s.id === selectedService?.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            onSelect(s.id);
                            setOpen(false);
                            setQuery('');
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                            active
                              ? 'bg-[#f3ecfb] text-[#4e2a79]'
                              : 'text-[#1c1824] hover:bg-[#faf7fc]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold leading-snug">{s.name}</p>
                            <p className="text-[11px] text-[#655d73]">
                              {formatPriceRange(s.pricePhp, s.priceMaxPhp)}
                              {s.priceUnit ? ` · ${s.priceUnit}` : ''}
                              {s.depositPhp > 0 ? ` · Deposit ${formatPhp(s.depositPhp)}` : ''}
                            </p>
                          </div>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#6b3fa0]" />}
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
  );
}
