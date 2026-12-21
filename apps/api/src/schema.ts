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
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    price_php INTEGER NOT NULL DEFAULT 0,
    deposit_php INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS clinic_services (
    clinic_id TEXT NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    is_available INTEGER NOT NULL DEFAULT 1,
    price_php INTEGER,
    deposit_php INTEGER,
    duration_minutes INTEGER,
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
    deposit_php INTEGER,
    duration_minutes INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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

export async function initSchema(db: Client): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON');
  for (const sql of SCHEMA_STATEMENTS) {
    await db.execute(sql);
  }
  // Safe migration for existing local databases created before qr_code_key existed
  const cols = await db.execute('PRAGMA table_info(clinics)');
  const hasQr = cols.rows.some((r) => String(r.name) === 'qr_code_key');
  if (!hasQr) {
    await db.execute('ALTER TABLE clinics ADD COLUMN qr_code_key TEXT');
  }

  // Safe migration for appointment price/deposit/duration snapshots
  const apptCols = await db.execute('PRAGMA table_info(appointments)');
  const apptColNames = new Set(apptCols.rows.map((r) => String(r.name)));
  if (!apptColNames.has('price_php')) {
    await db.execute('ALTER TABLE appointments ADD COLUMN price_php INTEGER');
  }
  if (!apptColNames.has('deposit_php')) {
    await db.execute('ALTER TABLE appointments ADD COLUMN deposit_php INTEGER');
  }
  if (!apptColNames.has('duration_minutes')) {
    await db.execute('ALTER TABLE appointments ADD COLUMN duration_minutes INTEGER');
  }
}
