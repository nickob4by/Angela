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
  priceMaxPhp?: number | null;
  priceUnit?: string;
  remarks?: string;
  depositPhp: number;
  isBookable?: boolean;
}

export interface Service {
  id: string;
  category: string;
  name: string;
  description: string;
  durationMinutes: number;
  pricePhp: number;
  priceMaxPhp?: number | null;
  priceUnit?: string;
  remarks?: string;
  depositPhp: number;
  isBookable?: boolean;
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
  serviceCategory: string;
  serviceName: string;
  serviceIsActive: boolean;
  basePricePhp: number;
  basePriceMaxPhp: number | null;
  basePriceUnit: string;
  baseRemarks: string;
  baseDepositPhp: number;
  baseDurationMinutes: number;
  baseIsBookable: boolean;
  isAvailable: boolean;
  pricePhp: number | null;
  priceMaxPhp: number | null;
  priceUnit: string | null;
  remarks: string | null;
  depositPhp: number | null;
  durationMinutes: number | null;
  isBookable: boolean | null;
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

export interface AppointmentServiceItem {
  serviceId: string;
  serviceName: string;
  pricePhp: number;
  priceMaxPhp: number | null;
  priceUnit: string;
  remarks: string;
  depositPhp: number;
  durationMinutes: number;
}

export interface AppSettings {
  bookingDepositPhp: number;
  maxServicesPerAppointment: number;
}

export interface AdminAppointment {
  id: string;
  referenceCode: string;
  clinicId: string;
  clinicName: string;
  serviceId: string;
  serviceName: string;
  services?: AppointmentServiceItem[];
  durationMinutes?: number;
  pricePhp: number;
  priceMaxPhp?: number | null;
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
  status: 'pending' | 'confirmed';
  clinicName: string;
  clinicAddress: string;
  serviceName: string;
  services?: AppointmentServiceItem[];
  durationMinutes?: number;
  pricePhp?: number;
  priceMaxPhp?: number | null;
  depositPhp: number;
  appointmentDate: string;
  startTime: string;
  patientName: string;
}
