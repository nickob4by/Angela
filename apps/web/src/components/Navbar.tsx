import { CalendarCheck2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CLINIC_BRAND } from '../config/clinic';

export function Navbar({ onOpenBooking }: { onOpenBooking?: () => void }) {
  return (
    <header className="sticky top-0 z-40 bg-[#faf7fc]/85 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4">
        <a href="#top" className="min-w-0 text-[#1c1824]">
          <span className="block truncate text-base font-extrabold tracking-tight">
            {CLINIC_BRAND.shortName}
          </span>
        </a>

        <div className="hidden items-center gap-7 text-xs font-semibold text-[#5b5369] md:flex">
          <a href="#about" className="transition hover:text-[#6b3fa0]">About</a>
          <a href="#clinics" className="transition hover:text-[#6b3fa0]">Clinics</a>
          <a href="#services" className="transition hover:text-[#6b3fa0]">Services</a>
          <a href="#booking" className="transition hover:text-[#6b3fa0]">Schedules</a>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/admin"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-[#5b5369] transition hover:bg-[#f4eefb] hover:text-[#6b3fa0] sm:w-auto sm:gap-1.5 sm:px-2.5"
            aria-label="Dentist Admin"
          >
            <ShieldCheck className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Dentist</span>
          </Link>
          <button
            type="button"
            onClick={() => onOpenBooking?.()}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 text-xs font-bold text-[#6b3fa0] shadow-sm ring-1 ring-[#e4d9f2] transition hover:bg-[#f4eefb] active:scale-[0.98] sm:px-4"
          >
            <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
            <span>Book Now</span>
          </button>
        </div>
      </nav>
    </header>
  );
}
