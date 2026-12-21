import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AboutSection } from '../components/AboutSection';
import { BookingSection } from '../components/BookingSection';
import { Hero } from '../components/Hero';
import { MobileBookBar } from '../components/MobileBookBar';
import { Navbar } from '../components/Navbar';
import { ServicesSection } from '../components/ServicesSection';
import { SmoothScroll } from '../components/SmoothScroll';
import { CLINIC_BRAND } from '../config/clinic';
import { api } from '../lib/api';
import type { Clinic, Service } from '../types';

export function LandingPage() {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bookingDepositPhp, setBookingDepositPhp] = useState(300);
  const [maxServicesPerAppointment, setMaxServicesPerAppointment] = useState(5);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [bookingOpenKey, setBookingOpenKey] = useState(0);

  useEffect(() => {
    Promise.all([api.getClinics(), api.getServices(), api.getSettings()])
      .then(([cRes, sRes, settings]) => {
        setClinics(cRes.clinics);
        setServices(sRes.services);
        setBookingDepositPhp(settings.bookingDepositPhp);
        setMaxServicesPerAppointment(settings.maxServicesPerAppointment);
        if (sRes.services.length > 0) {
          setSelectedServiceId(sRes.services[0].id);
        }
      })
      .catch(() => {
        // leave empty gracefully if API isn't running yet
      });
  }, []);

  function openBookingModal() {
    setBookingOpenKey((k) => k + 1);
  }

  function handleSelectService(serviceId: string) {
    setSelectedServiceId(serviceId);
    openBookingModal();
  }

  return (
    <div className="min-h-screen bg-[#faf7fc]">
      <SmoothScroll />
      <Navbar onOpenBooking={openBookingModal} />
      <main>
        <Hero clinicCount={clinics.length} onOpenBooking={openBookingModal} />
        <AboutSection clinics={clinics} />
        <ServicesSection
          services={services}
          selectedServiceId={selectedServiceId}
          onBookService={handleSelectService}
        />
        <BookingSection
          clinics={clinics}
          services={services}
          selectedServiceId={selectedServiceId}
          onSelectService={setSelectedServiceId}
          bookingDepositPhp={bookingDepositPhp}
          maxServicesPerAppointment={maxServicesPerAppointment}
          openRequestKey={bookingOpenKey}
        />
      </main>

      <footer className="bg-[#111015] px-5 pt-10 pb-24 text-center text-xs text-white/55 md:pb-10">
        <p className="font-display text-lg text-white/90">{CLINIC_BRAND.fullTitle}</p>
        <p className="mt-1">
          {CLINIC_BRAND.degree} · {CLINIC_BRAND.almaMater}
        </p>
        <div className="mt-4 flex items-center justify-center gap-4">
          <button type="button" onClick={openBookingModal} className="hover:text-white">
            Book Appointment
          </button>
          <span>·</span>
          <Link to="/admin" className="hover:text-white">Dentist Portal</Link>
        </div>
      </footer>

      <MobileBookBar onOpenBooking={openBookingModal} />
    </div>
  );
}
