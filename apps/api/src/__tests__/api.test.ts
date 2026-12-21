import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.js';
import { createDb } from '../db.js';
import { initSchema } from '../schema.js';
import { seedDefaults } from '../seed.js';
import { createLocalProofStorage } from '../storage.js';

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'ella-api-'));
  const db = createDb(':memory:');
  await initSchema(db);
  await seedDefaults(db);
  const storage = createLocalProofStorage(dir);
  const app = createApp({ db, storage, adminPassword: 'secret-password' });
  return { app, db, dir };
}

function getNextMondayStr(): string {
  const now = new Date();
  // Always pick a Monday at least 7 days ahead in UTC so tests never depend on current time-of-day
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 7));
  const diffToMon = (8 - d.getUTCDay()) % 7;
  d.setUTCDate(d.getUTCDate() + diffToMon);
  return d.toISOString().slice(0, 10);
}

const TEST_MONDAY = getNextMondayStr();
const TEST_TUESDAY = (() => {
  const [y, m, d] = TEST_MONDAY.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
})();
const TEST_MONTH = TEST_MONDAY.slice(0, 7);

function makeBookingForm(overrides: Record<string, string | File> = {}): FormData {
  const form = new FormData();
  const defaults: Record<string, string | File> = {
    clinicId: 'clinic-downtown',
    serviceId: 'srv-gen-prophylaxis',
    patientName: 'Maria Cruz',
    patientEmail: 'Maria Cruz (m.me/mariacruz)',
    patientPhone: '09171234567',
    appointmentDate: TEST_MONDAY, // Upcoming Monday (Downtown is open Mon/Wed/Fri)
    startTime: '10:00',
    paymentReference: 'GCASH-123456',
    paymentProof: new File([new Uint8Array([137, 80, 78, 71])], 'receipt.png', { type: 'image/png' }),
  };
  for (const [k, v] of Object.entries({ ...defaults, ...overrides })) {
    form.append(k, v);
  }
  return form;
}

