import { useEffect, useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function MobileBookBar({ onOpenBooking }: { onOpenBooking?: () => void }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const bookingEl = document.getElementById('booking');
      const pastHero = window.scrollY > 360;
      let bookingInView = false;
      if (bookingEl) {
        const rect = bookingEl.getBoundingClientRect();
        bookingInView = rect.top < window.innerHeight * 0.78 && rect.bottom > 100;
      }
      setVisible(pastHero && !bookingInView);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pb-safe fixed inset-x-0 bottom-0 z-40 px-4 md:hidden"
        >
          <button
            type="button"
            onClick={() => onOpenBooking?.()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-6 text-sm font-semibold text-white shadow-xl shadow-[#1a1621]/35 active:scale-[0.98]"
          >
            <CalendarCheck2 className="h-4 w-4" />
            <span>Check Schedule & Book</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
