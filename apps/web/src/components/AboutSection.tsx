import { motion } from 'motion/react';
import { Award, Clock, MapPin, Phone } from 'lucide-react';
import { CLINIC_BRAND, summarizeOpenDays } from '../config/clinic';
import type { Clinic } from '../types';

export function AboutSection({ clinics }: { clinics: Clinic[] }) {
  return (
    <section id="about" className="bg-[#faf8fc] px-5 py-16 text-[#1a1621] sm:px-6 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#603890]">
              Meet Your Dentist
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight text-[#1a1621] sm:text-5xl">
              {CLINIC_BRAND.fullTitle}
            </h2>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#603890]">
              <Award className="h-4 w-4" />
              {CLINIC_BRAND.degree} · {CLINIC_BRAND.almaMater}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4 lg:col-span-7"
          >
            {CLINIC_BRAND.bio.map((paragraph, idx) => (
              <p key={idx} className="text-[15px] leading-relaxed text-[#4f475b] sm:text-base">
                {paragraph}
              </p>
            ))}

            <div className="grid gap-3 pt-4 sm:grid-cols-3">
              {CLINIC_BRAND.highlights.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#e6def2] bg-white p-4 shadow-xs"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7c4fb8]">
                    {item.label}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-[#1a1621]">{item.value}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Clinic Locations Attending */}
        <div id="clinics" className="mt-16 pt-12 border-t border-[#e7e0f0]">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.6 }}
            className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#603890]">
                Where to Find Me
              </p>
              <h3 className="mt-2 font-display text-3xl font-semibold text-[#1a1621] sm:text-4xl">
                Clinic Locations & Schedules
              </h3>
            </div>
            <p className="text-sm text-[#675f73]">
              Booking at one clinic automatically blocks the same time at every other location.
            </p>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-2">
            {clinics.map((clinic, idx) => (
              <motion.div
                key={clinic.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: idx * 0.08 }}
                className="flex flex-col justify-between rounded-3xl border border-[#e6def2] bg-white p-5 shadow-xs sm:p-6"
              >
                <div>
                  <h4 className="font-display text-2xl font-semibold text-[#1a1621]">
                    {clinic.name}
                  </h4>
                  <p className="mt-2 flex items-start gap-2 text-sm text-[#574f63]">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
                    <span>{clinic.address}</span>
                  </p>
                  {clinic.rules && (
                    <p className="mt-2 flex items-start gap-2 text-sm text-[#574f63]">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#7c4fb8]" />
                      <span>{summarizeOpenDays(clinic.rules)}</span>
                    </p>
                  )}
                  {clinic.phone && (
                    <p className="mt-2 flex items-center gap-2 text-sm text-[#574f63]">
                      <Phone className="h-4 w-4 shrink-0 text-[#7c4fb8]" />
                      <span>{clinic.phone}</span>
                    </p>
                  )}
                </div>

                {clinic.mapUrl && (
                  <a
                    href={clinic.mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex min-h-[40px] items-center text-xs font-semibold uppercase tracking-[0.12em] text-[#603890] hover:underline"
                  >
                    Open in Maps →
                  </a>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
