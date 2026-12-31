import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Search, X } from 'lucide-react';
import { formatPriceRange, SERVICE_CATEGORIES } from '../../config/clinic';
import { api } from '../../lib/api';
import type { Clinic, ClinicServiceConfig } from '../../types';

interface DraftRow extends ClinicServiceConfig {
  priceInput: string;
  priceMaxInput: string;
  depositInput: string;
  unitInput: string;
  remarksInput: string;
  bookableEffective: boolean;
}

export function ClinicServicesModal({
  clinic,
  onClose,
}: {
  clinic: Clinic | null;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [offeredOnly, setOfferedOnly] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!clinic) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [clinic]);

  useEffect(() => {
    if (!clinic) return;
    setLoading(true);
    setMessage('');
    setCategoryFilter('All');
    setSearchQuery('');
    setOfferedOnly(false);
    api
      .getAdminClinicServices(clinic.id)
      .then((res) => {
        setRows(
          res.services.map((s) => ({
            ...s,
            priceInput: s.pricePhp === null ? '' : String(s.pricePhp),
            priceMaxInput: s.priceMaxPhp === null ? '' : String(s.priceMaxPhp),
            depositInput: s.depositPhp === null ? '' : String(s.depositPhp),
            unitInput: s.priceUnit ?? '',
            remarksInput: s.remarks ?? '',
            bookableEffective: s.isBookable ?? s.baseIsBookable,
          })),
        );
      })
      .catch((err: unknown) => {
        setMessage((err as Error).message || 'Could not load clinic services.');
      })
      .finally(() => setLoading(false));
  }, [clinic]);

  const categories = useMemo(() => {
    const present = new Set(rows.map((r) => r.serviceCategory || 'General'));
    const ordered: string[] = [];
    for (const c of SERVICE_CATEGORIES) {
      if (present.has(c)) ordered.push(c);
    }
    for (const c of present) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered;
  }, [rows]);

  const offeredCount = useMemo(() => rows.filter((r) => r.isAvailable).length, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (offeredOnly && !r.isAvailable) return false;
      const cat = r.serviceCategory || 'General';
      if (categoryFilter !== 'All' && cat !== categoryFilter) return false;
      if (q) {
        return (
          r.serviceName.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          r.unitInput.toLowerCase().includes(q) ||
          r.remarksInput.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rows, categoryFilter, searchQuery, offeredOnly]);

  const visibleOfferedCount = useMemo(
    () => filteredRows.filter((r) => r.isAvailable).length,
    [filteredRows],
  );
  const allVisibleOffered =
    filteredRows.length > 0 && visibleOfferedCount === filteredRows.length;
  const someVisibleOffered =
    visibleOfferedCount > 0 && visibleOfferedCount < filteredRows.length;
  const selectAllDisabled = loading || saving || filteredRows.length === 0;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleOffered && !selectAllDisabled;
    }
  }, [someVisibleOffered, selectAllDisabled, clinic]);

  function updateRow(serviceId: string, patch: Partial<DraftRow>) {
    setRows((prev) => prev.map((r) => (r.serviceId === serviceId ? { ...r, ...patch } : r)));
  }

  function handleToggleAllVisible() {
    if (filteredRows.length === 0) return;
    const nextAvailable = !allVisibleOffered;
    const visibleIds = new Set(filteredRows.map((r) => r.serviceId));
    setRows((prev) =>
      prev.map((r) => (visibleIds.has(r.serviceId) ? { ...r, isAvailable: nextAvailable } : r)),
    );
  }

  function parseOptionalInt(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? Math.round(num) : null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!clinic) return;
    setSaving(true);
    setMessage('');
    try {
      await api.saveAdminClinicServices(
        clinic.id,
        rows.map((r) => ({
          serviceId: r.serviceId,
          isAvailable: r.isAvailable,
          pricePhp: parseOptionalInt(r.priceInput),
          priceMaxPhp: parseOptionalInt(r.priceMaxInput),
          priceUnit: r.unitInput.trim() ? r.unitInput.trim() : null,
          remarks: r.remarksInput.trim() ? r.remarksInput.trim() : null,
          depositPhp: parseOptionalInt(r.depositInput),
          durationMinutes: r.durationMinutes,
          isBookable: r.bookableEffective === r.baseIsBookable ? null : r.bookableEffective,
        })),
      );
      onClose();
    } catch (err: unknown) {
      setMessage((err as Error).message || 'Could not save clinic pricing.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {clinic && (
        <motion.div
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !saving && onClose()}
        >
          <motion.form
            data-lenis-prevent
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 36, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-2xl sm:rounded-3xl"
          >
            {/* Pinned Header + Filters */}
            <div className="shrink-0 space-y-3 border-b border-[#ece5f5] px-5 pt-5 pb-3.5 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6b3fa0]">
                    Services &amp; Pricing ({offeredCount}/{rows.length} offered)
                  </p>
                  <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824] sm:text-3xl">
                    {clinic.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#675f73]">
                    Toggle only the treatments offered here and customize min/max prices, units, remarks, and online deposits.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
                  aria-label="Close pricing modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8098]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search services..."
                    className="min-h-[36px] w-full rounded-full border border-[#e2d9ef] bg-[#faf7fc] pr-3 pl-8 text-xs focus:border-[#6b3fa0] focus:outline-none"
                  />
                </div>
                <label
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e2d9ef] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4f475b] ${
                    selectAllDisabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                  }`}
                >
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allVisibleOffered}
                    disabled={selectAllDisabled}
                    onChange={handleToggleAllVisible}
                    className="h-3.5 w-3.5 accent-[#6b3fa0] disabled:cursor-not-allowed"
                  />
                  Select all ({filteredRows.length})
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#e2d9ef] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4f475b]">
                  <input
                    type="checkbox"
                    checked={offeredOnly}
                    onChange={(e) => setOfferedOnly(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#6b3fa0]"
                  />
                  Offered only
                </label>
              </div>

              {categories.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {['All', ...categories].map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`inline-flex min-h-[30px] shrink-0 items-center rounded-full px-2.5 text-[10px] font-semibold transition ${
                          active
                            ? 'bg-[#6b3fa0] text-white'
                            : 'border border-[#e2d9ef] bg-white text-[#524861] hover:bg-[#f1ebf8]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div
              data-lenis-prevent
              className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#655d73]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6b3fa0]" /> Loading services...
                </div>
              ) : filteredRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#766d84]">
                  No services match your current filter.
                </p>
              ) : (
                filteredRows.map((r) => (
                  <div
                    key={r.serviceId}
                    className={`rounded-2xl border p-3.5 transition ${
                      r.isAvailable
                        ? 'border-[#d9c8ee] bg-white'
                        : 'border-[#eee8f5] bg-[#f8f5fb] opacity-80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#efe7f9] px-2 py-0.5 text-[10px] font-semibold text-[#603890]">
                            {r.serviceCategory || 'General'}
                          </span>
                          {!r.serviceIsActive && (
                            <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                              Hidden globally
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#1a1621]">
                          {r.serviceName}
                        </p>
                        <p className="text-[11px] text-[#766d84]">
                          {r.baseDurationMinutes} min · Base{' '}
                          {formatPriceRange(r.basePricePhp, r.basePriceMaxPhp)}
                          {r.basePriceUnit ? ` (${r.basePriceUnit})` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#4f475b]">
                          <input
                            type="checkbox"
                            checked={r.isAvailable}
                            onChange={(e) => updateRow(r.serviceId, { isAvailable: e.target.checked })}
                            className="h-4 w-4 accent-[#6b3fa0]"
                          />
                          Offered
                        </label>
                        {r.isAvailable && (
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-[#655d73]">
                            <input
                              type="checkbox"
                              checked={r.bookableEffective}
                              onChange={(e) =>
                                updateRow(r.serviceId, { bookableEffective: e.target.checked })
                              }
                              className="h-3.5 w-3.5 accent-[#6b3fa0]"
                            />
                            Bookable
                          </label>
                        )}
                      </div>
                    </div>

                    {r.isAvailable && (
                      <div className="mt-3 space-y-2.5">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-[#5b5267]">
                              Price / Min (PHP)
                            </label>
                            <input
                              type="number"
                              min={0}
                              inputMode="numeric"
                              value={r.priceInput}
                              onChange={(e) => updateRow(r.serviceId, { priceInput: e.target.value })}
                              placeholder={r.basePricePhp > 0 ? String(r.basePricePhp) : 'Min'}
                              className="mt-1 min-h-[38px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs focus:border-[#6b3fa0] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#5b5267]">
                              Max (optional)
                            </label>
                            <input
                              type="number"
                              min={0}
                              inputMode="numeric"
                              value={r.priceMaxInput}
                              onChange={(e) =>
                                updateRow(r.serviceId, { priceMaxInput: e.target.value })
                              }
                              placeholder={r.basePriceMaxPhp ? String(r.basePriceMaxPhp) : '—'}
                              className="mt-1 min-h-[38px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs focus:border-[#6b3fa0] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#5b5267]">
                              Deposit (PHP)
                            </label>
                            <input
                              type="number"
                              min={0}
                              inputMode="numeric"
                              value={r.depositInput}
                              onChange={(e) =>
                                updateRow(r.serviceId, { depositInput: e.target.value })
                              }
                              placeholder={String(r.baseDepositPhp)}
                              className="mt-1 min-h-[38px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs focus:border-[#6b3fa0] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-[#5b5267]">
                              Unit / Basis
                            </label>
                            <input
                              type="text"
                              value={r.unitInput}
                              onChange={(e) => updateRow(r.serviceId, { unitInput: e.target.value })}
                              placeholder={r.basePriceUnit || 'e.g. per arch, per surface'}
                              className="mt-1 min-h-[38px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs focus:border-[#6b3fa0] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#5b5267]">
                              Remarks
                            </label>
                            <input
                              type="text"
                              value={r.remarksInput}
                              onChange={(e) =>
                                updateRow(r.serviceId, { remarksInput: e.target.value })
                              }
                              placeholder={r.baseRemarks || 'e.g. 8k DP (1500 monthly)'}
                              className="mt-1 min-h-[38px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs focus:border-[#6b3fa0] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}

              {message && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{message}</p>
              )}
            </div>

            {/* Pinned Footer */}
            <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || loading}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <span>Save Pricing</span>
                )}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
