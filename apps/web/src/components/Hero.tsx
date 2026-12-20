import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from 'motion/react';
import { ArrowDownRight } from 'lucide-react';
import { CLINIC_BRAND } from '../config/clinic';

gsap.registerPlugin(ScrollTrigger);

export function Hero({
  clinicCount,
  onOpenBooking,
}: {
  clinicCount: number;
  onOpenBooking?: () => void;
}) {
  const heroRef = useRef<HTMLElement>(null);
  const archRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !heroRef.current || !archRef.current) return;

    const ctx = gsap.context(() => {
      gsap.to(archRef.current, {
        yPercent: 6,
        ease: 'none',
        scrollTrigger: {
          trigger: heroRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    }, heroRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="top"
      ref={heroRef}
      className="relative overflow-hidden bg-[#faf7fc] pt-6 pb-14 text-[#1c1824] sm:pt-8 sm:pb-20 lg:min-h-[82vh] lg:pt-6"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-12 lg:gap-8">
        {/* Left: Bold Editorial Headline matching reference composition */}
        <div className="order-2 text-center lg:order-1 lg:col-span-6 lg:text-left">
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="text-[2.65rem] leading-[1.08] font-extrabold tracking-tight text-[#231e2c] sm:text-6xl lg:text-[4.15rem]"
          >
            Modern Dental
            <br />
            Care for a Brighter{' '}
            <span className="relative inline-block text-[#7c4fb8]">
              Smile
              <svg
                aria-hidden="true"
                viewBox="0 0 180 18"
                className="pointer-events-none absolute -bottom-2 left-0 w-full text-[#9f75d4]"
                fill="none"
              >
                <path
                  d="M3 13C48 4 128 3 177 9"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.14 }}
            className="mx-auto mt-6 max-w-md text-[15px] leading-relaxed text-[#655d73] sm:text-base lg:mx-0"
          >
            {CLINIC_BRAND.fullTitle} — {CLINIC_BRAND.degree}, {CLINIC_BRAND.almaMater}. Check open schedules
            {clinicCount > 0 ? ` across ${clinicCount} clinic locations` : ''} and reserve your visit right from your phone.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.24 }}
            className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start"
          >
            <button
              type="button"
              onClick={() => onOpenBooking?.()}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#6b3fa0] px-8 text-sm font-bold text-white shadow-lg shadow-[#6b3fa0]/25 transition hover:bg-[#5c348c] active:scale-[0.98]"
            >
              <span>Book Appointment</span>
              <ArrowDownRight className="h-4 w-4" />
            </button>
            <a
              href="#services"
              className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-white px-7 text-sm font-semibold text-[#3f354e] shadow-xs ring-1 ring-[#e2d7f0] transition hover:bg-[#f3edf9]"
            >
              Explore Services
            </a>
          </motion.div>
        </div>

        {/* Right: Soft Lavender Rounded-Bottom Arch Panel with Larger Seamlessly Blended Portrait */}
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="order-1 mx-auto w-full max-w-[360px] sm:max-w-[430px] lg:order-2 lg:col-span-6 lg:max-w-[520px]"
        >
          <div
            ref={archRef}
            className="relative overflow-hidden rounded-b-[999px] rounded-t-[28px] bg-[#ece3f6] shadow-xs lg:-mt-12 lg:rounded-t-none"
          >
            <img
              src={CLINIC_BRAND.portraitSrc}
              alt={`${CLINIC_BRAND.fullTitle}, Dentist`}
              className="mx-auto block aspect-[4/5] w-full scale-[1.22] object-cover object-[50%_42%]"
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
