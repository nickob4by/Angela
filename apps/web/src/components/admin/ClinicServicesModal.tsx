import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';
import { formatPhp } from '../../config/clinic';
import { api } from '../../lib/api';
import type { Clinic, ClinicServiceConfig } from '../../types';

interface DraftRow extends ClinicServiceConfig {
  priceInput: string;
  depositInput: string;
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
    api
      .getAdminClinicServices(clinic.id)
      .then((res) => {
        setRows(
          res.services.map((s) => ({
            ...s,
            priceInput: s.pricePhp === null ? '' : String(s.pricePhp),
            depositInput: s.depositPhp === null ? '' : String(s.depositPhp),
          })),
        );
      })
      .catch((err: unknown) => {
        setMessage((err as Error).message || 'Could not load clinic services.');
      })
      .finally(() => setLoading(false));
  }, [clinic]);

  function updateRow(serviceId: string, patch: Partial<DraftRow>) {
    setRows((prev) => prev.map((r) => (r.serviceId === serviceId ? { ...r, ...patch } : r)));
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
          depositPhp: parseOptionalInt(r.depositInput),
          durationMinutes: r.durationMinutes,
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
            className="flex max-h-[85vh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-xl sm:rounded-3xl"
          >
            {/* Pinned Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ece5f5] px-5 pt-5 pb-3.5 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6b3fa0]">
                  Services &amp; Pricing
                </p>
                <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824] sm:text-3xl">
                  {clinic.name}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#675f73]">
                  Toggle treatments offered here and set this clinic&apos;s price and deposit.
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

            {/* Scrollable Body */}
            <div
              data-lenis-prevent
              className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-[#655d73]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#6b3fa0]" /> Loading services...
                </div>
              ) : rows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#766d84]">
                  No services found in the master catalog yet.
                </p>
              ) : (
                rows.map((r) => (
                  <div
                    key={r.serviceId}
                    className={`rounded-2xl border p-3.5 transition ${
                      r.isAvailable
                        ? 'border-[#e6def2] bg-white'
                        : 'border-[#eee8f5] bg-[#f8f5fb] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1a1621]">
                          {r.serviceName}
                          {!r.serviceIsActive && (
                            <span className="ml-2 rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                              Hidden globally
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#766d84]">
                          {r.baseDurationMinutes} min
                          {r.basePricePhp > 0 && ` · Existing default ${formatPhp(r.basePricePhp)}`}
                        </p>
                      </div>
                      <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#4f475b]">
                        <input
                          type="checkbox"
                          checked={r.isAvailable}
                          onChange={(e) => updateRow(r.serviceId, { isAvailable: e.target.checked })}
                          className="h-4 w-4 accent-[#6b3fa0]"
                        />
                        Offered
                      </label>
                    </div>

                    {r.isAvailable && (
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold text-[#5b5267]">
                            Price (PHP)
                          </label>
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={r.priceInput}
                            onChange={(e) => updateRow(r.serviceId, { priceInput: e.target.value })}
                            placeholder={r.basePricePhp > 0 ? String(r.basePricePhp) : 'Set price'}
                            className="mt-1 min-h-[40px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-xs focus:border-[#6b3fa0] focus:outline-none"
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
                            placeholder={r.baseDepositPhp > 0 ? String(r.baseDepositPhp) : 'Set deposit'}
                            className="mt-1 min-h-[40px] w-full min-w-0 rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-xs focus:border-[#6b3fa0] focus:outline-none"
                          />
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
