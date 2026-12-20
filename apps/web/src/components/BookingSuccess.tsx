import { motion } from 'motion/react';
import { CalendarCheck2, CheckCircle2, MapPin, RotateCcw } from 'lucide-react';
import { formatPhp, formatTimeLabel } from '../config/clinic';
import type { BookingConfirmation } from '../types';

export function BookingSuccess({
  confirmation,
  onBookAnother,
}: {
  confirmation: BookingConfirmation;
  onBookAnother: () => void;
}) {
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
        <div className="mt-3 space-y-2.5 text-[#2d2638]">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
            <div>
              <p className="font-semibold">{confirmation.clinicName}</p>
              <p className="text-xs text-[#6c637a]">{confirmation.clinicAddress}</p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
            <div>
              <p className="font-semibold">
                {confirmation.appointmentDate} · {formatTimeLabel(confirmation.startTime)}
              </p>
              <p className="text-xs text-[#6c637a]">
                {confirmation.serviceName} · Deposit {formatPhp(confirmation.depositPhp)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onBookAnother}
        className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#d6c9ea] px-6 text-sm font-semibold text-[#482770] transition hover:bg-[#f1ebf8]"
      >
        <RotateCcw className="h-4 w-4" />
        Book Another Visit
      </button>
    </motion.div>
  );
}
