import { randomBytes, randomUUID } from 'node:crypto';
import type { Client } from '@libsql/client';
import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { z } from 'zod';
import {
  ADMIN_SESSION_COOKIE,
  createAdminSession,
  deleteAdminSession,
  extractSessionToken,
  isValidAdminSession,
  setAdminPassword,
  verifyAdminPassword,
} from './auth.js';
import {
  getClinicNowParts,
  getMonthAvailability,
  getMonthAvailabilityAllClinics,
  getSlotsForDate,
} from './availability.js';
import { seedDefaultClinicRules } from './seed.js';
import { isSafeProofKey, type ProofStorage } from './storage.js';

export interface AppDeps {
  db: Client;
  storage: ProofStorage;
  adminPassword: string;
}

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_SERVICES_PER_APPOINTMENT = 5;
const BOOKING_DEPOSIT_SETTING_KEY = 'booking_deposit_php';
const DEFAULT_BOOKING_DEPOSIT_PHP = 300;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export interface AppointmentServiceItem {
  serviceId: string;
  serviceName: string;
  pricePhp: number;
  priceMaxPhp: number | null;
  priceUnit: string;
  remarks: string;
  depositPhp: number;
  durationMinutes: number;
}

const AppointmentFieldsSchema = z.object({
  clinicId: z.string().min(1),
  serviceIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Please select at least one service.')
    .max(MAX_SERVICES_PER_APPOINTMENT, `You can book up to ${MAX_SERVICES_PER_APPOINTMENT} services per appointment.`),
  patientName: z.string().trim().min(2).max(120),
  patientEmail: z.string().trim().min(2, 'Please enter your Messenger name or link.').max(180),
  patientPhone: z.string().trim().min(7).max(40),
  appointmentDate: z.string().regex(DATE_RE, 'Use YYYY-MM-DD format'),
  startTime: z.string().regex(TIME_RE, 'Use HH:MM format'),
  notes: z.string().trim().max(500).optional().default(''),
  paymentReference: z.string().trim().max(120).optional().default(''),
});

const SettingsSchema = z.object({
  bookingDepositPhp: z.number().int().min(0).max(500000),
});

function parseUniqueServiceIds(rawIds: unknown, legacyId: unknown): string[] {
  const list: string[] = [];
  if (Array.isArray(rawIds)) {
    for (const v of rawIds) {
      if (typeof v === 'string' && v.trim()) list.push(v.trim());
    }
  } else if (typeof rawIds === 'string' && rawIds.trim()) {
    const trimmed = rawIds.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          for (const v of parsed) {
            if (typeof v === 'string' && v.trim()) list.push(v.trim());
          }
        }
      } catch {
        // fall through to comma-split
      }
    } else {
      for (const part of trimmed.split(',')) {
        if (part.trim()) list.push(part.trim());
      }
    }
  }
  if (list.length === 0 && typeof legacyId === 'string' && legacyId.trim()) {
    list.push(legacyId.trim());
  }
  return Array.from(new Set(list));
}

async function getBookingDepositPhp(db: Client): Promise<number> {
  const res = await db.execute({
    sql: `SELECT value FROM app_settings WHERE key = ?`,
    args: [BOOKING_DEPOSIT_SETTING_KEY],
  });
  const raw = res.rows[0]?.value;
  if (raw === undefined || raw === null) return DEFAULT_BOOKING_DEPOSIT_PHP;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : DEFAULT_BOOKING_DEPOSIT_PHP;
}

async function loadAppointmentServicesMap(
  db: Client,
  appointmentIds: string[],
): Promise<Map<string, AppointmentServiceItem[]>> {
  const map = new Map<string, AppointmentServiceItem[]>();
  if (appointmentIds.length === 0) return map;
  const placeholders = appointmentIds.map(() => '?').join(',');
  const res = await db.execute({
    sql: `SELECT appointment_id, service_id, service_name, price_php, price_max_php,
                 price_unit, remarks, deposit_php, duration_minutes
          FROM appointment_services
          WHERE appointment_id IN (${placeholders})
          ORDER BY sort_order ASC, service_name ASC`,
    args: appointmentIds,
  });
  for (const r of res.rows) {
    const aid = String(r.appointment_id);
    const list = map.get(aid) ?? [];
    list.push({
      serviceId: String(r.service_id),
      serviceName: String(r.service_name),
      pricePhp: Number(r.price_php),
      priceMaxPhp: r.price_max_php === null ? null : Number(r.price_max_php),
      priceUnit: String(r.price_unit ?? ''),
      remarks: String(r.remarks ?? ''),
      depositPhp: Number(r.deposit_php),
      durationMinutes: Number(r.duration_minutes),
    });
    map.set(aid, list);
  }
  return map;
}

const ClinicSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(3).max(240),
  phone: z.string().trim().max(40).optional().default(''),
  mapUrl: z.string().trim().max(500).optional().default(''),
  paymentInstructions: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().optional().default(0),
});

const ServiceSchema = z.object({
  category: z.string().trim().min(1).max(80).optional().default('General'),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  durationMinutes: z.number().int().min(15).max(240),
  pricePhp: z.number().int().min(0).max(500000),
  priceMaxPhp: z.number().int().min(0).max(500000).nullable().optional().default(null),
  priceUnit: z.string().trim().max(120).optional().default(''),
  remarks: z.string().trim().max(200).optional().default(''),
  depositPhp: z.number().int().min(0).max(500000),
  isBookable: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().optional().default(0),
});

const AvailabilityRuleUpdateSchema = z.object({
  clinicId: z.string().min(1),
  rules: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      startTime: z.string().regex(TIME_RE),
      endTime: z.string().regex(TIME_RE),
      slotIntervalMinutes: z.number().int().min(15).max(180),
      isOpen: z.boolean(),
    }),
  ),
});

const BlockedDateSchema = z.object({
  clinicId: z.string().min(1).nullable().optional().default(null),
  date: z.string().regex(DATE_RE),
  reason: z.string().trim().max(160).optional().default('Unavailable'),
  startTime: z.string().regex(TIME_RE).nullable().optional().default(null),
  endTime: z.string().regex(TIME_RE).nullable().optional().default(null),
});

const ClinicServicesUpdateSchema = z.object({
  services: z.array(
    z.object({
      serviceId: z.string().min(1),
      isAvailable: z.boolean(),
      pricePhp: z.number().int().min(0).max(500000).nullable().optional().default(null),
      priceMaxPhp: z.number().int().min(0).max(500000).nullable().optional().default(null),
      priceUnit: z.string().trim().max(120).nullable().optional().default(null),
      remarks: z.string().trim().max(200).nullable().optional().default(null),
      depositPhp: z.number().int().min(0).max(500000).nullable().optional().default(null),
      durationMinutes: z.number().int().min(15).max(240).nullable().optional().default(null),
      isBookable: z.boolean().nullable().optional().default(null),
    }),
  ),
});

const AppointmentStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'completed', 'rejected', 'cancelled']),
});

