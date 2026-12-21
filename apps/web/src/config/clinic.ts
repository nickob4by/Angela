// Single place to update the dentist's real name, credentials, and default contact info.
export const CLINIC_BRAND = {
  shortName: 'Dr. Angela',
  doctorName: 'Dr. Angela Rhae Gultiano',
  credentials: 'DMD',
  fullTitle: 'Dr. Angela Rhae Gultiano, DMD',
  monogram: 'AG',
  tagline: 'Gentle, modern dentistry across every stage of your smile.',
  almaMater: 'Mindanao Medical Foundation College',
  degree: 'Doctor of Dental Medicine',
  city: 'Davao City, Philippines',
  portraitSrc: '/images/dentist-portrait.jpg',
  defaultPaymentInstructions: 'GCash: 0917 000 0000 · Dr. Angela Rhae Gultiano',
  bio: [
    'Trained as a Doctor of Dental Medicine at Mindanao Medical Foundation College, I focus on calm, transparent dental care designed around patient comfort.',
    'From routine preventive cleanings to smile brightening and restorative treatments, I attend multiple clinic locations so quality care is always accessible and easy to book right from your phone.',
  ],
  highlights: [
    { label: 'Education', value: 'Doctor of Dental Medicine, MMFC' },
    { label: 'Approach', value: 'Pain-conscious, modern & unhurried' },
    { label: 'Booking', value: 'Instant slot hold upon payment proof' },
  ],
};

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const FULL_DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const SERVICE_CATEGORIES = [
  'General',
  'Restorative',
  'Endodontics',
  'Odontectomy',
  'Prosthodontics (Crowns and Bridges)',
  'Dentures',
  'Aesthetic Dentistry',
  'Orthodontics',
  'X-Ray',
] as const;

export function formatPhp(amount: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPriceRange(minPhp: number, maxPhp?: number | null): string {
  if (minPhp <= 0 && (!maxPhp || maxPhp <= 0)) return 'Ask clinic';
  if (maxPhp && maxPhp > minPhp) {
    return `${formatPhp(minPhp)}–${formatPhp(maxPhp)}`;
  }
  return formatPhp(minPhp);
}

export const CLINIC_TIME_ZONE = 'Asia/Manila';

export function getClinicTodayStr(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CLINIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatTimeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function summarizeOpenDays(
  rules: Array<{ dayOfWeek: number; startTime: string; endTime: string; isOpen: boolean }>,
): string {
  const open = rules.filter((r) => r.isOpen).sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  if (open.length === 0) return 'By appointment only';
  const days = open.map((r) => DAY_NAMES[r.dayOfWeek]).join(', ');
  const first = open[0];
  return `${days} · ${formatTimeLabel(first.startTime)}–${formatTimeLabel(first.endTime)}`;
}
