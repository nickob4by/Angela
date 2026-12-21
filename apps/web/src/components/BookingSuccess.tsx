import { useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { formatPhp, formatPriceRange, formatTimeLabel } from '../config/clinic';
import { downloadBookingReceipt } from '../lib/receipt';
import type { BookingConfirmation } from '../types';

export function BookingSuccess({
  confirmation,
  onBookAnother,
}: {
  confirmation: BookingConfirmation;
  onBookAnother: () => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const items =
    confirmation.services && confirmation.services.length > 0 ? confirmation.services : null;

  async function handleDownloadReceipt() {
    setDownloading(true);
    setDownloadError('');
    try {
      await downloadBookingReceipt(confirmation);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2500);
    } catch (err: unknown) {
      setDownloadError((err as Error).message || 'Could not generate receipt. Please take a screenshot instead.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto max-w-xl py-2 text-center sm:py-4"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f1ebf8] text-[#603890]">
        <CheckCircle2 className="h-8 w-8" />
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#603890]">
        Slot Held · Pending Verification
      </p>
      <h3 className="mt-2 font-display text-3xl font-semibold text-[#1a1621] sm:text-4xl">
        Thank you, {confirmation.patientName.split(' ')[0]}!
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-[#5c5369]">
        Your selected time slot is now <strong>locked as Pending</strong> so no one else can book it while Dr. Gultiano reviews your proof of payment.
      </p>

      <div className="mt-6 rounded-2xl bg-[#faf8fc] p-5 text-left text-sm">
        <div className="flex items-center justify-between border-b border-[#e8e0f2] pb-3">
          <span className="text-[#6c637a]">Reference Code</span>
          <span className="font-mono text-base font-bold tracking-wider text-[#482770]">
            {confirmation.referenceCode}
          </span>
        </div>
        <div className="mt-3 space-y-3 text-[#2d2638]">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
            <div>
              <p className="font-semibold">{confirmation.clinicName}</p>
              <p className="text-xs text-[#6c637a]">{confirmation.clinicAddress}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {confirmation.appointmentDate} · {formatTimeLabel(confirmation.startTime)}
              </p>
              {confirmation.durationMinutes ? (
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#6c637a]">
                  <Clock className="h-3 w-3 text-[#7c4fb8]" />
                  {confirmation.durationMinutes} min estimated total
                </p>
              ) : null}
            </div>
          </div>

          {items ? (
            <div className="space-y-1.5 rounded-xl border border-[#e8e0f2] bg-white p-3 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#6b3fa0]">
                Booked Treatments ({items.length})
              </p>
              {items.map((item) => (
                <div key={item.serviceId} className="flex items-start justify-between gap-2">
                  <span className="text-[#1c1824]">
                    {item.serviceName}{' '}
                    <span className="text-[11px] text-[#7c728a]">({item.durationMinutes}m)</span>
                  </span>
                  <span className="shrink-0 font-semibold text-[#482770]">
                    {formatPriceRange(item.pricePhp, item.priceMaxPhp)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-[#ece5f5] pt-2 font-semibold text-[#1c1824]">
                <span>Reservation Deposit</span>
                <span className="text-[#6b3fa0]">{formatPhp(confirmation.depositPhp)}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6c637a]">
              {confirmation.serviceName} · Deposit {formatPhp(confirmation.depositPhp)}
            </p>
          )}
        </div>
      </div>

      {downloadError && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
          {downloadError}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadReceipt}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-6 text-sm font-bold text-white shadow-md shadow-[#6b3fa0]/20 transition hover:bg-[#5c348c] active:scale-[0.98] disabled:opacity-60"
        >
          {downloading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing Receipt...
            </>
          ) : downloaded ? (
            <>
              <Check className="h-4 w-4" />
              Receipt Downloaded
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Download Receipt
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onBookAnother}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#d6c9ea] px-6 text-sm font-semibold text-[#482770] transition hover:bg-[#f1ebf8]"
        >
          <RotateCcw className="h-4 w-4" />
          Book Another Visit
        </button>
      </div>
    </motion.div>
  );
}
