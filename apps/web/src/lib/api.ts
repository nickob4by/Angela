import type {
  AdminAppointment,
  AppointmentCounts,
  AppointmentServiceItem,
  AppointmentStatus,
  AppSettings,
  AvailabilityRule,
  BlockedDate,
  BookingConfirmation,
  Clinic,
  ClinicServiceConfig,
  DaySummary,
  Service,
  TimeSlot,
} from '../types';

const TOKEN_STORAGE_KEY = 'ella_admin_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init?.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getSettings: () => fetchJson<AppSettings>('/api/settings'),
  getClinics: () => fetchJson<{ clinics: Clinic[] }>('/api/clinics'),
  getServices: (clinicId?: string, opts?: { bookableOnly?: boolean }) => {
    const params = new URLSearchParams();
    if (clinicId) params.set('clinicId', clinicId);
    if (opts?.bookableOnly) params.set('bookableOnly', '1');
    const qs = params.toString();
    return fetchJson<{ services: Service[] }>(qs ? `/api/services?${qs}` : '/api/services');
  },
  getAvailability: (clinicId: string, date: string, serviceIds?: string[]) => {
    const params = new URLSearchParams({ clinicId, date });
    if (serviceIds && serviceIds.length > 0) {
      params.set('serviceIds', serviceIds.join(','));
    }
    return fetchJson<{
      clinicId: string;
      date: string;
      totalDurationMinutes?: number | null;
      slots: TimeSlot[];
    }>(`/api/availability?${params.toString()}`);
  },
  getMonthAvailability: (clinicId: string | null, month: string) =>
    fetchJson<{ clinicId: string; month: string; days: DaySummary[] }>(
      `/api/availability/month?month=${encodeURIComponent(month)}${
        clinicId && clinicId !== 'all' ? `&clinicId=${encodeURIComponent(clinicId)}` : ''
      }`,
    ),
  createAppointment: (form: FormData) =>
    fetchJson<{ appointment: BookingConfirmation }>('/api/appointments', {
      method: 'POST',
      body: form,
    }),
  lookupAppointment: (ref: string) =>
    fetchJson<{
      appointment: {
        referenceCode: string;
        status: AppointmentStatus;
        appointmentDate: string;
        startTime: string;
        clinicName: string;
        clinicAddress: string;
        serviceName: string;
        services?: AppointmentServiceItem[];
        durationMinutes?: number;
        pricePhp?: number;
        priceMaxPhp?: number | null;
        depositPhp: number;
      };
    }>(`/api/appointments/lookup?ref=${encodeURIComponent(ref)}`),

  // Admin
  adminLogin: async (password: string) => {
    const res = await fetchJson<{ token: string; expiresAt: string }>('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setStoredToken(res.token);
    return res;
  },
  adminLogout: async () => {
    await fetchJson<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
  },
  checkAdmin: () => fetchJson<{ authenticated: boolean }>('/api/admin/me'),
  getAdminSettings: () => fetchJson<AppSettings>('/api/admin/settings'),
  updateAdminSettings: (bookingDepositPhp: number) =>
    fetchJson<{ ok: boolean; bookingDepositPhp: number }>('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingDepositPhp }),
    }),
  changeAdminPassword: (currentPassword: string, newPassword: string) =>
    fetchJson<{ ok: boolean }>('/api/admin/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getAdminAppointments: (status = 'all', clinicId = 'all', date = '', month = '') => {
    const params = new URLSearchParams({ status, clinicId });
    if (date) params.set('date', date);
    else if (month) params.set('month', month);
    return fetchJson<{ appointments: AdminAppointment[]; counts: AppointmentCounts }>(
      `/api/admin/appointments?${params.toString()}`,
    );
  },
  updateAppointmentStatus: (id: string, status: AppointmentStatus) =>
    fetchJson<{ ok: boolean }>(`/api/admin/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
  createAdminAppointment: (payload: {
    clinicId: string;
    serviceIds: string[];
    appointmentDate: string;
    startTime: string;
    patientName: string;
    patientPhone?: string;
    patientEmail?: string;
    status: 'confirmed' | 'pending';
    depositPhp: number;
    paymentReference?: string;
    notes?: string;
  }) =>
    fetchJson<{ appointment: BookingConfirmation }>('/api/admin/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteAppointment: (id: string) =>
    fetchJson<{ ok: boolean; id: string }>(`/api/admin/appointments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getAdminClinics: () => fetchJson<{ clinics: Clinic[] }>('/api/admin/clinics'),
  createClinic: (payload: Omit<Clinic, 'id' | 'rules'>) =>
    fetchJson<Clinic>('/api/admin/clinics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateClinic: (id: string, payload: Omit<Clinic, 'id' | 'rules'>) =>
    fetchJson<Clinic>(`/api/admin/clinics/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteClinic: (id: string) =>
    fetchJson<{ ok: boolean }>(`/api/admin/clinics/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  uploadClinicQr: (id: string, file: File) => {
    const form = new FormData();
    form.append('qrImage', file);
    return fetchJson<{ ok: boolean; qrCodeKey: string }>(
      `/api/admin/clinics/${encodeURIComponent(id)}/qr`,
      { method: 'POST', body: form },
    );
  },
  deleteClinicQr: (id: string) =>
    fetchJson<{ ok: boolean }>(`/api/admin/clinics/${encodeURIComponent(id)}/qr`, {
      method: 'DELETE',
    }),
  getAdminServices: () => fetchJson<{ services: Service[] }>('/api/admin/services'),
  getAdminClinicServices: (clinicId: string) =>
    fetchJson<{ services: ClinicServiceConfig[] }>(
      `/api/admin/clinics/${encodeURIComponent(clinicId)}/services`,
    ),
  saveAdminClinicServices: (
    clinicId: string,
    services: Array<{
      serviceId: string;
      isAvailable: boolean;
      pricePhp: number | null;
      priceMaxPhp: number | null;
      priceUnit: string | null;
      remarks: string | null;
      depositPhp: number | null;
      durationMinutes: number | null;
      isBookable: boolean | null;
    }>,
  ) =>
    fetchJson<{ ok: boolean }>(`/api/admin/clinics/${encodeURIComponent(clinicId)}/services`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ services }),
    }),
  createService: (payload: Omit<Service, 'id'>) =>
    fetchJson<Service>('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateService: (id: string, payload: Omit<Service, 'id'>) =>
    fetchJson<Service>(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteService: (id: string) =>
    fetchJson<{ ok: boolean }>(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getAvailabilityRules: (clinicId: string) =>
    fetchJson<{ rules: AvailabilityRule[] }>(
      `/api/admin/availability-rules?clinicId=${encodeURIComponent(clinicId)}`,
    ),
  saveAvailabilityRules: (clinicId: string, rules: AvailabilityRule[]) =>
    fetchJson<{ ok: boolean }>('/api/admin/availability-rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clinicId, rules }),
    }),
  getBlockedDates: () => fetchJson<{ blockedDates: BlockedDate[] }>('/api/admin/blocked-dates'),
  addBlockedDate: (payload: {
    clinicId: string | null;
    date: string;
    reason: string;
    startTime: string | null;
    endTime: string | null;
  }) =>
    fetchJson<BlockedDate>('/api/admin/blocked-dates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteBlockedDate: (id: string) =>
    fetchJson<{ ok: boolean }>(`/api/admin/blocked-dates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
