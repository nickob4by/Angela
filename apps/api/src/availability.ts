import type { Client } from '@libsql/client';

export type SlotStatus = 'open' | 'blocked' | 'pending' | 'confirmed';

export interface TimeSlot {
  time: string;
  label: string;
  status: SlotStatus;
  reason?: string;
}

export interface DaySummary {
  date: string;
  status: 'open' | 'full' | 'closed';
  openCount: number;
  clinicIds?: string[];
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function dayOfWeekFromDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function generateSlotTimes(startTime: string, endTime: string, intervalMinutes: number): string[] {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (intervalMinutes <= 0 || end <= start) return [];
  const slots: string[] = [];
  for (let t = start; t + intervalMinutes <= end; t += intervalMinutes) {
    slots.push(minutesToTime(t));
  }
  return slots;
}

export function isTimeWithinWindow(slot: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return true; // full-day block
  const s = timeToMinutes(slot);
  return s >= timeToMinutes(start) && s < timeToMinutes(end);
}

export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export const CLINIC_TIME_ZONE = 'Asia/Manila';

export function getClinicNowParts(now: Date = new Date()): { dateStr: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CLINIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = Number(get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get('minute'));

  return {
    dateStr: `${year}-${month}-${day}`,
    minutes: hour * 60 + minute,
  };
}

export async function getSlotsForDate(
  db: Client,
  clinicId: string,
  dateStr: string,
  requestedDurationMinutes?: number,
  now: Date = new Date(),
): Promise<TimeSlot[]> {
  const { dateStr: todayStr, minutes: nowMinutes } = getClinicNowParts(now);
  if (dateStr < todayStr) {
    return [];
  }

  const dow = dayOfWeekFromDate(dateStr);

  const ruleRes = await db.execute({
    sql: `SELECT start_time, end_time, slot_interval_minutes, is_open
          FROM availability_rules
          WHERE clinic_id = ? AND day_of_week = ?`,
    args: [clinicId, dow],
  });

  const rule = ruleRes.rows[0];
  if (!rule || Number(rule.is_open) !== 1) {
    return [];
  }

  const ruleStartMin = timeToMinutes(String(rule.start_time));
  const ruleEndMin = timeToMinutes(String(rule.end_time));
  const intervalMin = Number(rule.slot_interval_minutes);
  const checkDuration = requestedDurationMinutes && requestedDurationMinutes > 0
    ? requestedDurationMinutes
    : intervalMin;

  const slotTimes = generateSlotTimes(
    String(rule.start_time),
    String(rule.end_time),
    intervalMin,
  );

  const isToday = dateStr === todayStr;

  // Blocked dates apply to this specific clinic OR globally (clinic_id IS NULL)
  const blockedRes = await db.execute({
    sql: `SELECT start_time, end_time, reason
          FROM blocked_dates
          WHERE date = ? AND (clinic_id = ? OR clinic_id IS NULL)`,
    args: [dateStr, clinicId],
  });

  // Active appointments lock the dentist's actual duration range across ALL clinics
  const apptRes = await db.execute({
    sql: `SELECT a.start_time, a.status, COALESCE(a.duration_minutes, s.duration_minutes, 60) AS duration_minutes
          FROM appointments a
          LEFT JOIN services s ON s.id = a.service_id
          WHERE a.appointment_date = ? AND a.status IN ('pending', 'confirmed')`,
    args: [dateStr],
  });

  const activeRanges = apptRes.rows.map((row) => {
    const start = timeToMinutes(String(row.start_time));
    const end = start + Number(row.duration_minutes);
    return { start, end, status: String(row.status) as 'pending' | 'confirmed' };
  });

  return slotTimes
    .filter((time) => {
      const slotStart = timeToMinutes(time);
      // Hide times that have already passed today
      if (isToday && slotStart <= nowMinutes) {
        return false;
      }
      // Skip candidate start times that would run past closing when a specific service is requested
      if (requestedDurationMinutes && slotStart + checkDuration > ruleEndMin) {
        return false;
      }
      return slotStart >= ruleStartMin;
    })
    .map((time) => {
      const slotStart = timeToMinutes(time);
      const slotEnd = slotStart + checkDuration;

      const overlappingAppt = activeRanges.find((r) =>
        rangesOverlap(slotStart, slotEnd, r.start, r.end),
      );
      if (overlappingAppt) {
        return { time, label: formatTimeLabel(time), status: overlappingAppt.status };
      }

      const block = blockedRes.rows.find((b) => {
        if (!b.start_time || !b.end_time) return true;
        return rangesOverlap(
          slotStart,
          slotEnd,
          timeToMinutes(String(b.start_time)),
          timeToMinutes(String(b.end_time)),
        );
      });
      if (block) {
        return {
          time,
          label: formatTimeLabel(time),
          status: 'blocked',
          reason: String(block.reason ?? 'Unavailable'),
        };
      }

      return { time, label: formatTimeLabel(time), status: 'open' };
    });
}

export async function getMonthAvailability(
  db: Client,
  clinicId: string,
  monthStr: string,
  now: Date = new Date(),
): Promise<DaySummary[]> {
  const [year, month] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-%`;
  const { dateStr: todayStr, minutes: nowMinutes } = getClinicNowParts(now);

  // Only 3 DB queries total for the entire month (stays well within Cloudflare Worker subrequest limits)
  const [rulesRes, blockedRes, apptsRes] = await Promise.all([
    db.execute({
      sql: `SELECT day_of_week, start_time, end_time, slot_interval_minutes, is_open
            FROM availability_rules
            WHERE clinic_id = ?`,
      args: [clinicId],
    }),
    db.execute({
      sql: `SELECT date, start_time, end_time
            FROM blocked_dates
            WHERE date LIKE ? AND (clinic_id = ? OR clinic_id IS NULL)`,
      args: [monthPrefix, clinicId],
    }),
    db.execute({
      sql: `SELECT a.appointment_date, a.start_time, COALESCE(a.duration_minutes, s.duration_minutes, 60) AS duration_minutes
            FROM appointments a
            LEFT JOIN services s ON s.id = a.service_id
            WHERE a.appointment_date LIKE ? AND a.status IN ('pending', 'confirmed')`,
      args: [monthPrefix],
    }),
  ]);

  const rulesByDow = new Map<
    number,
    { startTime: string; endTime: string; intervalMin: number; isOpen: boolean }
  >();
  for (const r of rulesRes.rows) {
    rulesByDow.set(Number(r.day_of_week), {
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      intervalMin: Number(r.slot_interval_minutes),
      isOpen: Number(r.is_open) === 1,
    });
  }

  const blocksByDate = new Map<string, Array<{ start: string | null; end: string | null }>>();
  for (const b of blockedRes.rows) {
    const dt = String(b.date);
    const list = blocksByDate.get(dt) ?? [];
    list.push({
      start: b.start_time ? String(b.start_time) : null,
      end: b.end_time ? String(b.end_time) : null,
    });
    blocksByDate.set(dt, list);
  }

  const apptsByDate = new Map<string, Array<{ start: number; end: number }>>();
  for (const a of apptsRes.rows) {
    const dt = String(a.appointment_date);
    const start = timeToMinutes(String(a.start_time));
    const end = start + Number(a.duration_minutes);
    const list = apptsByDate.get(dt) ?? [];
    list.push({ start, end });
    apptsByDate.set(dt, list);
  }

  const summaries: DaySummary[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = dayOfWeekFromDate(dateStr);
    const rule = rulesByDow.get(dow);

    if (!rule || !rule.isOpen) {
      summaries.push({ date: dateStr, status: 'closed', openCount: 0 });
      continue;
    }

    const slotTimes = generateSlotTimes(rule.startTime, rule.endTime, rule.intervalMin);
    const dayBlocks = blocksByDate.get(dateStr) ?? [];
    const dayAppts = apptsByDate.get(dateStr) ?? [];
    const isToday = dateStr === todayStr;

    let openCount = 0;
    for (const time of slotTimes) {
      const slotStart = timeToMinutes(time);
      if (isToday && slotStart <= nowMinutes) continue;
      const slotEnd = slotStart + rule.intervalMin;
      const hasAppt = dayAppts.some((r) => rangesOverlap(slotStart, slotEnd, r.start, r.end));
      if (hasAppt) continue;
      const isBlocked = dayBlocks.some((b) =>
        !b.start || !b.end
          ? true
          : rangesOverlap(slotStart, slotEnd, timeToMinutes(b.start), timeToMinutes(b.end)),
      );
      if (!isBlocked) openCount++;
    }

    summaries.push({
      date: dateStr,
      status: openCount > 0 ? 'open' : 'full',
      openCount,
    });
  }

  return summaries;
}

export async function getMonthAvailabilityAllClinics(
  db: Client,
  monthStr: string,
  now: Date = new Date(),
): Promise<DaySummary[]> {
  const [year, month] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-%`;
  const { dateStr: todayStr, minutes: nowMinutes } = getClinicNowParts(now);

  // Only 3 DB queries total for all active clinics across the entire month
  const [rulesRes, blockedRes, apptsRes] = await Promise.all([
    db.execute({
      sql: `SELECT r.clinic_id, r.day_of_week, r.start_time, r.end_time, r.slot_interval_minutes, r.is_open
            FROM availability_rules r
            JOIN clinics c ON c.id = r.clinic_id
            WHERE c.is_active = 1 AND r.is_open = 1
            ORDER BY c.sort_order ASC, c.name ASC`,
      args: [],
    }),
    db.execute({
      sql: `SELECT clinic_id, date, start_time, end_time
            FROM blocked_dates
            WHERE date LIKE ?`,
      args: [monthPrefix],
    }),
    db.execute({
      sql: `SELECT a.appointment_date, a.start_time, COALESCE(a.duration_minutes, s.duration_minutes, 60) AS duration_minutes
            FROM appointments a
            LEFT JOIN services s ON s.id = a.service_id
            WHERE a.appointment_date LIKE ? AND a.status IN ('pending', 'confirmed')`,
      args: [monthPrefix],
    }),
  ]);

  type RuleEntry = { clinicId: string; startTime: string; endTime: string; intervalMin: number };
  const rulesByDow = new Map<number, RuleEntry[]>();
  for (const r of rulesRes.rows) {
    const dow = Number(r.day_of_week);
    const list = rulesByDow.get(dow) ?? [];
    list.push({
      clinicId: String(r.clinic_id),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      intervalMin: Number(r.slot_interval_minutes),
    });
    rulesByDow.set(dow, list);
  }

  const blocksByDate = new Map<
    string,
    Array<{ clinicId: string | null; start: string | null; end: string | null }>
  >();
  for (const b of blockedRes.rows) {
    const dt = String(b.date);
    const list = blocksByDate.get(dt) ?? [];
    list.push({
      clinicId: b.clinic_id ? String(b.clinic_id) : null,
      start: b.start_time ? String(b.start_time) : null,
      end: b.end_time ? String(b.end_time) : null,
    });
    blocksByDate.set(dt, list);
  }

  const apptsByDate = new Map<string, Array<{ start: number; end: number }>>();
  for (const a of apptsRes.rows) {
    const dt = String(a.appointment_date);
    const start = timeToMinutes(String(a.start_time));
    const end = start + Number(a.duration_minutes);
    const list = apptsByDate.get(dt) ?? [];
    list.push({ start, end });
    apptsByDate.set(dt, list);
  }

  const summaries: DaySummary[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = dayOfWeekFromDate(dateStr);
    const dayRules = rulesByDow.get(dow) ?? [];

    if (dayRules.length === 0) {
      summaries.push({ date: dateStr, status: 'closed', openCount: 0, clinicIds: [] });
      continue;
    }

    const dayBlocks = blocksByDate.get(dateStr) ?? [];
    const dayAppts = apptsByDate.get(dateStr) ?? [];
    const isToday = dateStr === todayStr;

    const openClinicIds: string[] = [];
    let totalOpen = 0;

    for (const rule of dayRules) {
      const slotTimes = generateSlotTimes(rule.startTime, rule.endTime, rule.intervalMin);
      const clinicBlocks = dayBlocks.filter((b) => b.clinicId === null || b.clinicId === rule.clinicId);
      let clinicOpen = 0;
      for (const time of slotTimes) {
        const slotStart = timeToMinutes(time);
        if (isToday && slotStart <= nowMinutes) continue;
        const slotEnd = slotStart + rule.intervalMin;
        const hasAppt = dayAppts.some((r) => rangesOverlap(slotStart, slotEnd, r.start, r.end));
        if (hasAppt) continue;
        const isBlocked = clinicBlocks.some((b) =>
          !b.start || !b.end
            ? true
            : rangesOverlap(slotStart, slotEnd, timeToMinutes(b.start), timeToMinutes(b.end)),
        );
        if (!isBlocked) clinicOpen++;
      }
      if (clinicOpen > 0) {
        openClinicIds.push(rule.clinicId);
        totalOpen += clinicOpen;
      }
    }

    summaries.push({
      date: dateStr,
      status: openClinicIds.length > 0 ? 'open' : 'full',
      openCount: totalOpen,
      clinicIds: openClinicIds,
    });
  }

  return summaries;
}
