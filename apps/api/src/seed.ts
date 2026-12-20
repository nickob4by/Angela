import type { Client } from '@libsql/client';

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
        id: 'clinic-downtown',
        name: 'Downtown Dental Suite',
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
    const services = [
      {
        id: 'srv-consult',
        name: 'Comprehensive Dental Checkup',
        description: 'Full oral examination, digital screening notes, and personalized treatment plan.',
        duration_minutes: 30,
        price_php: 800,
        deposit_php: 300,
        sort_order: 1,
      },
      {
        id: 'srv-cleaning',
        name: 'Oral Prophylaxis (Cleaning)',
        description: 'Gentle ultrasonic scaling and polishing to remove plaque, tartar, and surface stains.',
        duration_minutes: 60,
        price_php: 1500,
        deposit_php: 500,
        sort_order: 2,
      },
      {
        id: 'srv-whitening',
        name: 'In-Clinic Teeth Whitening',
        description: 'Controlled, enamel-safe brightening treatment designed for immediate, natural radiance.',
        duration_minutes: 60,
        price_php: 6500,
        deposit_php: 1000,
        sort_order: 3,
      },
      {
        id: 'srv-filling',
        name: 'Composite Tooth Restoration',
        description: 'Tooth-colored aesthetic fillings that seamlessly restore shape, strength, and bite.',
        duration_minutes: 60,
        price_php: 2200,
        deposit_php: 500,
        sort_order: 4,
      },
      {
        id: 'srv-ortho',
        name: 'Braces & Aligner Consultation',
        description: 'Alignment evaluation, spacing analysis, and flexible monthly treatment planning.',
        duration_minutes: 45,
        price_php: 1000,
        deposit_php: 300,
        sort_order: 5,
      },
      {
        id: 'srv-extraction',
        name: 'Gentle Tooth Extraction',
        description: 'Comfort-focused removal with local anesthesia and clear post-procedure recovery guidance.',
        duration_minutes: 60,
        price_php: 2500,
        deposit_php: 500,
        sort_order: 6,
      },
    ];

    for (const s of services) {
      await db.execute({
        sql: `INSERT INTO services (id, name, description, duration_minutes, price_php, deposit_php, is_active, sort_order)
              VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        args: [s.id, s.name, s.description, s.duration_minutes, s.price_php, s.deposit_php, s.sort_order],
      });
    }
  }
}
