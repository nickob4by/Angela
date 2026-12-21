import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarOff, Loader2, MapPin, Plus, Save, Trash2, X } from 'lucide-react';
import { FULL_DAY_NAMES } from '../../config/clinic';
import { api } from '../../lib/api';
import type { AvailabilityRule, BlockedDate, Clinic } from '../../types';
import { ConfirmModal } from './ConfirmModal';

export function SchedulePanel({ clinics }: { clinics: Clinic[] }) {
  const [selectedClinicId, setSelectedClinicId] = useState<string>('');
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Block date pop-up modal state
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockClinicId, setBlockClinicId] = useState<string>('all');
  const [blockDate, setBlockDate] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [addingBlock, setAddingBlock] = useState(false);
  const [pendingDeleteBlock, setPendingDeleteBlock] = useState<BlockedDate | null>(null);
  const [deletingBlock, setDeletingBlock] = useState(false);
  const [deleteBlockError, setDeleteBlockError] = useState('');

  useEffect(() => {
    if (!selectedClinicId && clinics.length > 0) {
      setSelectedClinicId(clinics[0].id);
    }
  }, [clinics, selectedClinicId]);

  useEffect(() => {
    if (!selectedClinicId) return;
    api.getAvailabilityRules(selectedClinicId).then((r) => setRules(r.rules));
  }, [selectedClinicId]);

  async function loadBlocked() {
    const res = await api.getBlockedDates();
    setBlockedDates(res.blockedDates);
  }

  useEffect(() => {
    loadBlocked();
  }, []);

  useEffect(() => {
    if (!blockModalOpen) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [blockModalOpen]);

  function updateRule(dayOfWeek: number, patch: Partial<AvailabilityRule>) {
    setRules((prev) =>
      prev.map((r) => (r.dayOfWeek === dayOfWeek ? { ...r, ...patch } : r)),
    );
  }

  async function handleSaveRules() {
    if (!selectedClinicId) return;
    setSaving(true);
    setFeedback('');
    try {
      await api.saveAvailabilityRules(selectedClinicId, rules);
      setFeedback('Weekly clinic hours saved.');
    } catch (err: unknown) {
      setFeedback((err as Error).message || 'Could not save hours.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddBlock(e: FormEvent) {
    e.preventDefault();
    if (!blockDate) return;
    setAddingBlock(true);
    try {
      await api.addBlockedDate({
        clinicId: blockClinicId === 'all' ? null : blockClinicId,
        date: blockDate,
        reason: blockReason.trim() || 'Blocked',
        startTime: blockStart || null,
        endTime: blockEnd || null,
      });
      setBlockDate('');
      setBlockReason('');
      setBlockStart('');
      setBlockEnd('');
      setBlockModalOpen(false);
      await loadBlocked();
    } finally {
      setAddingBlock(false);
    }
  }

  async function handleDeleteBlock(id: string) {
    setDeletingBlock(true);
    setDeleteBlockError('');
    try {
      await api.deleteBlockedDate(id);
      setPendingDeleteBlock(null);
      await loadBlocked();
    } catch (err: unknown) {
      setDeleteBlockError((err as Error).message || 'Could not remove blocked date.');
    } finally {
      setDeletingBlock(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Block Date trigger */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1a1621] sm:text-3xl">
            Clinic Schedules
          </h2>
          <p className="text-xs text-[#675f73]">
            Toggle open days for each clinic or block days off.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBlockModalOpen(true)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#6b3fa0] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#5c348c] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Block Date</span>
        </button>
      </div>

      {/* Single-Row Segmented Clinic Switcher */}
      <div
        className={`rounded-full bg-[#ece3f6]/80 p-1 ${
          clinics.length <= 2 ? 'grid max-w-md grid-cols-2 gap-1' : 'flex gap-1 overflow-x-auto'
        }`}
      >
        {clinics.map((clinic) => {
          const active = clinic.id === selectedClinicId;
          return (
            <button
              key={clinic.id}
              type="button"
              onClick={() => {
                setSelectedClinicId(clinic.id);
                setFeedback('');
              }}
              className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                clinics.length > 2 ? 'shrink-0 whitespace-nowrap' : ''
              } ${
                active
                  ? 'bg-[#6b3fa0] text-white shadow-xs'
                  : 'text-[#4f475b] hover:text-[#6b3fa0]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{clinic.name}</span>
            </button>
          );
        })}
      </div>

      {/* Weekly Clinic Hours Card */}
      <div className="rounded-3xl border border-[#e6def2] bg-white p-5 shadow-xs sm:p-6">
        <div className="space-y-2.5">
          {rules.map((rule) => (
            <div
              key={rule.dayOfWeek}
              className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-3 transition ${
                rule.isOpen
                  ? 'border-[#e6def2] bg-[#faf7fc]'
                  : 'border-[#f0ebf7] bg-[#f8f6fa]/70'
              }`}
            >
              <div className="flex min-w-[132px] items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.isOpen}
                  aria-label={`Toggle ${FULL_DAY_NAMES[rule.dayOfWeek]}`}
                  onClick={() => updateRule(rule.dayOfWeek, { isOpen: !rule.isOpen })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    rule.isOpen ? 'bg-[#6b3fa0]' : 'bg-[#d5cde0]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      rule.isOpen ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span
                  className={`text-sm font-semibold ${
                    rule.isOpen ? 'text-[#1c1824]' : 'text-[#8a8098]'
                  }`}
                >
                  {FULL_DAY_NAMES[rule.dayOfWeek]}
                </span>
              </div>

              {rule.isOpen ? (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <input
                    type="time"
                    value={rule.startTime}
                    onChange={(e) => updateRule(rule.dayOfWeek, { startTime: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-[#ddd3eb] bg-white px-2.5 font-medium"
                  />
                  <span className="text-[#7a7188]">to</span>
                  <input
                    type="time"
                    value={rule.endTime}
                    onChange={(e) => updateRule(rule.dayOfWeek, { endTime: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-[#ddd3eb] bg-white px-2.5 font-medium"
                  />
                  <select
                    value={rule.slotIntervalMinutes}
                    onChange={(e) =>
                      updateRule(rule.dayOfWeek, { slotIntervalMinutes: Number(e.target.value) })
                    }
                    className="min-h-[38px] rounded-xl border border-[#ddd3eb] bg-white px-2.5 font-medium"
                  >
                    <option value={15}>15m</option>
                    <option value={30}>30m</option>
                    <option value={45}>45m</option>
                    <option value={60}>60m</option>
                    <option value={90}>90m</option>
                  </select>
                </div>
              ) : (
                <span className="text-xs font-medium text-[#968ca5]">Closed</span>
              )}
            </div>
          ))}
        </div>

        {feedback && (
          <p className="mt-3 rounded-xl bg-[#f1ebf8] px-3.5 py-2 text-xs font-medium text-[#482770]">
            {feedback}
          </p>
        )}

        <button
          type="button"
          onClick={handleSaveRules}
          disabled={saving}
          className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[#5c348c] sm:w-auto"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Clinic Hours
        </button>
      </div>

      {/* Upcoming Blocked Dates */}
      <div className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.15em] text-[#6b3fa0]">
          <CalendarOff className="h-3.5 w-3.5" />
          Blocked Dates & Breaks
        </h3>
        {blockedDates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#ddd3eb] bg-white p-6 text-center text-xs text-[#766d84]">
            No blocked dates yet. Tap <strong>+ Block Date</strong> to add a day off or holiday.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {blockedDates.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[#e6def2] bg-white px-4 py-3 text-xs shadow-xs"
              >
                <div>
                  <p className="font-semibold text-[#1a1621]">
                    {b.date} · {b.clinicName}
                  </p>
                  <p className="text-[#675f73]">
                    {b.startTime && b.endTime ? `${b.startTime}–${b.endTime}` : 'Full day'} · {b.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteBlockError('');
                    setPendingDeleteBlock(b);
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50"
                  aria-label="Remove block"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Block Date Pop-up Modal (matches Clinics & Services) */}
      <AnimatePresence>
        {blockModalOpen && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none bg-[#14101b]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => !addingBlock && setBlockModalOpen(false)}
          >
            <motion.form
              data-lenis-prevent
              initial={{ y: 36, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleAddBlock}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-[#1c1824] shadow-2xl sm:max-w-md sm:rounded-3xl"
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ece5f5] px-5 pt-5 pb-3.5 sm:px-6">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6b3fa0]">
                    Schedule Exception
                  </p>
                  <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#1c1824]">
                    Block Date or Hours
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={addingBlock}
                  onClick={() => setBlockModalOpen(false)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6def2] text-[#4f475b] hover:bg-[#f2ecf9]"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div
                data-lenis-prevent
                className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">Applies To</label>
                  <select
                    value={blockClinicId}
                    onChange={(e) => setBlockClinicId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm"
                  >
                    <option value="all">All Clinics (day off / holiday)</option>
                    {clinics.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} only
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">Date *</label>
                  <input
                    required
                    type="date"
                    value={blockDate}
                    onChange={(e) => setBlockDate(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">
                    Time Window (optional)
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={blockStart}
                      onChange={(e) => setBlockStart(e.target.value)}
                      className="min-h-[42px] rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs"
                    />
                    <input
                      type="time"
                      value={blockEnd}
                      onChange={(e) => setBlockEnd(e.target.value)}
                      className="min-h-[42px] rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-2.5 text-xs"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#756c82]">
                    Leave blank to block the whole day.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4f475b]">Reason</label>
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="e.g. Conference, Lunch break, Holiday"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#ddd3eb] bg-[#faf7fc] px-3 text-sm"
                  />
                </div>
              </div>

              <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[#ece5f5] bg-white px-5 pt-3 pb-4 sm:px-6 sm:pb-5">
                <button
                  type="button"
                  disabled={addingBlock}
                  onClick={() => setBlockModalOpen(false)}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full border border-[#ddd3eb] px-5 text-xs font-semibold text-[#4f475b] hover:bg-[#f2ecf9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingBlock}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-5 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 hover:bg-[#5c348c] disabled:opacity-60"
                >
                  {addingBlock ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Blocking...
                    </>
                  ) : (
                    <span>Add Block</span>
                  )}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      <ConfirmModal
        open={Boolean(pendingDeleteBlock)}
        title="Remove Blocked Date?"
        message={
          pendingDeleteBlock
            ? `Are you sure you want to remove the block for ${pendingDeleteBlock.date} (${pendingDeleteBlock.clinicName}${pendingDeleteBlock.reason ? ` — ${pendingDeleteBlock.reason}` : ''})?`
            : ''
        }
        confirmLabel="Remove Block"
        busyLabel="Removing..."
        busy={deletingBlock}
        error={deleteBlockError}
        onConfirm={() => {
          if (pendingDeleteBlock) void handleDeleteBlock(pendingDeleteBlock.id);
        }}
        onCancel={() => {
          setPendingDeleteBlock(null);
          setDeleteBlockError('');
        }}
      />
    </div>
  );
}