const AdminCreateAppointmentSchema = z.object({
  clinicId: z.string().trim().min(1, 'Please select a clinic.'),
  serviceIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Please select at least one service.')
    .max(
      MAX_SERVICES_PER_APPOINTMENT,
      `You can book up to ${MAX_SERVICES_PER_APPOINTMENT} services per appointment.`,
    ),
  patientName: z.string().trim().min(2, 'Please enter the patient name.').max(120),
  patientEmail: z.string().trim().max(180).optional().default(''),
  patientPhone: z.string().trim().max(40).optional().default(''),
  appointmentDate: z.string().regex(DATE_RE, 'Use YYYY-MM-DD format'),
  startTime: z.string().regex(TIME_RE, 'Use HH:MM format'),
  status: z.enum(['pending', 'confirmed']).optional().default('confirmed'),
  depositPhp: z.number().int().min(0).max(500000).optional().default(0),
  paymentReference: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

const DELETABLE_APPOINTMENT_STATUSES = new Set(['completed', 'rejected', 'cancelled']);

function generateReferenceCode(): string {
  return `ED-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function createApp({ db, storage, adminPassword }: AppDeps): Hono {
  const app = new Hono();

  app.use('/api/*', cors({ origin: (origin) => origin || '*', credentials: true }));

  app.get('/api/health', (c) => c.json({ ok: true }));

  // --- Public: App settings (flat booking reservation deposit) ---
  app.get('/api/settings', async (c) => {
    const bookingDepositPhp = await getBookingDepositPhp(db);
    return c.json({ bookingDepositPhp, maxServicesPerAppointment: MAX_SERVICES_PER_APPOINTMENT });
  });

  // --- Public: Clinics (with weekly open-day summary) ---
  app.get('/api/clinics', async (c) => {
    const clinicsRes = await db.execute(
      `SELECT id, name, address, phone, map_url, payment_instructions, qr_code_key, is_active, sort_order
       FROM clinics
       WHERE is_active = 1
       ORDER BY sort_order ASC, name ASC`,
    );
    const rulesRes = await db.execute(
      `SELECT clinic_id, day_of_week, start_time, end_time, slot_interval_minutes, is_open
       FROM availability_rules
       ORDER BY day_of_week ASC`,
    );

    const rulesByClinic = new Map<string, Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      slotIntervalMinutes: number;
      isOpen: boolean;
    }>>();

    for (const r of rulesRes.rows) {
      const cid = String(r.clinic_id);
      const list = rulesByClinic.get(cid) ?? [];
      list.push({
        dayOfWeek: Number(r.day_of_week),
        startTime: String(r.start_time),
        endTime: String(r.end_time),
        slotIntervalMinutes: Number(r.slot_interval_minutes),
        isOpen: Number(r.is_open) === 1,
      });
      rulesByClinic.set(cid, list);
    }

    return c.json({
      clinics: clinicsRes.rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        address: String(r.address),
        phone: String(r.phone ?? ''),
        mapUrl: String(r.map_url ?? ''),
        paymentInstructions: String(r.payment_instructions ?? ''),
        qrCodeKey: r.qr_code_key ? String(r.qr_code_key) : null,
        isActive: Number(r.is_active) === 1,
        sortOrder: Number(r.sort_order),
        rules: rulesByClinic.get(String(r.id)) ?? [],
      })),
    });
  });

  // --- Public: Serve a clinic's GCash / payment QR code image ---
  app.get('/api/clinics/:id/qr', async (c) => {
    const id = c.req.param('id');
    const res = await db.execute({
      sql: `SELECT qr_code_key FROM clinics WHERE id = ?`,
      args: [id],
    });
    const key = res.rows[0]?.qr_code_key ? String(res.rows[0].qr_code_key) : '';
    if (!key || !isSafeProofKey(key)) {
      return c.json({ error: 'QR code not found.' }, 404);
    }
    const result = await storage.get(key);
    if (!result) {
      return c.json({ error: 'QR code image not found.' }, 404);
    }
    return new Response(new Uint8Array(result.data), {
      status: 200,
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'public, max-age=300',
      },
    });
  });

  // --- Public: Services (optional ?clinicId= resolves per-clinic availability & pricing) ---
  app.get('/api/services', async (c) => {
    const clinicId = c.req.query('clinicId');
    const bookableOnly = c.req.query('bookableOnly') === '1' || c.req.query('bookableOnly') === 'true';

    if (clinicId && clinicId !== 'all') {
      const res = await db.execute({
        sql: `SELECT s.id, s.category, s.name, s.description,
                     COALESCE(cs.duration_minutes, s.duration_minutes) AS duration_minutes,
                     COALESCE(cs.price_php, s.price_php) AS price_php,
                     CASE WHEN cs.price_php IS NOT NULL THEN cs.price_max_php ELSE s.price_max_php END AS price_max_php,
                     COALESCE(cs.price_unit, s.price_unit) AS price_unit,
                     COALESCE(cs.remarks, s.remarks) AS remarks,
                     COALESCE(cs.deposit_php, s.deposit_php) AS deposit_php,
                     COALESCE(cs.is_bookable, s.is_bookable) AS is_bookable,
                     s.is_active, s.sort_order
              FROM services s
              LEFT JOIN clinic_services cs
                ON cs.service_id = s.id AND cs.clinic_id = ?
              WHERE s.is_active = 1
                AND COALESCE(cs.is_available, 0) = 1
                ${bookableOnly ? 'AND COALESCE(cs.is_bookable, s.is_bookable) = 1' : ''}
              ORDER BY s.sort_order ASC, s.name ASC`,
        args: [clinicId],
      });
      return c.json({
        services: res.rows.map((r) => ({
          id: String(r.id),
          category: String(r.category ?? 'General'),
          name: String(r.name),
          description: String(r.description ?? ''),
          durationMinutes: Number(r.duration_minutes),
          pricePhp: Number(r.price_php),
          priceMaxPhp: r.price_max_php === null ? null : Number(r.price_max_php),
          priceUnit: String(r.price_unit ?? ''),
          remarks: String(r.remarks ?? ''),
          depositPhp: Number(r.deposit_php),
          isBookable: Number(r.is_bookable) === 1,
          isActive: Number(r.is_active) === 1,
          sortOrder: Number(r.sort_order),
        })),
      });
    }

    const [servicesRes, clinicsRes, overridesRes] = await Promise.all([
      db.execute(
        `SELECT id, category, name, description, duration_minutes,
                price_php, price_max_php, price_unit, remarks, deposit_php,
                is_bookable, is_active, sort_order
         FROM services
         WHERE is_active = 1
         ORDER BY sort_order ASC, name ASC`,
      ),
      db.execute(`SELECT id, name FROM clinics WHERE is_active = 1 ORDER BY sort_order ASC, name ASC`),
      db.execute(
        `SELECT clinic_id, service_id, is_available, price_php, price_max_php,
                price_unit, remarks, deposit_php, is_bookable
         FROM clinic_services`,
      ),
    ]);

    const activeClinics = clinicsRes.rows.map((r) => ({ id: String(r.id), name: String(r.name) }));
    const overrideMap = new Map<
      string,
      {
        isAvailable: boolean;
        pricePhp: number | null;
        priceMaxPhp: number | null;
        priceUnit: string | null;
        remarks: string | null;
        depositPhp: number | null;
        isBookable: boolean | null;
      }
    >();
    for (const o of overridesRes.rows) {
      overrideMap.set(`${String(o.clinic_id)}::${String(o.service_id)}`, {
        isAvailable: Number(o.is_available) === 1,
        pricePhp: o.price_php === null ? null : Number(o.price_php),
        priceMaxPhp: o.price_max_php === null ? null : Number(o.price_max_php),
        priceUnit: o.price_unit === null ? null : String(o.price_unit),
        remarks: o.remarks === null ? null : String(o.remarks),
        depositPhp: o.deposit_php === null ? null : Number(o.deposit_php),
        isBookable: o.is_bookable === null ? null : Number(o.is_bookable) === 1,
      });
    }

    return c.json({
      services: servicesRes.rows.map((r) => {
        const sid = String(r.id);
        const basePrice = Number(r.price_php);
        const basePriceMax = r.price_max_php === null ? null : Number(r.price_max_php);
        const baseUnit = String(r.price_unit ?? '');
        const baseRemarks = String(r.remarks ?? '');
        const baseDeposit = Number(r.deposit_php);
        const baseBookable = Number(r.is_bookable) === 1;

        const offeredPrices: number[] = [];
        const offeredDeposits: number[] = [];
        const offeredClinicIds: string[] = [];
        const clinicPricing: Array<{
          clinicId: string;
          clinicName: string;
          pricePhp: number;
          priceMaxPhp: number | null;
          priceUnit: string;
          remarks: string;
          depositPhp: number;
          isBookable: boolean;
        }> = [];

        for (const clinic of activeClinics) {
          const ov = overrideMap.get(`${clinic.id}::${sid}`);
          // Opt-in: only clinics explicitly enabled (is_available = 1) offer the service
          if (!ov || !ov.isAvailable) continue;
          const resolvedPrice = ov.pricePhp ?? basePrice;
          const resolvedPriceMax = ov.pricePhp !== null ? ov.priceMaxPhp : basePriceMax;
          const resolvedUnit = ov.priceUnit ?? baseUnit;
          const resolvedRemarks = ov.remarks ?? baseRemarks;
          const resolvedDeposit = ov.depositPhp ?? baseDeposit;
          const resolvedBookable = ov.isBookable ?? baseBookable;
          if (bookableOnly && !resolvedBookable) continue;
          offeredClinicIds.push(clinic.id);
          offeredPrices.push(resolvedPrice);
          if (resolvedPriceMax !== null) offeredPrices.push(resolvedPriceMax);
          offeredDeposits.push(resolvedDeposit);
          clinicPricing.push({
            clinicId: clinic.id,
            clinicName: clinic.name,
            pricePhp: resolvedPrice,
            priceMaxPhp: resolvedPriceMax,
            priceUnit: resolvedUnit,
            remarks: resolvedRemarks,
            depositPhp: resolvedDeposit,
            isBookable: resolvedBookable,
          });
        }

        const minPricePhp = offeredPrices.length > 0 ? Math.min(...offeredPrices) : basePrice;
        const maxPricePhp =
          offeredPrices.length > 0 ? Math.max(...offeredPrices) : (basePriceMax ?? basePrice);
        const minDepositPhp = offeredDeposits.length > 0 ? Math.min(...offeredDeposits) : baseDeposit;
        const maxDepositPhp = offeredDeposits.length > 0 ? Math.max(...offeredDeposits) : baseDeposit;

        return {
          id: sid,
          category: String(r.category ?? 'General'),
          name: String(r.name),
          description: String(r.description ?? ''),
          durationMinutes: Number(r.duration_minutes),
          pricePhp: basePrice,
          priceMaxPhp: basePriceMax,
          priceUnit: baseUnit,
          remarks: baseRemarks,
          depositPhp: baseDeposit,
          isBookable: baseBookable,
          minPricePhp,
          maxPricePhp,
          minDepositPhp,
          maxDepositPhp,
          clinicIds: offeredClinicIds,
          clinicPricing,
          isActive: Number(r.is_active) === 1,
          sortOrder: Number(r.sort_order),
        };
      }),
    });
  });

  // --- Public: Availability for a clinic, date, and optional service(s) combined duration ---
  app.get('/api/availability', async (c) => {
    const clinicId = c.req.query('clinicId');
    const date = c.req.query('date');
    const serviceIds = parseUniqueServiceIds(c.req.query('serviceIds'), c.req.query('serviceId'));
    if (!clinicId || !date || !DATE_RE.test(date)) {
      return c.json({ error: 'Valid clinicId and date (YYYY-MM-DD) are required.' }, 400);
    }
    let durationMinutes: number | undefined;
    if (serviceIds.length > 0) {
      const placeholders = serviceIds.map(() => '?').join(',');
      const sRes = await db.execute({
        sql: `SELECT COALESCE(cs.duration_minutes, s.duration_minutes) AS duration_minutes
              FROM services s
              LEFT JOIN clinic_services cs
                ON cs.service_id = s.id AND cs.clinic_id = ?
              WHERE s.id IN (${placeholders})`,
        args: [clinicId, ...serviceIds],
      });
      if (sRes.rows.length > 0) {
        durationMinutes = sRes.rows.reduce((sum, r) => sum + Number(r.duration_minutes), 0);
      }
    }
    const slots = await getSlotsForDate(db, clinicId, date, durationMinutes);
    return c.json({ clinicId, date, totalDurationMinutes: durationMinutes ?? null, slots });
  });

  // --- Public: Month availability indicators (per clinic or across all active clinics) ---
  app.get('/api/availability/month', async (c) => {
    const clinicId = c.req.query('clinicId');
    const month = c.req.query('month');
    if (!month || !MONTH_RE.test(month)) {
      return c.json({ error: 'Valid month (YYYY-MM) is required.' }, 400);
    }
    if (!clinicId || clinicId === 'all') {
      const days = await getMonthAvailabilityAllClinics(db, month);
      return c.json({ clinicId: 'all', month, days });
    }
    const days = await getMonthAvailability(db, clinicId, month);
    return c.json({ clinicId, month, days });
  });

  // --- Public: Lookup booking status by reference code (non-sensitive fields only) ---
  app.get('/api/appointments/lookup', async (c) => {
    const ref = (c.req.query('ref') ?? '').trim().toUpperCase();
    if (!ref || ref.length < 4) {
      return c.json({ error: 'Please enter a valid booking reference code.' }, 400);
    }

    const res = await db.execute({
      sql: `SELECT a.id, a.reference_code, a.appointment_date, a.start_time, a.status,
                   c.name AS clinic_name, c.address AS clinic_address,
                   s.name AS service_name,
                   COALESCE(a.price_php, s.price_php) AS price_php,
                   a.price_max_php,
                   COALESCE(a.deposit_php, s.deposit_php) AS deposit_php,
                   COALESCE(a.duration_minutes, s.duration_minutes) AS duration_minutes
            FROM appointments a
            JOIN clinics c ON c.id = a.clinic_id
            JOIN services s ON s.id = a.service_id
            WHERE UPPER(a.reference_code) = ?`,
      args: [ref],
    });

    const row = res.rows[0];
    if (!row) {
      return c.json({ error: 'No booking found with that reference code.' }, 404);
    }

    const aid = String(row.id);
    const itemsMap = await loadAppointmentServicesMap(db, [aid]);
    const items = itemsMap.get(aid) ?? [];
    const displayServiceName =
      items.length > 0 ? items.map((i) => i.serviceName).join(', ') : String(row.service_name);

    return c.json({
      appointment: {
        referenceCode: String(row.reference_code),
        status: String(row.status),
        appointmentDate: String(row.appointment_date),
        startTime: String(row.start_time),
        clinicName: String(row.clinic_name),
        clinicAddress: String(row.clinic_address),
        serviceName: displayServiceName,
        services: items,
        durationMinutes: Number(row.duration_minutes),
        pricePhp: Number(row.price_php),
        priceMaxPhp: row.price_max_php === null ? null : Number(row.price_max_php),
        depositPhp: Number(row.deposit_php),
      },
    });
  });

  // --- Public: Book appointment + upload proof of payment (locks slot as pending) ---
  app.post('/api/appointments', async (c) => {
    const body = await c.req.parseBody({ all: true });
    const rawProof = body['paymentProof'];
    const proof = Array.isArray(rawProof) ? rawProof[0] : rawProof;
    const strField = (key: string): string => {
      const v = body[key];
      return typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : '';
    };

    const serviceIds = parseUniqueServiceIds(body['serviceIds'], body['serviceId']);

    const parsed = AppointmentFieldsSchema.safeParse({
      clinicId: strField('clinicId'),
      serviceIds,
      patientName: strField('patientName'),
      patientEmail: strField('patientEmail'),
      patientPhone: strField('patientPhone'),
      appointmentDate: strField('appointmentDate'),
      startTime: strField('startTime'),
      notes: strField('notes'),
      paymentReference: strField('paymentReference'),
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      return c.json(
        { error: firstIssue || 'Please check your booking details.', details: parsed.error.flatten() },
        400,
      );
    }

    if (!(proof instanceof File) || proof.size === 0) {
      return c.json({ error: 'Proof of payment screenshot is required.' }, 400);
    }

    const ext = ALLOWED_IMAGE_TYPES[proof.type.toLowerCase()];
    if (!ext) {
      return c.json({ error: 'Proof of payment must be a JPG, PNG, or WebP image.' }, 400);
    }

    if (proof.size > MAX_PROOF_BYTES) {
      return c.json({ error: 'Proof of payment image must be 5 MB or smaller.' }, 413);
    }

    const data = parsed.data;

    // Verify clinic exists and is active
    const clinicRes = await db.execute({
      sql: `SELECT id, name, address FROM clinics WHERE id = ? AND is_active = 1`,
      args: [data.clinicId],
    });
    if (!clinicRes.rows[0]) {
      return c.json({ error: 'Selected clinic is not available.' }, 400);
    }

    // Resolve all selected services against clinic overrides in 1 query
    const placeholders = data.serviceIds.map(() => '?').join(',');
    const serviceRes = await db.execute({
      sql: `SELECT s.id, s.name,
                   COALESCE(cs.is_available, 0) AS is_available,
                   COALESCE(cs.is_bookable, s.is_bookable) AS is_bookable,
                   COALESCE(cs.duration_minutes, s.duration_minutes) AS duration_minutes,
                   COALESCE(cs.price_php, s.price_php) AS price_php,
                   CASE WHEN cs.price_php IS NOT NULL THEN cs.price_max_php ELSE s.price_max_php END AS price_max_php,
                   COALESCE(cs.price_unit, s.price_unit) AS price_unit,
                   COALESCE(cs.remarks, s.remarks) AS remarks,
                   COALESCE(cs.deposit_php, s.deposit_php) AS deposit_php
            FROM services s
            LEFT JOIN clinic_services cs
              ON cs.service_id = s.id AND cs.clinic_id = ?
            WHERE s.id IN (${placeholders}) AND s.is_active = 1`,
      args: [data.clinicId, ...data.serviceIds],
    });

    const serviceById = new Map<string, AppointmentServiceItem & { isAvailable: boolean; isBookable: boolean }>();
    for (const r of serviceRes.rows) {
      serviceById.set(String(r.id), {
        serviceId: String(r.id),
        serviceName: String(r.name),
        pricePhp: Number(r.price_php),
        priceMaxPhp: r.price_max_php === null ? null : Number(r.price_max_php),
        priceUnit: String(r.price_unit ?? ''),
        remarks: String(r.remarks ?? ''),
        depositPhp: Number(r.deposit_php),
        durationMinutes: Number(r.duration_minutes),
        isAvailable: Number(r.is_available) === 1,
        isBookable: Number(r.is_bookable) === 1,
      });
    }

    const orderedServices: AppointmentServiceItem[] = [];
    for (const sid of data.serviceIds) {
      const item = serviceById.get(sid);
      if (!item) {
        return c.json({ error: 'One or more selected services are not available.' }, 400);
      }
      if (!item.isAvailable) {
        return c.json({ error: `"${item.serviceName}" is not offered at this clinic.` }, 400);
      }
      if (!item.isBookable) {
        return c.json({ error: `"${item.serviceName}" is a pricelist add-on and cannot be booked online.` }, 400);
      }
      orderedServices.push({
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        pricePhp: item.pricePhp,
        priceMaxPhp: item.priceMaxPhp,
        priceUnit: item.priceUnit,
        remarks: item.remarks,
        depositPhp: item.depositPhp,
        durationMinutes: item.durationMinutes,
      });
    }

    const totalDuration = orderedServices.reduce((sum, s) => sum + s.durationMinutes, 0);
    const totalPriceMin = orderedServices.reduce((sum, s) => sum + s.pricePhp, 0);
    const hasAnyRange = orderedServices.some((s) => s.priceMaxPhp !== null && s.priceMaxPhp > s.pricePhp);
    const totalPriceMax = hasAnyRange
      ? orderedServices.reduce((sum, s) => sum + (s.priceMaxPhp ?? s.pricePhp), 0)
      : null;

    // Flat reservation deposit from app_settings (default ₱300)
    const bookingDepositPhp = await getBookingDepositPhp(db);

    // Check combined duration fits cleanly and doesn't overlap any active booking at ANY clinic
    const slots = await getSlotsForDate(db, data.clinicId, data.appointmentDate, totalDuration);
    const matching = slots.find((s) => s.time === data.startTime);
    if (!matching || matching.status !== 'open') {
      return c.json(
        { error: 'That time slot overlaps another booking or does not have enough time for all selected services. Please pick another open time.' },
        409,
      );
    }

    const proofKey = `${randomUUID()}${ext}`;
    const bytes = new Uint8Array(await proof.arrayBuffer());
    await storage.save(proofKey, bytes, proof.type.toLowerCase());

    const id = randomUUID();
    const referenceCode = generateReferenceCode();
    const primaryServiceId = orderedServices[0].serviceId;

    try {
      await db.batch(
        [
          {
            sql: `INSERT INTO appointments (
                    id, reference_code, clinic_id, service_id, patient_name, patient_email, patient_phone,
                    appointment_date, start_time, status, notes, payment_proof_key, payment_reference,
                    price_php, price_max_php, deposit_php, duration_minutes
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              id,
              referenceCode,
              data.clinicId,
              primaryServiceId,
              data.patientName,
              data.patientEmail,
              data.patientPhone,
              data.appointmentDate,
              data.startTime,
              data.notes,
              proofKey,
              data.paymentReference,
              totalPriceMin,
              totalPriceMax,
              bookingDepositPhp,
              totalDuration,
            ],
          },
          ...orderedServices.map((item, idx) => ({
            sql: `INSERT INTO appointment_services (
                    appointment_id, service_id, service_name, price_php, price_max_php,
                    price_unit, remarks, deposit_php, duration_minutes, sort_order
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              id,
              item.serviceId,
              item.serviceName,
              item.pricePhp,
              item.priceMaxPhp,
              item.priceUnit,
              item.remarks,
              item.depositPhp,
              item.durationMinutes,
              idx,
            ],
          })),
        ],
        'write',
      );
    } catch (err: unknown) {
      await storage.delete(proofKey);
      const message = String((err as Error)?.message ?? '');
      if (message.includes('UNIQUE') || message.includes('constraint')) {
        return c.json(
          { error: 'That time slot was just reserved by another patient. Please pick another time.' },
          409,
        );
      }
      throw err;
    }

    return c.json(
      {
        appointment: {
          id,
          referenceCode,
          status: 'pending',
          clinicName: String(clinicRes.rows[0].name),
          clinicAddress: String(clinicRes.rows[0].address),
          serviceName: orderedServices.map((s) => s.serviceName).join(', '),
          services: orderedServices,
          durationMinutes: totalDuration,
          pricePhp: totalPriceMin,
          priceMaxPhp: totalPriceMax,
          depositPhp: bookingDepositPhp,
          appointmentDate: data.appointmentDate,
          startTime: data.startTime,
          patientName: data.patientName,
        },
      },
      201,
    );
  });

  // --- Admin: Login / Logout / Session ---
  app.post('/api/admin/login', async (c) => {
    const json = await c.req.json().catch(() => null);
    const password = typeof json?.password === 'string' ? json.password : '';
    if (!password || !(await verifyAdminPassword(db, password, adminPassword))) {
      return c.json({ error: 'Invalid admin PIN or password.' }, 401);
    }

    const { token, expiresAt } = await createAdminSession(db);
    setCookie(c, ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return c.json({ token, expiresAt });
  });

  app.post('/api/admin/logout', async (c) => {
    const token = extractSessionToken(c);
    if (token) {
      await deleteAdminSession(db, token);
    }
    deleteCookie(c, ADMIN_SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  // Auth middleware for all other /api/admin/* routes
  app.use('/api/admin/*', async (c, next) => {
    const path = c.req.path;
    if (path === '/api/admin/login' || path === '/api/admin/logout') {
      return next();
    }
    const token = extractSessionToken(c);
    const valid = await isValidAdminSession(db, token);
    if (!valid) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    return next();
  });

  app.get('/api/admin/me', (c) => c.json({ authenticated: true }));

  app.put('/api/admin/password', async (c) => {
    const json = await c.req.json().catch(() => null);
    const currentPassword = typeof json?.currentPassword === 'string' ? json.currentPassword : '';
    const newPassword = typeof json?.newPassword === 'string' ? json.newPassword.trim() : '';

    if (!currentPassword || !(await verifyAdminPassword(db, currentPassword, adminPassword))) {
      return c.json({ error: 'Current PIN / password is incorrect.' }, 401);
    }
    if (newPassword.length < 4 || newPassword.length > 64) {
      return c.json({ error: 'New PIN / password must be between 4 and 64 characters.' }, 400);
    }

    await setAdminPassword(db, newPassword);
    return c.json({ ok: true });
  });

  app.get('/api/admin/settings', async (c) => {
    const bookingDepositPhp = await getBookingDepositPhp(db);
    return c.json({ bookingDepositPhp, maxServicesPerAppointment: MAX_SERVICES_PER_APPOINTMENT });
  });

  app.put('/api/admin/settings', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = SettingsSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid settings value.', details: parsed.error.flatten() }, 400);
    }
    await db.execute({
      sql: `INSERT INTO app_settings (key, value, updated_at)
            VALUES (?, ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      args: [BOOKING_DEPOSIT_SETTING_KEY, String(parsed.data.bookingDepositPhp)],
    });
    return c.json({ ok: true, bookingDepositPhp: parsed.data.bookingDepositPhp });
  });

  // --- Admin: Proof-of-payment image (auth-gated) ---
  app.get('/api/admin/proofs/:key', async (c) => {
    const key = c.req.param('key');
    if (!isSafeProofKey(key)) {
      return c.json({ error: 'Invalid proof key' }, 400);
    }
    const result = await storage.get(key);
    if (!result) {
      return c.json({ error: 'Proof image not found' }, 404);
    }
    return new Response(new Uint8Array(result.data), {
      status: 200,
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'private, max-age=300',
      },
    });
  });

  // --- Admin: Appointments ---
  app.get('/api/admin/appointments', async (c) => {
    const statusFilter = c.req.query('status');
    const clinicFilter = c.req.query('clinicId');
    const dateFilter = c.req.query('date');
    const monthFilter = c.req.query('month');

    const listConditions: string[] = [];
    const listArgs: string[] = [];
    const scopeConditions: string[] = [];
    const scopeArgs: string[] = [];

    if (clinicFilter && clinicFilter !== 'all') {
      listConditions.push('a.clinic_id = ?');
      listArgs.push(clinicFilter);
      scopeConditions.push('clinic_id = ?');
      scopeArgs.push(clinicFilter);
    }
    if (dateFilter && DATE_RE.test(dateFilter)) {
      listConditions.push('a.appointment_date = ?');
      listArgs.push(dateFilter);
      scopeConditions.push('appointment_date = ?');
      scopeArgs.push(dateFilter);
    } else if (monthFilter && MONTH_RE.test(monthFilter)) {
      listConditions.push('a.appointment_date LIKE ?');
      listArgs.push(`${monthFilter}-%`);
      scopeConditions.push('appointment_date LIKE ?');
      scopeArgs.push(`${monthFilter}-%`);
    }
    if (statusFilter && statusFilter !== 'all') {
      listConditions.push('a.status = ?');
      listArgs.push(statusFilter);
    }

    const where = listConditions.length > 0 ? `WHERE ${listConditions.join(' AND ')}` : '';
    const listRes = await db.execute({
      sql: `SELECT a.id, a.reference_code, a.clinic_id, c.name AS clinic_name, a.service_id,
                   s.name AS service_name,
                   COALESCE(a.price_php, s.price_php) AS price_php,
                   a.price_max_php,
                   COALESCE(a.deposit_php, s.deposit_php) AS deposit_php,
                   COALESCE(a.duration_minutes, s.duration_minutes) AS duration_minutes,
                   a.patient_name, a.patient_email, a.patient_phone,
                   a.appointment_date, a.start_time, a.status, a.notes,
                   a.payment_proof_key, a.payment_reference, a.created_at, a.updated_at
            FROM appointments a
            JOIN clinics c ON c.id = a.clinic_id
            JOIN services s ON s.id = a.service_id
            ${where}
            ORDER BY a.appointment_date ASC, a.start_time ASC`,
      args: listArgs,
    });

    const appointmentIds = listRes.rows.map((r) => String(r.id));
    const itemsByAppt = await loadAppointmentServicesMap(db, appointmentIds);

    const today = getClinicNowParts().dateStr;
    const scopeWhere = scopeConditions.length > 0 ? `WHERE ${scopeConditions.join(' AND ')}` : '';
    const countRes = await db.execute({
      sql: `SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
              SUM(CASE WHEN appointment_date = ? AND status IN ('pending', 'confirmed') THEN 1 ELSE 0 END) AS today
            FROM appointments
            ${scopeWhere}`,
      args: [today, ...scopeArgs],
    });
    const counts = countRes.rows[0];

    return c.json({
      appointments: listRes.rows.map((r) => {
        const aid = String(r.id);
        const items = itemsByAppt.get(aid) ?? [];
        const serviceName =
          items.length > 0 ? items.map((i) => i.serviceName).join(', ') : String(r.service_name);
        return {
          id: aid,
          referenceCode: String(r.reference_code),
          clinicId: String(r.clinic_id),
          clinicName: String(r.clinic_name),
          serviceId: String(r.service_id),
          serviceName,
          services: items,
          durationMinutes: Number(r.duration_minutes),
          pricePhp: Number(r.price_php),
          priceMaxPhp: r.price_max_php === null ? null : Number(r.price_max_php),
          depositPhp: Number(r.deposit_php),
          patientName: String(r.patient_name),
          patientEmail: String(r.patient_email),
          patientPhone: String(r.patient_phone),
          appointmentDate: String(r.appointment_date),
          startTime: String(r.start_time),
          status: String(r.status),
          notes: String(r.notes ?? ''),
          paymentProofKey: String(r.payment_proof_key),
          paymentReference: String(r.payment_reference ?? ''),
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        };
      }),
      counts: {
        total: Number(counts?.total ?? 0),
        pending: Number(counts?.pending ?? 0),
        confirmed: Number(counts?.confirmed ?? 0),
        completed: Number(counts?.completed ?? 0),
        rejected: Number(counts?.rejected ?? 0),
        today: Number(counts?.today ?? 0),
      },
    });
  });

  app.patch('/api/admin/appointments/:id', async (c) => {
    const id = c.req.param('id');
    const json = await c.req.json().catch(() => null);
    const parsed = AppointmentStatusSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid status.' }, 400);
    }

    try {
      const res = await db.execute({
        sql: `UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`,
        args: [parsed.data.status, id],
      });
      if (res.rowsAffected === 0) {
        return c.json({ error: 'Appointment not found.' }, 404);
      }
    } catch (err: unknown) {
      const message = String((err as Error)?.message ?? '');
      if (message.includes('UNIQUE') || message.includes('constraint')) {
        return c.json({ error: 'Another active appointment already holds that date and time.' }, 409);
      }
      throw err;
    }

    return c.json({ ok: true, id, status: parsed.data.status });
  });

  app.post('/api/admin/appointments', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = AdminCreateAppointmentSchema.safeParse(json);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      return c.json(
        { error: firstIssue || 'Please check the booking details.', details: parsed.error.flatten() },
        400,
      );
    }

    const data = parsed.data;
    const uniqueServiceIds = Array.from(new Set(data.serviceIds));

    // Verify clinic exists and is active
    const clinicRes = await db.execute({
      sql: `SELECT id, name, address FROM clinics WHERE id = ? AND is_active = 1`,
      args: [data.clinicId],
    });
    if (!clinicRes.rows[0]) {
      return c.json({ error: 'Selected clinic is not available.' }, 400);
    }

    // Resolve all selected services against clinic overrides (allow clinic-offered add-ons for manual booking)
    const placeholders = uniqueServiceIds.map(() => '?').join(',');
    const serviceRes = await db.execute({
      sql: `SELECT s.id, s.name,
                   COALESCE(cs.is_available, 0) AS is_available,
                   COALESCE(cs.duration_minutes, s.duration_minutes) AS duration_minutes,
                   COALESCE(cs.price_php, s.price_php) AS price_php,
                   CASE WHEN cs.price_php IS NOT NULL THEN cs.price_max_php ELSE s.price_max_php END AS price_max_php,
                   COALESCE(cs.price_unit, s.price_unit) AS price_unit,
                   COALESCE(cs.remarks, s.remarks) AS remarks,
                   COALESCE(cs.deposit_php, s.deposit_php) AS deposit_php
            FROM services s
            LEFT JOIN clinic_services cs
              ON cs.service_id = s.id AND cs.clinic_id = ?
            WHERE s.id IN (${placeholders}) AND s.is_active = 1`,
      args: [data.clinicId, ...uniqueServiceIds],
    });

    const serviceById = new Map<string, AppointmentServiceItem & { isAvailable: boolean }>();
    for (const r of serviceRes.rows) {
      serviceById.set(String(r.id), {
        serviceId: String(r.id),
        serviceName: String(r.name),
        pricePhp: Number(r.price_php),
        priceMaxPhp: r.price_max_php === null ? null : Number(r.price_max_php),
        priceUnit: String(r.price_unit ?? ''),
        remarks: String(r.remarks ?? ''),
        depositPhp: Number(r.deposit_php),
        durationMinutes: Number(r.duration_minutes),
        isAvailable: Number(r.is_available) === 1,
      });
    }

    const orderedServices: AppointmentServiceItem[] = [];
    for (const sid of uniqueServiceIds) {
      const item = serviceById.get(sid);
      if (!item) {
        return c.json({ error: 'One or more selected services are not available.' }, 400);
      }
      if (!item.isAvailable) {
        return c.json({ error: `"${item.serviceName}" is not offered at this clinic.` }, 400);
      }
      orderedServices.push({
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        pricePhp: item.pricePhp,
        priceMaxPhp: item.priceMaxPhp,
        priceUnit: item.priceUnit,
        remarks: item.remarks,
        depositPhp: item.depositPhp,
        durationMinutes: item.durationMinutes,
      });
    }

    const totalDuration = orderedServices.reduce((sum, s) => sum + s.durationMinutes, 0);
    const totalPriceMin = orderedServices.reduce((sum, s) => sum + s.pricePhp, 0);
    const hasAnyRange = orderedServices.some((s) => s.priceMaxPhp !== null && s.priceMaxPhp > s.pricePhp);
    const totalPriceMax = hasAnyRange
      ? orderedServices.reduce((sum, s) => sum + (s.priceMaxPhp ?? s.pricePhp), 0)
      : null;

    // Strictly enforce open slots across all clinics to prevent double-booking
    const slots = await getSlotsForDate(db, data.clinicId, data.appointmentDate, totalDuration);
    const matching = slots.find((s) => s.time === data.startTime);
    if (!matching || matching.status !== 'open') {
      return c.json(
        { error: 'That time slot is not open or overlaps another booking. Please pick an open time.' },
        409,
      );
    }

    const id = randomUUID();
    const referenceCode = generateReferenceCode();
    const primaryServiceId = orderedServices[0].serviceId;

    try {
      await db.batch(
        [
          {
            sql: `INSERT INTO appointments (
                    id, reference_code, clinic_id, service_id, patient_name, patient_email, patient_phone,
                    appointment_date, start_time, status, notes, payment_proof_key, payment_reference,
                    price_php, price_max_php, deposit_php, duration_minutes
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?)`,
            args: [
              id,
              referenceCode,
              data.clinicId,
              primaryServiceId,
              data.patientName,
              data.patientEmail,
              data.patientPhone,
              data.appointmentDate,
              data.startTime,
              data.status,
              data.notes,
              data.paymentReference,
              totalPriceMin,
              totalPriceMax,
              data.depositPhp,
              totalDuration,
            ],
          },
          ...orderedServices.map((item, idx) => ({
            sql: `INSERT INTO appointment_services (
                    appointment_id, service_id, service_name, price_php, price_max_php,
                    price_unit, remarks, deposit_php, duration_minutes, sort_order
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              id,
              item.serviceId,
              item.serviceName,
              item.pricePhp,
              item.priceMaxPhp,
              item.priceUnit,
              item.remarks,
              item.depositPhp,
              item.durationMinutes,
              idx,
            ],
          })),
        ],
        'write',
      );
    } catch (err: unknown) {
      const message = String((err as Error)?.message ?? '');
      if (message.includes('UNIQUE') || message.includes('constraint')) {
        return c.json(
          { error: 'That time slot was just reserved by another booking. Please pick another time.' },
          409,
        );
      }
      throw err;
    }

    return c.json(
      {
        appointment: {
          id,
          referenceCode,
          status: data.status,
          clinicName: String(clinicRes.rows[0].name),
          clinicAddress: String(clinicRes.rows[0].address),
          serviceName: orderedServices.map((s) => s.serviceName).join(', '),
          services: orderedServices,
          durationMinutes: totalDuration,
          pricePhp: totalPriceMin,
          priceMaxPhp: totalPriceMax,
          depositPhp: data.depositPhp,
          appointmentDate: data.appointmentDate,
          startTime: data.startTime,
          patientName: data.patientName,
        },
      },
      201,
    );
  });

  app.delete('/api/admin/appointments/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await db.execute({
      sql: `SELECT id, status, payment_proof_key FROM appointments WHERE id = ?`,
      args: [id],
    });
    const row = existing.rows[0];
    if (!row) {
      return c.json({ error: 'Appointment not found.' }, 404);
    }

    const status = String(row.status);
    if (!DELETABLE_APPOINTMENT_STATUSES.has(status)) {
      return c.json(
        { error: 'Only completed, rejected, or cancelled appointments can be deleted.' },
        409,
      );
    }

    const proofKey = String(row.payment_proof_key ?? '');

    await db.batch(
      [
        { sql: `DELETE FROM appointment_services WHERE appointment_id = ?`, args: [id] },
        { sql: `DELETE FROM appointments WHERE id = ?`, args: [id] },
      ],
      'write',
    );

    if (proofKey && isSafeProofKey(proofKey)) {
      await storage.delete(proofKey).catch(() => {});
    }

    return c.json({ ok: true, id });
  });

  // --- Admin: Clinics CRUD ---
  app.get('/api/admin/clinics', async (c) => {
    const res = await db.execute(
      `SELECT id, name, address, phone, map_url, payment_instructions, qr_code_key, is_active, sort_order
       FROM clinics
       ORDER BY sort_order ASC, name ASC`,
    );
    return c.json({
      clinics: res.rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        address: String(r.address),
        phone: String(r.phone ?? ''),
        mapUrl: String(r.map_url ?? ''),
        paymentInstructions: String(r.payment_instructions ?? ''),
        qrCodeKey: r.qr_code_key ? String(r.qr_code_key) : null,
        isActive: Number(r.is_active) === 1,
        sortOrder: Number(r.sort_order),
      })),
    });
  });

  app.post('/api/admin/clinics/:id/qr', async (c) => {
    const id = c.req.param('id');
    const existing = await db.execute({
      sql: `SELECT id, qr_code_key FROM clinics WHERE id = ?`,
      args: [id],
    });
    if (!existing.rows[0]) {
      return c.json({ error: 'Clinic not found.' }, 404);
    }

    const body = await c.req.parseBody();
    const file = body['qrImage'];
    if (!(file instanceof File) || file.size === 0) {
      return c.json({ error: 'QR code image file is required.' }, 400);
    }
    const ext = ALLOWED_IMAGE_TYPES[file.type.toLowerCase()];
    if (!ext) {
      return c.json({ error: 'QR code must be a JPG, PNG, or WebP image.' }, 400);
    }
    if (file.size > MAX_PROOF_BYTES) {
      return c.json({ error: 'QR code image must be 5 MB or smaller.' }, 413);
    }

    const newKey = `qr-${randomUUID()}${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await storage.save(newKey, bytes, file.type.toLowerCase());

    await db.execute({
      sql: `UPDATE clinics SET qr_code_key = ? WHERE id = ?`,
      args: [newKey, id],
    });

    const oldKey = existing.rows[0].qr_code_key ? String(existing.rows[0].qr_code_key) : '';
    if (oldKey && isSafeProofKey(oldKey)) {
      await storage.delete(oldKey);
    }

    return c.json({ ok: true, qrCodeKey: newKey }, 200);
  });

  app.delete('/api/admin/clinics/:id/qr', async (c) => {
    const id = c.req.param('id');
    const existing = await db.execute({
      sql: `SELECT qr_code_key FROM clinics WHERE id = ?`,
      args: [id],
    });
    if (!existing.rows[0]) {
      return c.json({ error: 'Clinic not found.' }, 404);
    }
    const oldKey = existing.rows[0].qr_code_key ? String(existing.rows[0].qr_code_key) : '';
    await db.execute({ sql: `UPDATE clinics SET qr_code_key = NULL WHERE id = ?`, args: [id] });
    if (oldKey && isSafeProofKey(oldKey)) {
      await storage.delete(oldKey);
    }
    return c.json({ ok: true });
  });

  app.post('/api/admin/clinics', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = ClinicSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid clinic details.', details: parsed.error.flatten() }, 400);
    }
    const id = `clinic-${randomUUID().slice(0, 8)}`;
    const d = parsed.data;
    await db.execute({
      sql: `INSERT INTO clinics (id, name, address, phone, map_url, payment_instructions, is_active, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, d.name, d.address, d.phone, d.mapUrl, d.paymentInstructions, d.isActive ? 1 : 0, d.sortOrder],
    });
    // Create default Mon-Fri schedule rows for the new clinic
    await seedDefaultClinicRules(db, id, [1, 2, 3, 4, 5]);
    return c.json({ id, ...d }, 201);
  });

  app.put('/api/admin/clinics/:id', async (c) => {
    const id = c.req.param('id');
    const json = await c.req.json().catch(() => null);
    const parsed = ClinicSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid clinic details.', details: parsed.error.flatten() }, 400);
    }
    const d = parsed.data;
    const res = await db.execute({
      sql: `UPDATE clinics
            SET name = ?, address = ?, phone = ?, map_url = ?, payment_instructions = ?, is_active = ?, sort_order = ?
            WHERE id = ?`,
      args: [d.name, d.address, d.phone, d.mapUrl, d.paymentInstructions, d.isActive ? 1 : 0, d.sortOrder, id],
    });
    if (res.rowsAffected === 0) {
      return c.json({ error: 'Clinic not found.' }, 404);
    }
    return c.json({ id, ...d });
  });

  app.delete('/api/admin/clinics/:id', async (c) => {
    const id = c.req.param('id');
    // Soft-deactivate if clinic has appointments so history stays intact
    const countRes = await db.execute({
      sql: `SELECT COUNT(*) AS count FROM appointments WHERE clinic_id = ?`,
      args: [id],
    });
    if (Number(countRes.rows[0]?.count ?? 0) > 0) {
      await db.execute({ sql: `UPDATE clinics SET is_active = 0 WHERE id = ?`, args: [id] });
      return c.json({ ok: true, deactivated: true });
    }
    const res = await db.execute({ sql: `DELETE FROM clinics WHERE id = ?`, args: [id] });
    if (res.rowsAffected === 0) {
      return c.json({ error: 'Clinic not found.' }, 404);
    }
    return c.json({ ok: true, deleted: true });
  });

  // --- Admin: Services CRUD ---
  app.get('/api/admin/services', async (c) => {
    const res = await db.execute(
      `SELECT id, category, name, description, duration_minutes,
              price_php, price_max_php, price_unit, remarks, deposit_php,
              is_bookable, is_active, sort_order
       FROM services ORDER BY sort_order ASC, name ASC`,
    );
    return c.json({
      services: res.rows.map((r) => ({
        id: String(r.id),
        category: String(r.category ?? 'General'),
        name: String(r.name),
        description: String(r.description ?? ''),
        durationMinutes: Number(r.duration_minutes),
        pricePhp: Number(r.price_php),
        priceMaxPhp: r.price_max_php === null ? null : Number(r.price_max_php),
        priceUnit: String(r.price_unit ?? ''),
        remarks: String(r.remarks ?? ''),
        depositPhp: Number(r.deposit_php),
        isBookable: Number(r.is_bookable) === 1,
        isActive: Number(r.is_active) === 1,
        sortOrder: Number(r.sort_order),
      })),
    });
  });

  app.post('/api/admin/services', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = ServiceSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid service details.', details: parsed.error.flatten() }, 400);
    }
    const id = `srv-${randomUUID().slice(0, 8)}`;
    const d = parsed.data;
    await db.execute({
      sql: `INSERT INTO services (
              id, category, name, description, duration_minutes,
              price_php, price_max_php, price_unit, remarks, deposit_php,
              is_bookable, is_active, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        d.category,
        d.name,
        d.description,
        d.durationMinutes,
        d.pricePhp,
        d.priceMaxPhp,
        d.priceUnit,
        d.remarks,
        d.depositPhp,
        d.isBookable ? 1 : 0,
        d.isActive ? 1 : 0,
        d.sortOrder,
      ],
    });
    return c.json({ id, ...d }, 201);
  });

  app.put('/api/admin/services/:id', async (c) => {
    const id = c.req.param('id');
    const json = await c.req.json().catch(() => null);
    const parsed = ServiceSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid service details.', details: parsed.error.flatten() }, 400);
    }
    const d = parsed.data;
    const res = await db.execute({
      sql: `UPDATE services
            SET category = ?, name = ?, description = ?, duration_minutes = ?,
                price_php = ?, price_max_php = ?, price_unit = ?, remarks = ?,
                deposit_php = ?, is_bookable = ?, is_active = ?, sort_order = ?
            WHERE id = ?`,
      args: [
        d.category,
        d.name,
        d.description,
        d.durationMinutes,
        d.pricePhp,
        d.priceMaxPhp,
        d.priceUnit,
        d.remarks,
        d.depositPhp,
        d.isBookable ? 1 : 0,
        d.isActive ? 1 : 0,
        d.sortOrder,
        id,
      ],
    });
    if (res.rowsAffected === 0) {
      return c.json({ error: 'Service not found.' }, 404);
    }
    return c.json({ id, ...d });
  });

  app.delete('/api/admin/services/:id', async (c) => {
    const id = c.req.param('id');
    const [apptCountRes, itemCountRes] = await Promise.all([
      db.execute({ sql: `SELECT COUNT(*) AS count FROM appointments WHERE service_id = ?`, args: [id] }),
      db.execute({ sql: `SELECT COUNT(*) AS count FROM appointment_services WHERE service_id = ?`, args: [id] }),
    ]);
    if (
      Number(apptCountRes.rows[0]?.count ?? 0) > 0 ||
      Number(itemCountRes.rows[0]?.count ?? 0) > 0
    ) {
      await db.execute({ sql: `UPDATE services SET is_active = 0 WHERE id = ?`, args: [id] });
      return c.json({ ok: true, deactivated: true });
    }
    const res = await db.execute({ sql: `DELETE FROM services WHERE id = ?`, args: [id] });
    if (res.rowsAffected === 0) {
      return c.json({ error: 'Service not found.' }, 404);
    }
    return c.json({ ok: true, deleted: true });
  });

  // --- Admin: Per-clinic service availability & pricing overrides ---
  app.get('/api/admin/clinics/:id/services', async (c) => {
    const clinicId = c.req.param('id');
    const clinicCheck = await db.execute({ sql: `SELECT id FROM clinics WHERE id = ?`, args: [clinicId] });
    if (!clinicCheck.rows[0]) {
      return c.json({ error: 'Clinic not found.' }, 404);
    }
    const res = await db.execute({
      sql: `SELECT s.id AS service_id, s.category AS service_category, s.name AS service_name,
                   s.is_active AS service_is_active,
                   s.price_php AS base_price_php,
                   s.price_max_php AS base_price_max_php,
                   s.price_unit AS base_price_unit,
                   s.remarks AS base_remarks,
                   s.deposit_php AS base_deposit_php,
                   s.duration_minutes AS base_duration_minutes,
                   s.is_bookable AS base_is_bookable,
                   COALESCE(cs.is_available, 0) AS is_available,
                   cs.price_php AS override_price_php,
                   cs.price_max_php AS override_price_max_php,
                   cs.price_unit AS override_price_unit,
                   cs.remarks AS override_remarks,
                   cs.deposit_php AS override_deposit_php,
                   cs.duration_minutes AS override_duration_minutes,
                   cs.is_bookable AS override_is_bookable
            FROM services s
            LEFT JOIN clinic_services cs
              ON cs.service_id = s.id AND cs.clinic_id = ?
            ORDER BY s.sort_order ASC, s.name ASC`,
      args: [clinicId],
    });
    return c.json({
      services: res.rows.map((r) => ({
        serviceId: String(r.service_id),
        serviceCategory: String(r.service_category ?? 'General'),
        serviceName: String(r.service_name),
        serviceIsActive: Number(r.service_is_active) === 1,
        basePricePhp: Number(r.base_price_php),
        basePriceMaxPhp: r.base_price_max_php === null ? null : Number(r.base_price_max_php),
        basePriceUnit: String(r.base_price_unit ?? ''),
        baseRemarks: String(r.base_remarks ?? ''),
        baseDepositPhp: Number(r.base_deposit_php),
        baseDurationMinutes: Number(r.base_duration_minutes),
        baseIsBookable: Number(r.base_is_bookable) === 1,
        isAvailable: Number(r.is_available) === 1,
        pricePhp: r.override_price_php === null ? null : Number(r.override_price_php),
        priceMaxPhp: r.override_price_max_php === null ? null : Number(r.override_price_max_php),
        priceUnit: r.override_price_unit === null ? null : String(r.override_price_unit),
        remarks: r.override_remarks === null ? null : String(r.override_remarks),
        depositPhp: r.override_deposit_php === null ? null : Number(r.override_deposit_php),
        durationMinutes:
          r.override_duration_minutes === null ? null : Number(r.override_duration_minutes),
        isBookable: r.override_is_bookable === null ? null : Number(r.override_is_bookable) === 1,
      })),
    });
  });

  app.put('/api/admin/clinics/:id/services', async (c) => {
    const clinicId = c.req.param('id');
    const clinicCheck = await db.execute({ sql: `SELECT id FROM clinics WHERE id = ?`, args: [clinicId] });
    if (!clinicCheck.rows[0]) {
      return c.json({ error: 'Clinic not found.' }, 404);
    }
    const json = await c.req.json().catch(() => null);
    const parsed = ClinicServicesUpdateSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid clinic service settings.', details: parsed.error.flatten() }, 400);
    }

    for (const s of parsed.data.services) {
      await db.execute({
        sql: `INSERT INTO clinic_services (
                clinic_id, service_id, is_available,
                price_php, price_max_php, price_unit, remarks,
                deposit_php, duration_minutes, is_bookable
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(clinic_id, service_id) DO UPDATE SET
                is_available = excluded.is_available,
                price_php = excluded.price_php,
                price_max_php = excluded.price_max_php,
                price_unit = excluded.price_unit,
                remarks = excluded.remarks,
                deposit_php = excluded.deposit_php,
                duration_minutes = excluded.duration_minutes,
                is_bookable = excluded.is_bookable`,
        args: [
          clinicId,
          s.serviceId,
          s.isAvailable ? 1 : 0,
          s.pricePhp ?? null,
          s.priceMaxPhp ?? null,
          s.priceUnit ?? null,
          s.remarks ?? null,
          s.depositPhp ?? null,
          s.durationMinutes ?? null,
          s.isBookable === null || s.isBookable === undefined ? null : s.isBookable ? 1 : 0,
        ],
      });
    }

    return c.json({ ok: true });
  });

  // --- Admin: Availability Rules (per clinic) ---
  app.get('/api/admin/availability-rules', async (c) => {
    const clinicId = c.req.query('clinicId');
    const res = clinicId
      ? await db.execute({
          sql: `SELECT id, clinic_id, day_of_week, start_time, end_time, slot_interval_minutes, is_open
                FROM availability_rules WHERE clinic_id = ? ORDER BY day_of_week ASC`,
          args: [clinicId],
        })
      : await db.execute(
          `SELECT id, clinic_id, day_of_week, start_time, end_time, slot_interval_minutes, is_open
           FROM availability_rules ORDER BY clinic_id ASC, day_of_week ASC`,
        );

    return c.json({
      rules: res.rows.map((r) => ({
        id: String(r.id),
        clinicId: String(r.clinic_id),
        dayOfWeek: Number(r.day_of_week),
        startTime: String(r.start_time),
        endTime: String(r.end_time),
        slotIntervalMinutes: Number(r.slot_interval_minutes),
        isOpen: Number(r.is_open) === 1,
      })),
    });
  });

  app.put('/api/admin/availability-rules', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = AvailabilityRuleUpdateSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid schedule rules.', details: parsed.error.flatten() }, 400);
    }

    const { clinicId, rules } = parsed.data;
    for (const r of rules) {
      await db.execute({
        sql: `INSERT INTO availability_rules (id, clinic_id, day_of_week, start_time, end_time, slot_interval_minutes, is_open)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(clinic_id, day_of_week) DO UPDATE SET
                start_time = excluded.start_time,
                end_time = excluded.end_time,
                slot_interval_minutes = excluded.slot_interval_minutes,
                is_open = excluded.is_open`,
        args: [`${clinicId}-day-${r.dayOfWeek}`, clinicId, r.dayOfWeek, r.startTime, r.endTime, r.slotIntervalMinutes, r.isOpen ? 1 : 0],
      });
    }

    return c.json({ ok: true, clinicId });
  });

  // --- Admin: Blocked Dates ---
  app.get('/api/admin/blocked-dates', async (c) => {
    const res = await db.execute(
      `SELECT b.id, b.clinic_id, c.name AS clinic_name, b.date, b.reason, b.start_time, b.end_time
       FROM blocked_dates b
       LEFT JOIN clinics c ON c.id = b.clinic_id
       ORDER BY b.date ASC, b.start_time ASC`,
    );
    return c.json({
      blockedDates: res.rows.map((r) => ({
        id: String(r.id),
        clinicId: r.clinic_id ? String(r.clinic_id) : null,
        clinicName: r.clinic_name ? String(r.clinic_name) : 'All Clinics',
        date: String(r.date),
        reason: String(r.reason ?? ''),
        startTime: r.start_time ? String(r.start_time) : null,
        endTime: r.end_time ? String(r.end_time) : null,
      })),
    });
  });

  app.post('/api/admin/blocked-dates', async (c) => {
    const json = await c.req.json().catch(() => null);
    const parsed = BlockedDateSchema.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: 'Invalid blocked date.', details: parsed.error.flatten() }, 400);
    }
    const id = `blk-${randomUUID().slice(0, 8)}`;
    const d = parsed.data;
    await db.execute({
      sql: `INSERT INTO blocked_dates (id, clinic_id, date, reason, start_time, end_time)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [id, d.clinicId, d.date, d.reason, d.startTime, d.endTime],
    });
    return c.json({ id, ...d }, 201);
  });

  app.delete('/api/admin/blocked-dates/:id', async (c) => {
    const id = c.req.param('id');
    const res = await db.execute({ sql: `DELETE FROM blocked_dates WHERE id = ?`, args: [id] });
    if (res.rowsAffected === 0) {
      return c.json({ error: 'Blocked date not found.' }, 404);
    }
    return c.json({ ok: true });
  });

  return app;
}
