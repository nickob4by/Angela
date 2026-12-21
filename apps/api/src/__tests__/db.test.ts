import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDb } from '../db.js';
import { initSchema } from '../schema.js';
import { seedDefaults } from '../seed.js';
import { getClinicNowParts, getSlotsForDate } from '../availability.js';
import { createLocalProofStorage, isSafeProofKey } from '../storage.js';

describe('database schema & cross-clinic slot lock', () => {
  it('creates all 10 tables and seeds multi-clinic defaults with Dr. Dental Care Center pricelist', async () => {
    const db = createDb(':memory:');
    await initSchema(db);
    await seedDefaults(db);

    const tables = await db.execute(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    );
    const names = tables.rows.map((r) => String(r.name));
    expect(names).toEqual([
      'admin_sessions',
      'app_blobs',
      'app_settings',
      'appointment_services',
      'appointments',
      'availability_rules',
      'blocked_dates',
      'clinic_services',
      'clinics',
      'services',
    ]);

    const depositSetting = await db.execute(
      `SELECT value FROM app_settings WHERE key = 'booking_deposit_php'`,
    );
    expect(String(depositSetting.rows[0]?.value)).toBe('300');

    const clinics = await db.execute('SELECT id, name FROM clinics ORDER BY sort_order ASC');
    expect(clinics.rows.length).toBe(2);
    expect(String(clinics.rows[0].name)).toBe('Dr. Dental Care Center');

    const services = await db.execute('SELECT COUNT(*) AS count FROM services');
    expect(Number(services.rows[0].count)).toBe(55);

    const clinic1Enabled = await db.execute(
      `SELECT COUNT(*) AS count FROM clinic_services WHERE clinic_id = 'clinic-downtown' AND is_available = 1`,
    );
    expect(Number(clinic1Enabled.rows[0].count)).toBe(55);

    const clinic2Enabled = await db.execute(
      `SELECT COUNT(*) AS count FROM clinic_services WHERE clinic_id = 'clinic-north' AND is_available = 1`,
    );
    expect(Number(clinic2Enabled.rows[0].count)).toBe(0);
  });

  it('prevents double-booking the same date+time even across different clinics', async () => {
    const db = createDb(':memory:');
    await initSchema(db);
    await seedDefaults(db);

    await db.execute({
      sql: `INSERT INTO appointments (
              id, reference_code, clinic_id, service_id, patient_name, patient_email, patient_phone,
              appointment_date, start_time, status, payment_proof_key
            ) VALUES ('a1', 'REF-1', 'clinic-downtown', 'srv-gen-prophylaxis', 'Ana', 'ana@example.com', '09171112222',
              '2026-12-22', '10:00', 'pending', '11111111-1111-4111-8111-111111111111.jpg')`,
      args: [],
    });

    await expect(
      db.execute({
        sql: `INSERT INTO appointments (
                id, reference_code, clinic_id, service_id, patient_name, patient_email, patient_phone,
                appointment_date, start_time, status, payment_proof_key
              ) VALUES ('a2', 'REF-2', 'clinic-north', 'srv-gen-consultation', 'Ben', 'ben@example.com', '09173334444',
                '2026-12-22', '10:00', 'pending', '22222222-2222-4222-8222-222222222222.jpg')`,
        args: [],
      }),
    ).rejects.toThrow();

    // Rejecting the first appointment frees the slot for reuse
    await db.execute({
      sql: `UPDATE appointments SET status = 'rejected' WHERE id = 'a1'`,
      args: [],
    });

    await expect(
      db.execute({
        sql: `INSERT INTO appointments (
                id, reference_code, clinic_id, service_id, patient_name, patient_email, patient_phone,
                appointment_date, start_time, status, payment_proof_key
              ) VALUES ('a2', 'REF-2', 'clinic-north', 'srv-gen-consultation', 'Ben', 'ben@example.com', '09173334444',
                '2026-12-22', '10:00', 'pending', '22222222-2222-4222-8222-222222222222.jpg')`,
        args: [],
      }),
    ).resolves.toBeDefined();
  });
});

describe('proof storage adapter', () => {
  it('validates safe proof keys against path traversal', () => {
    expect(isSafeProofKey('550e8400-e29b-41d4-a716-446655440000.jpg')).toBe(true);
    expect(isSafeProofKey('abc_123.png')).toBe(true);
    expect(isSafeProofKey('../secret.png')).toBe(false);
    expect(isSafeProofKey('nested/image.jpg')).toBe(false);
    expect(isSafeProofKey('exploit.svg')).toBe(false);
    expect(isSafeProofKey('')).toBe(false);
  });

  it('saves, reads, and deletes proof image bytes locally', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ella-proof-'));
    try {
      const storage = createLocalProofStorage(dir);
      const bytes = new Uint8Array([137, 80, 78, 71]);
      await storage.save('test-proof.png', bytes, 'image/png');

      const loaded = await storage.get('test-proof.png');
      expect(loaded?.contentType).toBe('image/png');
      expect(Array.from(loaded?.data ?? [])).toEqual([137, 80, 78, 71]);

      await storage.delete('test-proof.png');
      expect(await storage.get('test-proof.png')).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('Asia/Manila timezone & past-slot filtering', () => {
  it('converts UTC instants to Asia/Manila date and minutes', () => {
    // 2026-12-21T06:29:00Z = 2026-12-21 14:29 Asia/Manila (UTC+8)
    const afternoon = getClinicNowParts(new Date('2026-12-21T06:29:00Z'));
    expect(afternoon.dateStr).toBe('2026-12-21');
    expect(afternoon.minutes).toBe(14 * 60 + 29);

    // 2026-12-20T16:00:00Z = 2026-12-21 00:00 Asia/Manila (checks hour=24 normalization)
    const midnight = getClinicNowParts(new Date('2026-12-20T16:00:00Z'));
    expect(midnight.dateStr).toBe('2026-12-21');
    expect(midnight.minutes).toBe(0);
  });

  it('hides passed time slots for today in Asia/Manila and returns empty for past dates', async () => {
    const db = createDb(':memory:');
    await initSchema(db);
    await seedDefaults(db);

    const nowUtc = new Date('2026-12-21T06:29:00Z'); // 2:29 PM Manila on Monday
    const slots = await getSlotsForDate(db, 'clinic-downtown', '2026-12-21', 30, nowUtc);
    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].time).toBe('14:30');
    expect(slots.some((s) => s.time === '09:00')).toBe(false);
    expect(slots.some((s) => s.time === '14:15')).toBe(false);

    const pastSlots = await getSlotsForDate(db, 'clinic-downtown', '2026-12-20', 30, nowUtc);
    expect(pastSlots).toEqual([]);
  });
});
