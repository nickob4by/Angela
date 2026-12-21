import type { Client } from '@libsql/client';

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS clinics (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    map_url TEXT,
    payment_instructions TEXT,
    qr_code_key TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL DEFAULT 'General',
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    price_php INTEGER NOT NULL DEFAULT 0,
    price_max_php INTEGER,
    price_unit TEXT NOT NULL DEFAULT '',
    remarks TEXT NOT NULL DEFAULT '',
    deposit_php INTEGER NOT NULL DEFAULT 0,
    is_bookable INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS clinic_services (
    clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    is_available INTEGER NOT NULL DEFAULT 1,
    price_php INTEGER,
    price_max_php INTEGER,
    price_unit TEXT,
    remarks TEXT,
    deposit_php INTEGER,
    duration_minutes INTEGER,
    is_bookable INTEGER,
    PRIMARY KEY (clinic_id, service_id)
  )`,
  `CREATE TABLE IF NOT EXISTS availability_rules (
    id TEXT PRIMARY KEY,
    clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    slot_interval_minutes INTEGER NOT NULL DEFAULT 60,
    is_open INTEGER NOT NULL DEFAULT 0,
    UNIQUE(clinic_id, day_of_week)
  )`,
  `CREATE TABLE IF NOT EXISTS blocked_dates (
    id TEXT PRIMARY KEY,
    clinic_id TEXT REFERENCES clinics(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    start_time TEXT,
    end_time TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    reference_code TEXT NOT NULL UNIQUE,
    clinic_id TEXT NOT NULL REFERENCES clinics(id),
    service_id TEXT NOT NULL REFERENCES services(id),
    patient_name TEXT NOT NULL,
    patient_email TEXT NOT NULL,
    patient_phone TEXT NOT NULL,
    appointment_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'rejected', 'cancelled')),
    notes TEXT NOT NULL DEFAULT '',
    payment_proof_key TEXT NOT NULL,
    payment_reference TEXT NOT NULL DEFAULT '',
    price_php INTEGER,
    price_max_php INTEGER,
    deposit_php INTEGER,
    duration_minutes INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS appointment_services (
    appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL REFERENCES services(id),
    service_name TEXT NOT NULL,
    price_php INTEGER NOT NULL DEFAULT 0,
    price_max_php INTEGER,
    price_unit TEXT NOT NULL DEFAULT '',
    remarks TEXT NOT NULL DEFAULT '',
    deposit_php INTEGER NOT NULL DEFAULT 0,
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (appointment_id, service_id)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_active_slot
    ON appointments(appointment_date, start_time)
    WHERE status IN ('pending', 'confirmed')`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS app_blobs (
    key TEXT PRIMARY KEY,
    content_type TEXT NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

async function ensureColumns(
  db: Client,
  table: string,
  additions: Array<{ name: string; sql: string }>,
): Promise<void> {
  const cols = await db.execute(`PRAGMA table_info(${table})`);
  const existing = new Set(cols.rows.map((r) => String(r.name)));
  for (const col of additions) {
    if (!existing.has(col.name)) {
      await db.execute(col.sql);
    }
  }
}

export async function initSchema(db: Client): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON');
  for (const sql of SCHEMA_STATEMENTS) {
    await db.execute(sql);
  }

  // Safe migrations for existing local / Turso databases
  await ensureColumns(db, 'clinics', [
    { name: 'qr_code_key', sql: 'ALTER TABLE clinics ADD COLUMN qr_code_key TEXT' },
  ]);

  await ensureColumns(db, 'services', [
    { name: 'category', sql: "ALTER TABLE services ADD COLUMN category TEXT NOT NULL DEFAULT 'General'" },
    { name: 'price_max_php', sql: 'ALTER TABLE services ADD COLUMN price_max_php INTEGER' },
    { name: 'price_unit', sql: "ALTER TABLE services ADD COLUMN price_unit TEXT NOT NULL DEFAULT ''" },
    { name: 'remarks', sql: "ALTER TABLE services ADD COLUMN remarks TEXT NOT NULL DEFAULT ''" },
    { name: 'is_bookable', sql: 'ALTER TABLE services ADD COLUMN is_bookable INTEGER NOT NULL DEFAULT 1' },
  ]);

  await ensureColumns(db, 'clinic_services', [
    { name: 'price_max_php', sql: 'ALTER TABLE clinic_services ADD COLUMN price_max_php INTEGER' },
    { name: 'price_unit', sql: 'ALTER TABLE clinic_services ADD COLUMN price_unit TEXT' },
    { name: 'remarks', sql: 'ALTER TABLE clinic_services ADD COLUMN remarks TEXT' },
    { name: 'is_bookable', sql: 'ALTER TABLE clinic_services ADD COLUMN is_bookable INTEGER' },
  ]);

  await ensureColumns(db, 'appointments', [
    { name: 'price_php', sql: 'ALTER TABLE appointments ADD COLUMN price_php INTEGER' },
    { name: 'price_max_php', sql: 'ALTER TABLE appointments ADD COLUMN price_max_php INTEGER' },
    { name: 'deposit_php', sql: 'ALTER TABLE appointments ADD COLUMN deposit_php INTEGER' },
    { name: 'duration_minutes', sql: 'ALTER TABLE appointments ADD COLUMN duration_minutes INTEGER' },
  ]);

  // Backfill legacy single-service appointments into appointment_services idempotently
  await db.execute(`
    INSERT OR IGNORE INTO appointment_services (
      appointment_id, service_id, service_name, price_php, deposit_php, duration_minutes, sort_order
    )
    SELECT a.id, a.service_id, s.name,
           COALESCE(a.price_php, s.price_php, 0),
           COALESCE(a.deposit_php, s.deposit_php, 0),
           COALESCE(a.duration_minutes, s.duration_minutes, 60),
           0
    FROM appointments a
    JOIN services s ON s.id = a.service_id
    WHERE NOT EXISTS (
      SELECT 1 FROM appointment_services x WHERE x.appointment_id = a.id
    )
  `);
}
