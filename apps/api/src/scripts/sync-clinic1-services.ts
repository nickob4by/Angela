import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { DR_DENTAL_CARE_CENTER_CATALOG } from '../catalog.js';
import { createDb } from '../db.js';
import { initSchema } from '../schema.js';
import { CLINIC_1_ID, CLINIC_1_NAME } from '../seed.js';

// Load root .env when executed from repo root or apps/api
dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const dryRun = process.argv.includes('--dry-run');
const dbUrl = process.env.DATABASE_URL ?? 'file:./data/local.db';

async function main() {
  const db = createDb(dbUrl);
  await initSchema(db);

  // Locate Clinic 1 safely: exact name match, canonical ID, or first clinic by sort_order
  const clinicLookup = await db.execute(
    `SELECT id, name, sort_order FROM clinics ORDER BY sort_order ASC, created_at ASC`,
  );
  const clinicRow =
    clinicLookup.rows.find((r) => String(r.name).toLowerCase().includes('dental care center')) ??
    clinicLookup.rows.find((r) => String(r.id) === CLINIC_1_ID) ??
    clinicLookup.rows[0];

  if (!clinicRow) {
    console.error('No clinic found in database. Start the API once or seed defaults first.');
    process.exit(1);
  }

  const clinicId = String(clinicRow.id);
  const currentName = String(clinicRow.name);
  const shouldRename = currentName === 'Downtown Dental Suite';

  console.log(
    `${dryRun ? '[DRY RUN] ' : ''}Syncing ${DR_DENTAL_CARE_CENTER_CATALOG.length} services to clinic "${currentName}" (${clinicId})`,
  );
  if (shouldRename) {
    console.log(`${dryRun ? '[DRY RUN] ' : ''}Will rename clinic "${currentName}" -> "${CLINIC_1_NAME}"`);
  }

  if (dryRun) {
    console.log('Dry run complete. No database changes were made.');
    return;
  }

  if (shouldRename) {
    await db.execute({
      sql: `UPDATE clinics SET name = ? WHERE id = ?`,
      args: [CLINIC_1_NAME, clinicId],
    });
  }

  for (const s of DR_DENTAL_CARE_CENTER_CATALOG) {
    await db.execute({
      sql: `INSERT INTO services (
              id, category, name, description, duration_minutes,
              price_php, price_max_php, price_unit, remarks, deposit_php,
              is_bookable, is_active, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            ON CONFLICT(id) DO UPDATE SET
              category = excluded.category,
              name = excluded.name,
              description = excluded.description,
              duration_minutes = excluded.duration_minutes,
              price_php = excluded.price_php,
              price_max_php = excluded.price_max_php,
              price_unit = excluded.price_unit,
              remarks = excluded.remarks,
              is_bookable = excluded.is_bookable,
              is_active = 1,
              sort_order = excluded.sort_order`,
      args: [
        s.id,
        s.category,
        s.name,
        s.description,
        s.durationMinutes,
        s.pricePhp,
        s.priceMaxPhp,
        s.priceUnit,
        s.remarks,
        s.depositPhp,
        s.isBookable ? 1 : 0,
        s.sortOrder,
      ],
    });

    // Enable on Clinic 1 only, preserving any existing non-zero deposit_php the dentist already set
    await db.execute({
      sql: `INSERT INTO clinic_services (
              clinic_id, service_id, is_available,
              price_php, price_max_php, price_unit, remarks,
              deposit_php, duration_minutes, is_bookable
            ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(clinic_id, service_id) DO UPDATE SET
              is_available = 1,
              price_php = excluded.price_php,
              price_max_php = excluded.price_max_php,
              price_unit = excluded.price_unit,
              remarks = excluded.remarks,
              deposit_php = CASE
                WHEN COALESCE(clinic_services.deposit_php, 0) > 0 THEN clinic_services.deposit_php
                ELSE excluded.deposit_php
              END,
              duration_minutes = COALESCE(clinic_services.duration_minutes, excluded.duration_minutes),
              is_bookable = excluded.is_bookable`,
      args: [
        clinicId,
        s.id,
        s.pricePhp,
        s.priceMaxPhp,
        s.priceUnit,
        s.remarks,
        s.depositPhp,
        s.durationMinutes,
        s.isBookable ? 1 : 0,
      ],
    });
  }

  console.log('Sync complete. Other clinics were left untouched.');
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
