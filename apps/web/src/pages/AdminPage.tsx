import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CalendarCheck2,
  LayoutDashboard,
  Loader2,
  LogOut,
  Settings,
  Sparkles,
} from 'lucide-react';
import { AdminLogin } from '../components/admin/AdminLogin';
import { AppointmentsPanel } from '../components/admin/AppointmentsPanel';
import { ClinicsPanel } from '../components/admin/ClinicsPanel';
import { DashboardPanel } from '../components/admin/DashboardPanel';
import { SchedulePanel } from '../components/admin/SchedulePanel';
import { ServicesPanel } from '../components/admin/ServicesPanel';
import { SettingsPanel } from '../components/admin/SettingsPanel';
import { CLINIC_BRAND, getClinicTodayStr } from '../config/clinic';
import { api } from '../lib/api';
import type {
  AdminAppointment,
  AppointmentCounts,
  AppointmentStatus,
  Clinic,
  Service,
} from '../types';

type TabKey = 'dashboard' | 'bookings' | 'clinics' | 'schedule' | 'services' | 'settings';

const EMPTY_COUNTS: AppointmentCounts = {
  total: 0,
  pending: 0,
  confirmed: 0,
  completed: 0,
  rejected: 0,
  today: 0,
};

export function AdminPage() {
  const [authState, setAuthState] = useState<'checking' | 'anon' | 'authed'>('checking');
  const [tab, setTab] = useState<TabKey>('dashboard');

  const [dashboardAppointments, setDashboardAppointments] = useState<AdminAppointment[]>([]);
  const [dashboardCounts, setDashboardCounts] = useState<AppointmentCounts>(EMPTY_COUNTS);
  const [appointments, setAppointments] = useState<AdminAppointment[]>([]);
  const [counts, setCounts] = useState<AppointmentCounts>(EMPTY_COUNTS);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [clinicFilter, setClinicFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');

  const todayDate = getClinicTodayStr();

  useEffect(() => {
    api
      .checkAdmin()
      .then(() => setAuthState('authed'))
      .catch(() => setAuthState('anon'));
  }, []);

  const refreshClinics = useCallback(async () => {
    const res = await api.getAdminClinics();
    setClinics(res.clinics);
  }, []);

  const refreshServices = useCallback(async () => {
    const res = await api.getAdminServices();
    setServices(res.services);
  }, []);

  const refreshDashboard = useCallback(async () => {
    const res = await api.getAdminAppointments('all', 'all', '', '');
    setDashboardAppointments(res.appointments);
    setDashboardCounts(res.counts);
  }, []);

  const refreshAppointments = useCallback(async () => {
    const res = await api.getAdminAppointments(statusFilter, clinicFilter, dateFilter, monthFilter);
    setAppointments(res.appointments);
    setCounts(res.counts);
  }, [statusFilter, clinicFilter, dateFilter, monthFilter]);

  useEffect(() => {
    if (authState !== 'authed') return;
    refreshClinics();
    refreshServices();
    refreshDashboard();
  }, [authState, refreshClinics, refreshServices, refreshDashboard]);

  useEffect(() => {
    if (authState !== 'authed') return;
    refreshAppointments();
  }, [authState, refreshAppointments]);

  async function handleUpdateStatus(id: string, status: AppointmentStatus) {
    await api.updateAppointmentStatus(id, status);
    await Promise.all([refreshDashboard(), refreshAppointments()]);
  }

  async function handleDeleteAppointment(id: string) {
    await api.deleteAppointment(id);
    await Promise.all([refreshDashboard(), refreshAppointments()]);
  }

  async function handleAppointmentCreated() {
    await Promise.all([refreshDashboard(), refreshAppointments()]);
  }

  function handleOpenBookings(opts?: { status?: string; date?: string }) {
    setClinicFilter('all');
    setMonthFilter('');
    setStatusFilter(opts?.status ?? 'all');
    setDateFilter(opts?.date ?? '');
    setTab('bookings');
  }

  async function handleLogout() {
    await api.adminLogout();
    setAuthState('anon');
  }

  if (authState === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf7fc] text-[#1c1824]">
        <Loader2 className="h-6 w-6 animate-spin text-[#6b3fa0]" />
      </div>
    );
  }

  if (authState === 'anon') {
    return <AdminLogin onLoggedIn={() => setAuthState('authed')} />;
  }

  const tabs: Array<{ key: TabKey; label: string; icon: typeof CalendarCheck2 }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'bookings', label: 'Bookings', icon: CalendarCheck2 },
    { key: 'clinics', label: 'Clinics', icon: Building2 },
    { key: 'schedule', label: 'Schedules', icon: CalendarClock },
    { key: 'services', label: 'Services', icon: Sparkles },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#faf8fc] text-[#1a1621]">
      <header className="sticky top-0 z-30 border-b border-[#e7e0f0] bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#603890]">
              Dentist Admin
            </p>
            <h1 className="font-display text-2xl font-semibold leading-none text-[#1a1621]">
              {CLINIC_BRAND.fullTitle}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#ddd3eb] px-3.5 text-xs font-semibold text-[#4f475b] hover:bg-[#f1ebf8]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Public Site</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#ddd3eb] px-3.5 text-xs font-semibold text-[#4f475b] hover:bg-[#f1ebf8]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Scrollable mobile tab bar */}
        <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
          {tabs.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#1a1621] text-white shadow-sm'
                    : 'border border-[#e2d9ef] bg-white text-[#524861] hover:bg-[#f1ebf8]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
                {key === 'bookings' && dashboardCounts.pending > 0 && (
                  <span className="ml-0.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {dashboardCounts.pending}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === 'dashboard' && (
          <DashboardPanel
            appointments={dashboardAppointments}
            counts={dashboardCounts}
            clinicCount={clinics.filter((c) => c.isActive).length}
            serviceCount={services.filter((s) => s.isActive).length}
            todayDate={todayDate}
            onUpdateStatus={handleUpdateStatus}
            onOpenBookings={handleOpenBookings}
            onOpenTab={(nextTab) => setTab(nextTab)}
          />
        )}

        {tab === 'bookings' && (
          <AppointmentsPanel
            appointments={appointments}
            counts={counts}
            clinics={clinics}
            statusFilter={statusFilter}
            clinicFilter={clinicFilter}
            dateFilter={dateFilter}
            monthFilter={monthFilter}
            onStatusFilter={setStatusFilter}
            onClinicFilter={setClinicFilter}
            onDateFilter={(val) => {
              setDateFilter(val);
              if (val) setMonthFilter('');
            }}
            onMonthFilter={(val) => {
              setMonthFilter(val);
              if (val) setDateFilter('');
            }}
            onUpdateStatus={handleUpdateStatus}
            onDeleteAppointment={handleDeleteAppointment}
            onAppointmentCreated={handleAppointmentCreated}
          />
        )}

        {tab === 'clinics' && (
          <ClinicsPanel clinics={clinics} onChanged={refreshClinics} />
        )}

        {tab === 'schedule' && <SchedulePanel clinics={clinics} />}

        {tab === 'services' && (
          <ServicesPanel services={services} onChanged={refreshServices} />
        )}

        {tab === 'settings' && <SettingsPanel />}
      </main>
    </div>
  );
}