describe('Dental Appointment API', () => {
  it('returns seeded clinics & services', async () => {
    const { app, dir } = await setup();
    try {
      const clinicsRes = await app.request('/api/clinics');
      expect(clinicsRes.status).toBe(200);
      const clinicsData = await clinicsRes.json();
      expect(clinicsData.clinics.length).toBe(2);

      const servicesRes = await app.request('/api/services');
      expect(servicesRes.status).toBe(200);
      const servicesData = await servicesRes.json();
      expect(servicesData.services.length).toBeGreaterThanOrEqual(5);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('locks slot as pending on upload, blocks double-booking across clinics, and frees slot on reject', async () => {
    const { app, dir } = await setup();
    try {
      // Book Monday 10:00 at Downtown
      const bookRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm(),
      });
      expect(bookRes.status).toBe(201);
      const bookData = await bookRes.json();
      expect(bookData.appointment.status).toBe('pending');
      expect(bookData.appointment.referenceCode).toMatch(/^ED-/);

      // Public booking lookup returns status without exposing private contact info
      const lookupRes = await app.request(`/api/appointments/lookup?ref=${bookData.appointment.referenceCode}`);
      expect(lookupRes.status).toBe(200);
      const lookupData = await lookupRes.json();
      expect(lookupData.appointment.status).toBe('pending');
      expect(lookupData.appointment.patientEmail).toBeUndefined();
      expect(lookupData.appointment.paymentProofKey).toBeUndefined();

      // Slot shows pending immediately
      const availRes = await app.request(`/api/availability?clinicId=clinic-downtown&date=${TEST_MONDAY}`);
      const availData = await availRes.json();
      const slot10 = availData.slots.find((s: { time: string }) => s.time === '10:00');
      expect(slot10.status).toBe('pending');

      // Duplicate booking gets 409 Conflict
      const dupRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ patientName: 'Other Patient' }),
      });
      expect(dupRes.status).toBe(409);

      // Admin login required
      const unauthRes = await app.request('/api/admin/appointments');
      expect(unauthRes.status).toBe(401);

      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      expect(loginRes.status).toBe(200);
      const { token } = await loginRes.json();

      // Admin fetches list and views proof image
      const listRes = await app.request('/api/admin/appointments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(listRes.status).toBe(200);
      const listData = await listRes.json();
      expect(listData.counts.pending).toBe(1);

      const proofKey = listData.appointments[0].paymentProofKey;
      const proofRes = await app.request(`/api/admin/proofs/${proofKey}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(proofRes.status).toBe(200);
      expect(proofRes.headers.get('content-type')).toBe('image/png');

      // Rejecting frees the slot
      const rejectRes = await app.request(`/api/admin/appointments/${listData.appointments[0].id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'rejected' }),
      });
      expect(rejectRes.status).toBe(200);

      const reAvailRes = await app.request(`/api/availability?clinicId=clinic-downtown&date=${TEST_MONDAY}`);
      const reAvailData = await reAvailRes.json();
      expect(reAvailData.slots.find((s: { time: string }) => s.time === '10:00').status).toBe('open');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects malformed or non-image proof uploads and path traversal', async () => {
    const { app, dir } = await setup();
    try {
      const badFile = new File(['<svg></svg>'], 'bad.svg', { type: 'image/svg+xml' });
      const res = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ paymentProof: badFile }),
      });
      expect(res.status).toBe(400);

      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      const { token } = await loginRes.json();

      const travRes = await app.request('/api/admin/proofs/..%2F..%2Fetc%2Fpasswd', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect([400, 404]).toContain(travRes.status);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports admin creating a new clinic with default weekly schedule', async () => {
    const { app, dir } = await setup();
    try {
      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      const { token } = await loginRes.json();

      const createRes = await app.request('/api/admin/clinics', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'South Hub Dental',
          address: 'Toril Center, Davao City',
          phone: '09175556666',
          paymentInstructions: 'GCash: 09175556666',
        }),
      });
      expect(createRes.status).toBe(201);
      const created = await createRes.json();

      const rulesRes = await app.request(`/api/admin/availability-rules?clinicId=${created.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const rulesData = await rulesRes.json();
      expect(rulesData.rules.length).toBe(7);

      // Admin can change PIN/password persistently in app_settings
      const changeRes = await app.request('/api/admin/password', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword: 'secret-password', newPassword: '4321' }),
      });
      expect(changeRes.status).toBe(200);

      const oldLogin = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      expect(oldLogin.status).toBe(401);

      const newLogin = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: '4321' }),
      });
      expect(newLogin.status).toBe(200);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('prevents overlapping bookings across 15m intervals using actual service duration', async () => {
    const { app, db, dir } = await setup();
    try {
      // Switch Downtown Monday to 15-minute intervals (09:00-12:00)
      await db.execute({
        sql: `UPDATE availability_rules SET start_time = '09:00', end_time = '12:00', slot_interval_minutes = 15, is_open = 1
              WHERE clinic_id = 'clinic-downtown' AND day_of_week = 1`,
        args: [],
      });
      // Add a 15-minute quick check service and opt it in for Downtown
      await db.execute({
        sql: `INSERT INTO services (id, category, name, description, duration_minutes, price_php, deposit_php, is_bookable, is_active, sort_order)
              VALUES ('srv-quick', 'General', 'Quick Check', 'Fast check', 15, 300, 100, 1, 1, 99)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO clinic_services (clinic_id, service_id, is_available, duration_minutes)
              VALUES ('clinic-downtown', 'srv-quick', 1, 15)`,
        args: [],
      });

      // Book a 60-minute Complicated Extraction at 10:00 (should block 10:00-11:00)
      const res1 = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ serviceId: 'srv-gen-extraction-complicated', startTime: '10:00' }),
      });
      expect(res1.status).toBe(201);

      // 15-minute check at 10:30 overlaps -> 409 Conflict
      const overlapRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ serviceId: 'srv-quick', startTime: '10:30' }),
      });
      expect(overlapRes.status).toBe(409);

      // Availability for 15-min service shows 09:45 open, 10:00-10:45 pending, 11:00 open
      const availRes = await app.request(
        `/api/availability?clinicId=clinic-downtown&date=${TEST_MONDAY}&serviceId=srv-quick`,
      );
      const { slots } = await availRes.json();
      const statusOf = (t: string) => slots.find((s: { time: string }) => s.time === t)?.status;
      expect(statusOf('09:45')).toBe('open');
      expect(statusOf('10:00')).toBe('pending');
      expect(statusOf('10:15')).toBe('pending');
      expect(statusOf('10:30')).toBe('pending');
      expect(statusOf('10:45')).toBe('pending');
      expect(statusOf('11:00')).toBe('open');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports opt-in per-clinic services, bookableOnly add-on filtering, price ranges, and snapshots', async () => {
    const { app, dir } = await setup();
    try {
      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      const { token } = await loginRes.json();

      // Clinic 2 has NO services opted in by default
      const northInitialRes = await app.request('/api/services?clinicId=clinic-north');
      const northInitial = await northInitialRes.json();
      expect(northInitial.services.length).toBe(0);

      // Clinic 1 pricelist has all 55 items, while bookableOnly omits 3 add-ons
      const dtAllRes = await app.request('/api/services?clinicId=clinic-downtown');
      const dtAll = await dtAllRes.json();
      expect(dtAll.services.length).toBe(55);

      const dtBookableRes = await app.request('/api/services?clinicId=clinic-downtown&bookableOnly=1');
      const dtBookable = await dtBookableRes.json();
      expect(dtBookable.services.length).toBe(52);
      expect(dtBookable.services.some((s: { id: string }) => s.id === 'srv-dent-metal-clasp')).toBe(false);

      // Price ranges, units, and remarks are preserved on catalog items
      const compExtraction = dtAll.services.find(
        (s: { id: string }) => s.id === 'srv-gen-extraction-complicated',
      );
      expect(compExtraction.pricePhp).toBe(1500);
      expect(compExtraction.priceMaxPhp).toBe(3000);
      const ortho = dtAll.services.find((s: { id: string }) => s.id === 'srv-ortho-braces');
      expect(ortho.remarks).toBe('8k DP (1500 monthly)');

      // Booking a pricelist-only add-on fails with 400
      const addonBookRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ serviceId: 'srv-dent-metal-clasp' }),
      });
      expect(addonBookRes.status).toBe(400);

      // Configure Downtown override & opt-in prophylaxis on North at base price 1500
      const putDtRes = await app.request('/api/admin/clinics/clinic-downtown/services', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          services: [
            {
              serviceId: 'srv-gen-prophylaxis',
              isAvailable: true,
              pricePhp: 1800,
              priceMaxPhp: 2200,
              priceUnit: 'Minimum',
              remarks: 'updated note',
              depositPhp: 600,
              durationMinutes: 45,
              isBookable: true,
            },
            {
              serviceId: 'srv-aes-whitening',
              isAvailable: false,
              pricePhp: null,
              priceMaxPhp: null,
              priceUnit: null,
              remarks: null,
              depositPhp: null,
              durationMinutes: null,
              isBookable: null,
            },
          ],
        }),
      });
      expect(putDtRes.status).toBe(200);

      await app.request('/api/admin/clinics/clinic-north/services', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          services: [
            {
              serviceId: 'srv-gen-prophylaxis',
              isAvailable: true,
              pricePhp: 1500,
              priceMaxPhp: null,
              priceUnit: null,
              remarks: null,
              depositPhp: 400,
              durationMinutes: 45,
              isBookable: true,
            },
          ],
        }),
      });

      // Clinic-scoped services reflect overrides & exclusions
      const dtServicesRes = await app.request('/api/services?clinicId=clinic-downtown');
      const dtServicesData = await dtServicesRes.json();
      expect(dtServicesData.services.some((s: { id: string }) => s.id === 'srv-aes-whitening')).toBe(false);
      const dtCleaning = dtServicesData.services.find(
        (s: { id: string }) => s.id === 'srv-gen-prophylaxis',
      );
      expect(dtCleaning.pricePhp).toBe(1800);
      expect(dtCleaning.priceMaxPhp).toBe(2200);
      expect(dtCleaning.depositPhp).toBe(600);
      expect(dtCleaning.durationMinutes).toBe(45);

      // Global catalog exposes price range across active opted-in clinics (1500..2200)
      const allServicesRes = await app.request('/api/services');
      const allServicesData = await allServicesRes.json();
      const globalCleaning = allServicesData.services.find(
        (s: { id: string }) => s.id === 'srv-gen-prophylaxis',
      );
      expect(globalCleaning.minPricePhp).toBe(1500);
      expect(globalCleaning.maxPricePhp).toBe(2200);

      // Booking an unavailable service at Downtown fails with 400
      const unavailRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ serviceId: 'srv-aes-whitening' }),
      });
      expect(unavailRes.status).toBe(400);

      // Booking prophylaxis at Downtown snapshots the 1800 price and flat 300 deposit
      const bookRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ serviceId: 'srv-gen-prophylaxis', startTime: '10:00' }),
      });
      expect(bookRes.status).toBe(201);
      const bookData = await bookRes.json();
      expect(bookData.appointment.depositPhp).toBe(300);

      // Changing Downtown price later must NOT rewrite existing appointment snapshot
      await app.request('/api/admin/clinics/clinic-downtown/services', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          services: [
            {
              serviceId: 'srv-gen-prophylaxis',
              isAvailable: true,
              pricePhp: 2500,
              priceMaxPhp: null,
              priceUnit: null,
              remarks: null,
              depositPhp: 900,
              durationMinutes: 45,
              isBookable: true,
            },
          ],
        }),
      });

      const listRes = await app.request('/api/admin/appointments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const listData = await listRes.json();
      expect(listData.appointments[0].pricePhp).toBe(1800);
      expect(listData.appointments[0].depositPhp).toBe(300);

      // Date-first all-clinics month availability returns clinicIds per day
      const monthRes = await app.request(`/api/availability/month?month=${TEST_MONTH}`);
      expect(monthRes.status).toBe(200);
      const monthData = await monthRes.json();
      const mon21 = monthData.days.find((d: { date: string }) => d.date === TEST_MONDAY);
      const tue22 = monthData.days.find((d: { date: string }) => d.date === TEST_TUESDAY);
      expect(mon21.clinicIds).toContain('clinic-downtown');
      expect(mon21.clinicIds).not.toContain('clinic-north');
      expect(tue22.clinicIds).toContain('clinic-north');
      expect(tue22.clinicIds).not.toContain('clinic-downtown');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports multi-service appointments with combined duration, flat deposit, max-5 cap, and soft-delete safety', async () => {
    const { app, dir } = await setup();
    try {
      // Public settings expose default flat deposit (300) and cap (5)
      const settingsRes = await app.request('/api/settings');
      expect(settingsRes.status).toBe(200);
      const settings = await settingsRes.json();
      expect(settings.bookingDepositPhp).toBe(300);
      expect(settings.maxServicesPerAppointment).toBe(5);

      // Combined availability: Consultation (30m) + Oral Prophylaxis (45m) = 75m
      const availRes = await app.request(
        `/api/availability?clinicId=clinic-downtown&date=${TEST_MONDAY}&serviceIds=srv-gen-consultation,srv-gen-prophylaxis`,
      );
      expect(availRes.status).toBe(200);
      const availData = await availRes.json();
      expect(availData.totalDurationMinutes).toBe(75);
      // 16:00 + 75m exceeds 17:00 closing time so must be omitted
      expect(availData.slots.some((s: { time: string }) => s.time === '16:00')).toBe(false);
      // 15:45 + 75m = 17:00 fits exactly
      expect(availData.slots.some((s: { time: string }) => s.time === '15:45')).toBe(true);

      // Reject > 5 services
      const tooManyRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({
          serviceIds: JSON.stringify([
            'srv-gen-consultation',
            'srv-gen-prophylaxis',
            'srv-gen-fluoride',
            'srv-resto-sealant',
            'srv-xray-periapical',
            'srv-xray-panoramic',
          ]),
        }),
      });
      expect(tooManyRes.status).toBe(400);

      // Reject pairing a non-bookable add-on with a main service
      const addonPairRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({
          serviceIds: JSON.stringify(['srv-gen-consultation', 'srv-dent-metal-clasp']),
        }),
      });
      expect(addonPairRes.status).toBe(400);

      // Book Consultation (30m, 500) + Oral Prophylaxis (45m, 1000) + Extraction Complicated (60m, 1500-3000)
      // Total = 135m, price 3000-4500, flat deposit 300
      const multiRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({
          startTime: '10:00',
          serviceIds: JSON.stringify([
            'srv-gen-consultation',
            'srv-gen-prophylaxis',
            'srv-gen-extraction-complicated',
          ]),
        }),
      });
      expect(multiRes.status).toBe(201);
      const multiData = await multiRes.json();
      expect(multiData.appointment.services.length).toBe(3);
      expect(multiData.appointment.durationMinutes).toBe(135);
      expect(multiData.appointment.pricePhp).toBe(3000);
      expect(multiData.appointment.priceMaxPhp).toBe(4500);
      expect(multiData.appointment.depositPhp).toBe(300);
      expect(multiData.appointment.serviceName).toBe(
        'Consultation, Oral Prophylaxis, Extraction (Complicated)',
      );

      // 12:00 overlaps 10:00-12:15 -> 409 Conflict; 12:15 is open
      const overlapRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ serviceId: 'srv-gen-consultation', startTime: '12:00' }),
      });
      expect(overlapRes.status).toBe(409);

      const nextSlotRes = await app.request(
        `/api/availability?clinicId=clinic-downtown&date=${TEST_MONDAY}&serviceId=srv-gen-consultation`,
      );
      const nextSlots = (await nextSlotRes.json()).slots;
      expect(nextSlots.find((s: { time: string }) => s.time === '12:00').status).toBe('pending');
      expect(nextSlots.find((s: { time: string }) => s.time === '12:15').status).toBe('open');

      // Public lookup returns itemized services & duration
      const lookupRes = await app.request(
        `/api/appointments/lookup?ref=${multiData.appointment.referenceCode}`,
      );
      expect(lookupRes.status).toBe(200);
      const lookupData = await lookupRes.json();
      expect(lookupData.appointment.services.length).toBe(3);
      expect(lookupData.appointment.durationMinutes).toBe(135);

      // Admin login: update flat deposit setting & verify secondary service soft-deletes cleanly
      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      const { token } = await loginRes.json();

      const updateSettingsRes = await app.request('/api/admin/settings', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ bookingDepositPhp: 500 }),
      });
      expect(updateSettingsRes.status).toBe(200);
      const updatedSettings = await (await app.request('/api/settings')).json();
      expect(updatedSettings.bookingDepositPhp).toBe(500);

      // Existing appointment snapshot retains flat deposit 300 even after setting changes to 500
      const adminList = await (
        await app.request('/api/admin/appointments', {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).json();
      expect(adminList.appointments[0].depositPhp).toBe(300);
      expect(adminList.appointments[0].services.length).toBe(3);

      // Deleting secondary service referenced only in appointment_services must soft-deactivate
      const delRes = await app.request('/api/admin/services/srv-gen-prophylaxis', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delRes.status).toBe(200);
      const delData = await delRes.json();
      expect(delData.deactivated).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports admin manual booking with strict cross-clinic slot validation', async () => {
    const { app, db, dir } = await setup();
    try {
      // Unauthenticated request rejected
      const unauth = await app.request('/api/admin/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicId: 'clinic-downtown',
          serviceIds: ['srv-gen-prophylaxis'],
          patientName: 'Walk-in Patient',
          appointmentDate: TEST_MONDAY,
          startTime: '09:00',
        }),
      });
      expect(unauth.status).toBe(401);

      // Login as admin
      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      const { token } = await loginRes.json();

      // Ensure an in-clinic add-on service (is_bookable = 0) is enabled at clinic-downtown
      await db.execute({
        sql: `INSERT OR REPLACE INTO clinic_services (clinic_id, service_id, is_available, price_php, duration_minutes, is_bookable)
              VALUES ('clinic-downtown', 'srv-gen-prophylaxis', 1, 800, 45, 0)`,
        args: [],
      });

      // Manual booking succeeds without proof image, phone, or email, allowing add-on service
      const createRes = await app.request('/api/admin/appointments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clinicId: 'clinic-downtown',
          serviceIds: ['srv-gen-prophylaxis'],
          patientName: 'Walk-in Juan',
          appointmentDate: TEST_MONDAY,
          startTime: '09:00',
          status: 'confirmed',
          depositPhp: 0,
          notes: 'Booked at reception',
        }),
      });
      expect(createRes.status).toBe(201);
      const created = await createRes.json();
      expect(created.appointment.status).toBe('confirmed');
      expect(created.appointment.depositPhp).toBe(0);
      expect(created.appointment.durationMinutes).toBe(45);

      // Verify empty payment_proof_key in admin list
      const listRes = await app.request('/api/admin/appointments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = await listRes.json();
      expect(list.appointments[0].paymentProofKey).toBe('');

      // Double-booking the same time slot is rejected with 409
      const overlapRes = await app.request('/api/admin/appointments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clinicId: 'clinic-downtown',
          serviceIds: ['srv-gen-prophylaxis'],
          patientName: 'Overlap Patient',
          appointmentDate: TEST_MONDAY,
          startTime: '09:00',
          status: 'confirmed',
          depositPhp: 0,
        }),
      });
      expect(overlapRes.status).toBe(409);

      // Booking on closed day (Tuesday for clinic-downtown) is strictly rejected with 409
      const closedDayRes = await app.request('/api/admin/appointments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clinicId: 'clinic-downtown',
          serviceIds: ['srv-gen-prophylaxis'],
          patientName: 'Closed Day Patient',
          appointmentDate: TEST_TUESDAY,
          startTime: '09:00',
          status: 'confirmed',
          depositPhp: 0,
        }),
      });
      expect(closedDayRes.status).toBe(409);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('allows deleting only completed, rejected, or cancelled appointments and cleans up proofs', async () => {
    const { app, db, dir } = await setup();
    try {
      // Create a pending booking with proof image
      const bookRes = await app.request('/api/appointments', {
        method: 'POST',
        body: makeBookingForm({ startTime: '10:00' }),
      });
      expect(bookRes.status).toBe(201);
      const { appointment } = await bookRes.json();

      // Unauthenticated delete rejected
      const unauth = await app.request(`/api/admin/appointments/${appointment.id}`, {
        method: 'DELETE',
      });
      expect(unauth.status).toBe(401);

      const loginRes = await app.request('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'secret-password' }),
      });
      const { token } = await loginRes.json();

      // Unknown ID returns 404
      const notFound = await app.request('/api/admin/appointments/does-not-exist', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(notFound.status).toBe(404);

      // Pending cannot be deleted (409)
      const delPending = await app.request(`/api/admin/appointments/${appointment.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delPending.status).toBe(409);

      // Confirmed cannot be deleted (409)
      await app.request(`/api/admin/appointments/${appointment.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'confirmed' }),
      });
      const delConfirmed = await app.request(`/api/admin/appointments/${appointment.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delConfirmed.status).toBe(409);

      // Grab proof key before deleting
      const listBefore = await (
        await app.request('/api/admin/appointments', {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).json();
      const proofKey = listBefore.appointments[0].paymentProofKey;
      expect(proofKey).toBeTruthy();

      // Mark completed -> delete succeeds, child rows and proof blob removed
      await app.request(`/api/admin/appointments/${appointment.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'completed' }),
      });
      const delCompleted = await app.request(`/api/admin/appointments/${appointment.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(delCompleted.status).toBe(200);

      const childCount = await db.execute({
        sql: `SELECT COUNT(*) AS count FROM appointment_services WHERE appointment_id = ?`,
        args: [appointment.id],
      });
      expect(Number(childCount.rows[0].count)).toBe(0);

      const proofAfter = await app.request(`/api/admin/proofs/${encodeURIComponent(proofKey)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(proofAfter.status).toBe(404);

      // Also allow deleting rejected and cancelled bookings
      for (const status of ['rejected', 'cancelled'] as const) {
        const res = await app.request('/api/admin/appointments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            clinicId: 'clinic-downtown',
            serviceIds: ['srv-gen-prophylaxis'],
            patientName: `Patient ${status}`,
            appointmentDate: TEST_MONDAY,
            startTime: '11:00',
            status: 'confirmed',
            depositPhp: 0,
          }),
        });
        expect(res.status).toBe(201);
        const { appointment: created } = await res.json();

        await app.request(`/api/admin/appointments/${created.id}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        });

        const delRes = await app.request(`/api/admin/appointments/${created.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(delRes.status).toBe(200);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
