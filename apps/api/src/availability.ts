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

export async function getSlotsForDate(
  db: Client,
  clinicId: string,
  dateStr: string,
  requestedDurationMinutes?: number,
  now: Date = new Date(),
): Promise<TimeSlot[]> {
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

  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = dateStr === todayStr;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Blocked dates apply to this specific clinic OR globally (clinic_id IS NULL)
  const blockedRes = await db.execute({
    sql: `SELECT start_time, end_time, reason
          FROM blocked_dates
          WHERE date = ? AND (clinic_id = ? OR clinic_id IS NULL)`,
    args: [dateStr, clinicId],
  });

  // Active appointments lock the dentist's actual duration range across ALL clinics
  const apptRes = await db.execute({
    sql: `SELECT a.start_time, a.status, COALESCE(s.duration_minutes, 60) AS duration_minutes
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
): Promise<DaySummary[]> {
  const [year, month] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const summaries: DaySummary[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const slots = await getSlotsForDate(db, clinicId, dateStr);
    if (slots.length === 0) {
      summaries.push({ date: dateStr, status: 'closed', openCount: 0 });
    } else {
      const openCount = slots.filter((s) => s.status === 'open').length;
      summaries.push({
        date: dateStr,
        status: openCount > 0 ? 'open' : 'full',
        openCount,
      });
    }
  }

  return summaries;
}
