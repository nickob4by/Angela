export interface AvailabilityRule {
  id?: string;
  clinicId?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotIntervalMinutes: number;
  isOpen: boolean;
}

export interface Clinic {
  id: string;
  name: string;
  address: string;
  phone: string;
  mapUrl: string;
  paymentInstructions: string;
  qrCodeKey?: string | null;
  isActive: boolean;
  sortOrder: number;
  rules?: AvailabilityRule[];
}

export interface ServiceClinicPricing {
  clinicId: string;
  clinicName: string;
  pricePhp: number;
  depositPhp: number;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  pricePhp: number;
  depositPhp: number;
  minPricePhp?: number;
  maxPricePhp?: number;
  minDepositPhp?: number;
  maxDepositPhp?: number;
  clinicIds?: string[];
  clinicPricing?: ServiceClinicPricing[];
  isActive: boolean;
  sortOrder: number;
}

export interface ClinicServiceConfig {
  serviceId: string;
  serviceName: string;
  serviceIsActive: boolean;
  basePricePhp: number;
  baseDepositPhp: number;
  baseDurationMinutes: number;
  isAvailable: boolean;
  pricePhp: number | null;
  depositPhp: number | null;
  durationMinutes: number | null;
}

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

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'rejected' | 'cancelled';

export interface AdminAppointment {
  id: string;
  referenceCode: string;
  clinicId: string;
  clinicName: string;
  serviceId: string;
  serviceName: string;
  pricePhp: number;
  depositPhp: number;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  appointmentDate: string;
  startTime: string;
  status: AppointmentStatus;
  notes: string;
  paymentProofKey: string;
  paymentReference: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentCounts {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  rejected: number;
  today: number;
}

export interface BlockedDate {
  id: string;
  clinicId: string | null;
  clinicName: string;
  date: string;
  reason: string;
  startTime: string | null;
  endTime: string | null;
}

export interface BookingConfirmation {
  id: string;
  referenceCode: string;
  status: 'pending';
  clinicName: string;
  clinicAddress: string;
  serviceName: string;
  depositPhp: number;
  appointmentDate: string;
  startTime: string;
  patientName: string;
}
