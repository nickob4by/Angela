import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ImagePlus, Loader2, MapPin, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { Clinic } from '../../types';
import { ClinicServicesModal } from './ClinicServicesModal';
import { ConfirmModal } from './ConfirmModal';

const EMPTY_FORM = {
  name: '',
  address: '',
  phone: '',
  mapUrl: '',
  paymentInstructions: '',
  isActive: true,
  sortOrder: 0,
};

export function ClinicsPanel({
  clinics,
  onChanged,
}: {
  clinics: Clinic[];
  onChanged: () => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pendingQrFile, setPendingQrFile] = useState<File | null>(null);
  const [pendingQrPreview, setPendingQrPreview] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pricingClinic, setPricingClinic] = useState<Clinic | null>(null);
  const [pendingDeleteClinic, setPendingDeleteClinic] = useState<Clinic | null>(null);
  const [confirmQrRemove, setConfirmQrRemove] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const editingClinic = editingId ? clinics.find((c) => c.id === editingId) ?? null : null;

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

  useEffect(() => {
    return () => {
      if (pendingQrPreview) URL.revokeObjectURL(pendingQrPreview);
    };
  }, [pendingQrPreview]);

  function clearPendingQr() {
    if (pendingQrPreview) URL.revokeObjectURL(pendingQrPreview);
    setPendingQrFile(null);
    setPendingQrPreview('');
  }

  function handleFormQrPick(file: File | null) {
    clearPendingQr();
    if (!file) return;
    setPendingQrFile(file);
    setPendingQrPreview(URL.createObjectURL(file));
  }

  function openAddModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    clearPendingQr();
    setMessage('');
    setModalOpen(true);
  }

  function openEditModal(clinic: Clinic) {
    setEditingId(clinic.id);
    setForm({
      name: clinic.name,
      address: clinic.address,
      phone: clinic.phone,
      mapUrl: clinic.mapUrl,
      paymentInstructions: clinic.paymentInstructions,
      isActive: clinic.isActive,
      sortOrder: clinic.sortOrder,
    });
    clearPendingQr();
    setMessage('');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving || qrBusy) return;
    setModalOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    clearPendingQr();
  }

  async function handleQrRemove(clinicId: string) {
    setQrBusy(true);
    setDeleteError('');
    setMessage('');
    try {
      await api.deleteClinicQr(clinicId);
      setMessage('QR code removed.');
      setConfirmQrRemove(false);
      await onChanged();
    } catch (err: unknown) {
      setDeleteError((err as Error).message || 'Could not remove QR code.');
    } finally {
      setQrBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      let targetId = editingId;
      if (editingId) {
        await api.updateClinic(editingId, form);
      } else {
        const created = await api.createClinic(form);
        targetId = created.id;
      }
      if (targetId && pendingQrFile) {
        await api.uploadClinicQr(targetId, pendingQrFile);
      }
      await onChanged();
      setModalOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      clearPendingQr();
    } catch (err: unknown) {
      setMessage((err as Error).message || 'Could not save clinic.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeleting(true);
    setDeleteError('');
    try {
      await api.deleteClinic(id);
      if (editingId === id) closeModal();
      setPendingDeleteClinic(null);
      await onChanged();
    } catch (err: unknown) {
      setDeleteError((err as Error).message || 'Could not delete clinic.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1a1621] sm:text-3xl">
            Clinic Locations
          </h2>
          <p className="text-xs text-[#675f73]">
            Tap edit on any clinic to update details or upload its GCash QR code.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#6b3fa0] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#5c348c] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Clinic</span>
        </button>
      </div>

      {/* Clean Clinic Cards Only */}
      <div className="grid gap-3 sm:grid-cols-2">
        {clinics.map((clinic) => (
          <div
            key={clinic.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-display text-2xl font-semibold leading-tight text-[#1a1621]">
                  {clinic.name}
                </h4>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    clinic.isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {clinic.isActive ? 'Active' : 'Hidden'}
                </span>
              </div>
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#595066]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7c4fb8]" />
                <span>{clinic.address}</span>
              </p>
              {clinic.phone && <p className="mt-1 text-xs text-[#6c637a]">{clinic.phone}</p>}
              <button
                type="button"
                onClick={() => setPricingClinic(clinic)}
                className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#dfd5ee] bg-[#faf7fc] px-3 text-[11px] font-semibold text-[#6b3fa0] transition hover:border-[#6b3fa0] hover:bg-[#f1ebf8]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Services &amp; Pricing
              </button>
            </div>

            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => openEditModal(clinic)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6def2] text-[#482770] hover:bg-[#f1ebf8]"
                aria-label="Edit clinic"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setPendingDeleteClinic(clinic);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50"
                aria-label="Remove clinic"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Clinic Pop-up Modal (matches Booking Modal) */}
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
                    Clinic Settings
                  </p>
                  <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824] sm:text-3xl">
                    {editingId ? 'Edit Clinic Location' : 'Add Clinic Location'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={saving || qrBusy}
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
                  <label className="block text-xs font-semibold text-[#4f475b]">Clinic Name *</label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Matina Smile Studio"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">Address *</label>
                  <input
                    required
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Building, street, city"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#4f475b]">Phone</label>
                    <input
                      type="text"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+63 917..."
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4f475b]">Display Order</label>
                    <input
                      type="number"
                      value={form.sortOrder}
                      onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Google Maps Link (optional)
                  </label>
                  <input
                    type="url"
                    value={form.mapUrl}
                    onChange={(e) => setForm({ ...form, mapUrl: e.target.value })}
                    placeholder="https://maps.google.com/..."
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm focus:border-[#6b3fa0] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] leading-relaxed text-[#756c82]">
                    To show the red pin on the embedded map, paste the full Google Maps URL from your browser address bar (containing <code>@lat,lng</code>). Short links (<code>maps.app.goo.gl</code>) work for the button only.
                  </p>
                </div>

                {/* GCash / Payment QR Code Upload */}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-[#4f475b]">
                    GCash / Payment QR Code
                  </p>
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#e3d9f0] bg-[#faf7fc] p-3">
                    {pendingQrPreview ? (
                      <img
                        src={pendingQrPreview}
                        alt="Selected QR preview"
                        className="h-20 w-20 rounded-xl border border-[#e3d9f0] bg-white object-contain p-1"
                      />
                    ) : editingClinic?.qrCodeKey ? (
                      <img
                        src={`/api/clinics/${encodeURIComponent(editingClinic.id)}/qr?v=${encodeURIComponent(editingClinic.qrCodeKey)}`}
                        alt={`${editingClinic.name} GCash QR`}
                        className="h-20 w-20 rounded-xl border border-[#e3d9f0] bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-[#d4c7ea] bg-white text-[10px] font-semibold text-[#8a8098]">
                        No QR yet
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11px] leading-relaxed text-[#675f73]">
                        Upload JPG, PNG, or WebP. Patients scan it inside Step 3.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#6b3fa0] px-3.5 text-[11px] font-semibold text-white hover:bg-[#5c348c]">
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>
                            {pendingQrPreview || editingClinic?.qrCodeKey ? 'Change QR' : 'Upload QR'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              handleFormQrPick(e.target.files?.[0] ?? null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {pendingQrPreview ? (
                          <button
                            type="button"
                            onClick={clearPendingQr}
                            className="inline-flex min-h-[36px] items-center rounded-full border border-[#ddd3eb] bg-white px-3 text-[11px] font-semibold text-[#4f475b]"
                          >
                            Clear
                          </button>
                        ) : editingClinic?.qrCodeKey ? (
                          <button
                            type="button"
                            disabled={qrBusy}
                            onClick={() => {
                              setDeleteError('');
                              setConfirmQrRemove(true);
                            }}
                            className="inline-flex min-h-[36px] items-center rounded-full border border-rose-200 px-3 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            {qrBusy ? 'Removing...' : 'Remove'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm text-[#3c3349]">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 accent-[#6b3fa0]"
                  />
                  Active & visible to patients
                </label>

                {message && (
                  <p className="rounded-xl bg-[#f1ebf8] px-3 py-2 text-xs text-[#482770]">{message}</p>
                )}
              </div>

              {/* Pinned Footer */}
              <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
                <button
                  type="button"
                  disabled={saving || qrBusy}
                  onClick={closeModal}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || qrBusy}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    <span>{editingId ? 'Save Changes' : 'Add Clinic'}</span>
                  )}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      <ClinicServicesModal clinic={pricingClinic} onClose={() => setPricingClinic(null)} />
      <ConfirmModal
        open={Boolean(pendingDeleteClinic)}
        title="Delete Clinic?"
        message={
          pendingDeleteClinic
            ? `Are you sure you want to delete "${pendingDeleteClinic.name}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Clinic"
        busy={deleting}
        error={deleteError}
        onConfirm={() => {
          if (pendingDeleteClinic) void handleDelete(pendingDeleteClinic.id);
        }}
        onCancel={() => {
          setPendingDeleteClinic(null);
          setDeleteError('');
        }}
      />
      <ConfirmModal
        open={confirmQrRemove && Boolean(editingClinic)}
        title="Remove QR Code?"
        message={
          editingClinic
            ? `Are you sure you want to remove the saved payment QR code for "${editingClinic.name}"?`
            : ''
        }
        confirmLabel="Remove QR"
        busyLabel="Removing..."
        busy={qrBusy}
        error={deleteError}
        onConfirm={() => {
          if (editingClinic) void handleQrRemove(editingClinic.id);
        }}
        onCancel={() => {
          setConfirmQrRemove(false);
          setDeleteError('');
        }}
      />
    </div>
  );
}
