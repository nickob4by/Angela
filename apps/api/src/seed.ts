import type { Client } from '@libsql/client';
import { DR_DENTAL_CARE_CENTER_CATALOG } from './catalog.js';

export const CLINIC_1_ID = 'clinic-downtown';
export const CLINIC_1_NAME = 'Dr. Dental Care Center';

export async function seedDefaultClinicRules(db: Client, clinicId: string, openDays: number[]): Promise<void> {
  for (let day = 0; day <= 6; day++) {
    const isOpen = openDays.includes(day) ? 1 : 0;
    await db.execute({
      sql: `INSERT OR IGNORE INTO availability_rules (id, clinic_id, day_of_week, start_time, end_time, slot_interval_minutes, is_open)
            VALUES (?, ?, ?, '09:00', '17:00', 15, ?)`,
      args: [`${clinicId}-day-${day}`, clinicId, day, isOpen],
    });
  }
}

export async function seedDefaults(db: Client): Promise<void> {
  const clinicCount = await db.execute('SELECT COUNT(*) AS count FROM clinics');
  if (Number(clinicCount.rows[0]?.count ?? 0) === 0) {
    const clinics = [
      {
        id: CLINIC_1_ID,
        name: CLINIC_1_NAME,
        address: 'Unit 302, Medical Plaza, Davao City',
        phone: '+63 917 000 1001',
        map_url: '',
        payment_instructions: 'GCash: 0917 000 1001 · Dr. Angela Rhae Gultiano',
        sort_order: 1,
        openDays: [1, 3, 5], // Mon, Wed, Fri
      },
      {
        id: 'clinic-north',
        name: 'Northside Smile Clinic',
        address: '2/F Arcade Building, Bajada, Davao City',
        phone: '+63 917 000 2002',
        map_url: '',
        payment_instructions: 'GCash: 0917 000 2002 · Dr. Angela Rhae Gultiano',
        sort_order: 2,
        openDays: [2, 4, 6], // Tue, Thu, Sat
      },
    ];

    for (const c of clinics) {
      await db.execute({
        sql: `INSERT INTO clinics (id, name, address, phone, map_url, payment_instructions, is_active, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        args: [c.id, c.name, c.address, c.phone, c.map_url, c.payment_instructions, c.sort_order],
      });
      await seedDefaultClinicRules(db, c.id, c.openDays);
    }
  }

  const serviceCount = await db.execute('SELECT COUNT(*) AS count FROM services');
  if (Number(serviceCount.rows[0]?.count ?? 0) === 0) {
    for (const s of DR_DENTAL_CARE_CENTER_CATALOG) {
      await db.execute({
        sql: `INSERT INTO services (
                id, category, name, description, duration_minutes,
                price_php, price_max_php, price_unit, remarks, deposit_php,
                is_bookable, is_active, sort_order
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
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
    }

    // Opt-in all catalog items explicitly for Dr. Dental Care Center (clinic 1) only.
    const clinic1 = await db.execute({
      sql: `SELECT id FROM clinics WHERE id = ?`,
      args: [CLINIC_1_ID],
    });
    if (clinic1.rows[0]) {
      for (const s of DR_DENTAL_CARE_CENTER_CATALOG) {
        await db.execute({
          sql: `INSERT OR IGNORE INTO clinic_services (
                  clinic_id, service_id, is_available,
                  price_php, price_max_php, price_unit, remarks,
                  deposit_php, duration_minutes, is_bookable
                ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            CLINIC_1_ID,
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
    }
  }

  await db.execute({
    sql: `INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES ('booking_deposit_php', '300', datetime('now'))`,
    args: [],
  });
}
