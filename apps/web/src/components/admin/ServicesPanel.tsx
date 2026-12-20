import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatPhp } from '../../config/clinic';
import { api } from '../../lib/api';
import type { Service } from '../../types';

const EMPTY_SERVICE = {
  name: '',
  description: '',
  durationMinutes: 60,
  pricePhp: 1500,
  depositPhp: 500,
  isActive: true,
  sortOrder: 0,
};

export function ServicesPanel({
  services,
  onChanged,
}: {
  services: Service[];
  onChanged: () => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_SERVICE);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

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

  function openAddModal() {
    setEditingId(null);
    setForm(EMPTY_SERVICE);
    setMessage('');
    setModalOpen(true);
  }

  function openEditModal(s: Service) {
    setEditingId(s.id);
    setForm({
      name: s.name,
      description: s.description,
      durationMinutes: s.durationMinutes,
      pricePhp: s.pricePhp,
      depositPhp: s.depositPhp,
      isActive: s.isActive,
      sortOrder: s.sortOrder,
    });
    setMessage('');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setEditingId(null);
    setForm(EMPTY_SERVICE);
    setMessage('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      if (editingId) await api.updateService(editingId, form);
      else await api.createService(form);
      await onChanged();
      setModalOpen(false);
      setEditingId(null);
      setForm(EMPTY_SERVICE);
    } catch (err: unknown) {
      setMessage((err as Error).message || 'Could not save service.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await api.deleteService(id);
    if (editingId === id) closeModal();
    await onChanged();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1a1621] sm:text-3xl">
            Dental Services
          </h2>
          <p className="text-xs text-[#675f73]">
            Tap edit on any service to update pricing, deposit, or description.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#6b3fa0] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#5c348c] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Service</span>
        </button>
      </div>

      {/* Clean Service Cards Only */}
      <div className="grid gap-3 sm:grid-cols-2">
        {services.map((s) => (
          <div
            key={s.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-display text-xl font-semibold leading-tight text-[#1a1621]">
                  {s.name}
                </h4>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    s.isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {s.isActive ? 'Active' : 'Hidden'}
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-[#6b3fa0]">
                {formatPhp(s.pricePhp)} · Deposit {formatPhp(s.depositPhp)}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-[#675f73]">{s.description}</p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#8a8098]">
                <Clock className="h-3 w-3" /> {s.durationMinutes} min
              </p>
            </div>

            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => openEditModal(s)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6def2] text-[#482770] hover:bg-[#f1ebf8]"
                aria-label="Edit service"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(s.id)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50"
                aria-label="Remove service"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Service Pop-up Modal (matches Clinics & Booking Modals) */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={closeModal}
          >
            <motion.form
              data-lenis-prevent
              initial={{ y: 36, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleSubmit}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-lg sm:rounded-3xl"
            >
              {/* Pinned Header */}
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ece5f5] px-5 pt-5 pb-3.5 sm:px-6">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6b3fa0]">
                    Service Settings
                  </p>
                  <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824] sm:text-3xl">
                    {editingId ? 'Edit Service' : 'Add Service'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div
                data-lenis-prevent
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Service Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Oral Prophylaxis (Cleaning)"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Brief patient-friendly description"
                    className="mt-1 w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] p-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4f475b]">
                      Price (PHP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.pricePhp}
                      onChange={(e) => setForm({ ...form, pricePhp: Number(e.target.value) })}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4f475b]">
                      Deposit (PHP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.depositPhp}
                      onChange={(e) => setForm({ ...form, depositPhp: Number(e.target.value) })}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4f475b]">
                      Minutes
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={form.durationMinutes}
                      onChange={(e) =>
                        setForm({ ...form, durationMinutes: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm text-[#3c3349]">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 accent-[#6b3fa0]"
                  />
                  Active & bookable
                </label>

                {message && (
                  <p className="rounded-xl bg-[#f1ebf8] px-3 py-2 text-xs text-[#482770]">{message}</p>
                )}
              </div>

              {/* Pinned Footer */}
              <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    <span>{editingId ? 'Save Changes' : 'Add Service'}</span>
                  )}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
