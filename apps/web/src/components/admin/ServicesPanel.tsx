import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { SERVICE_CATEGORIES } from '../../config/clinic';
import { api } from '../../lib/api';
import type { Service } from '../../types';
import { ConfirmModal } from './ConfirmModal';

const EMPTY_SERVICE = {
  category: 'General',
  name: '',
  description: '',
  durationMinutes: 60,
  pricePhp: 0,
  priceMaxPhp: null as number | null,
  priceUnit: '',
  remarks: '',
  depositPhp: 0,
  isBookable: true,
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
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeleteService, setPendingDeleteService] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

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

  const categories = useMemo(() => {
    const present = new Set(services.map((s) => s.category || 'General'));
    const ordered: string[] = [];
    for (const c of SERVICE_CATEGORIES) {
      if (present.has(c)) ordered.push(c);
    }
    for (const c of present) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered;
  }, [services]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((s) => {
      const cat = s.category || 'General';
      if (categoryFilter !== 'All' && cat !== categoryFilter) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          cat.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [services, categoryFilter, searchQuery]);

  function openAddModal() {
    setEditingId(null);
    setForm({
      ...EMPTY_SERVICE,
      category: categoryFilter !== 'All' ? categoryFilter : 'General',
    });
    setMessage('');
    setModalOpen(true);
  }

  function openEditModal(s: Service) {
    setEditingId(s.id);
    setForm({
      category: s.category || 'General',
      name: s.name,
      description: s.description,
      durationMinutes: s.durationMinutes,
      pricePhp: s.pricePhp,
      priceMaxPhp: s.priceMaxPhp ?? null,
      priceUnit: s.priceUnit ?? '',
      remarks: s.remarks ?? '',
      depositPhp: s.depositPhp,
      isBookable: s.isBookable !== false,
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
    setDeleting(true);
    setDeleteError('');
    try {
      await api.deleteService(id);
      if (editingId === id) closeModal();
      setPendingDeleteService(null);
      await onChanged();
    } catch (err: unknown) {
      setDeleteError((err as Error).message || 'Could not delete service.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1a1621] sm:text-3xl">
            Dental Services
          </h2>
          <p className="text-xs text-[#675f73]">
            Manage the master catalog ({services.length} items). Enable services &amp; set prices inside Clinics → Services &amp; Pricing.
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

      {/* Search & Category Filter */}
      <div className="space-y-2.5">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8a8098]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter services..."
            className="min-h-[40px] w-full rounded-full border border-[#e2d9ef] bg-white pr-4 pl-9 text-xs text-[#1c1824] focus:border-[#6b3fa0] focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {['All', ...categories].map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`inline-flex min-h-[34px] shrink-0 items-center rounded-full px-3 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#1a1621] text-white'
                    : 'border border-[#e2d9ef] bg-white text-[#524861] hover:bg-[#f1ebf8]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Service Cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        {filteredServices.map((s) => (
          <div
            key={s.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[#efe7f9] px-2 py-0.5 text-[10px] font-semibold text-[#603890]">
                  {s.category || 'General'}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    s.isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {s.isActive ? 'Active' : 'Hidden'}
                </span>
                {s.isBookable === false && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    Add-on only
                  </span>
                )}
              </div>
              <h4 className="mt-1.5 font-display text-xl font-semibold leading-tight text-[#1a1621]">
                {s.name}
              </h4>
              {s.description && (
                <p className="mt-1 line-clamp-2 text-xs text-[#675f73]">{s.description}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebf8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6b3fa0]">
                  <Clock className="h-3 w-3" /> {s.durationMinutes} min
                </span>
                {s.priceUnit && (
                  <span className="rounded-full bg-[#faf7fc] px-2 py-0.5 text-[10px] font-medium text-[#5b5267] ring-1 ring-[#e6def2]">
                    {s.priceUnit}
                  </span>
                )}
              </div>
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
                onClick={() => {
                  setDeleteError('');
                  setPendingDeleteService(s);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50"
                aria-label="Remove service"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Service Pop-up Modal */}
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

              <div
                data-lenis-prevent
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Category *
                  </label>
                  <input
                    required
                    type="text"
                    list="service-categories-list"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="e.g. General, Orthodontics, X-Ray"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                  <datalist id="service-categories-list">
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Service Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Oral Prophylaxis"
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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#4f475b]">
                      Duration (Minutes)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={form.durationMinutes}
                      onChange={(e) =>
                        setForm({ ...form, durationMinutes: Number(e.target.value) })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4f475b]">
                      Default Unit / Basis
                    </label>
                    <input
                      type="text"
                      value={form.priceUnit}
                      onChange={(e) => setForm({ ...form, priceUnit: e.target.value })}
                      placeholder="e.g. per arch, per surface"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Default Remarks
                  </label>
                  <input
                    type="text"
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    placeholder="e.g. case to case, 8k DP (1500 monthly)"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5 rounded-2xl bg-[#faf7fc] p-3.5 ring-1 ring-[#ece5f5]">
                  <label className="flex items-center gap-2 text-sm text-[#3c3349]">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="h-4 w-4 accent-[#6b3fa0]"
                    />
                    Active in catalog
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#3c3349]">
                    <input
                      type="checkbox"
                      checked={form.isBookable}
                      onChange={(e) => setForm({ ...form, isBookable: e.target.checked })}
                      className="h-4 w-4 accent-[#6b3fa0]"
                    />
                    Bookable online (uncheck for pricelist add-ons)
                  </label>
                </div>

                {message && (
                  <p className="rounded-xl bg-[#f1ebf8] px-3 py-2 text-xs text-[#482770]">{message}</p>
                )}
              </div>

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
      <ConfirmModal
        open={Boolean(pendingDeleteService)}
        title="Delete Service?"
        message={
          pendingDeleteService
            ? `Are you sure you want to delete "${pendingDeleteService.name}" (${pendingDeleteService.category || 'General'}) from the catalog? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Service"
        busy={deleting}
        error={deleteError}
        onConfirm={() => {
          if (pendingDeleteService) void handleDelete(pendingDeleteService.id);
        }}
        onCancel={() => {
          setPendingDeleteService(null);
          setDeleteError('');
        }}
      />
    </div>
  );
}
