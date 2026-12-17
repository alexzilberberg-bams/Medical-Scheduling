// Core data model. Every record belongs to one practice (practiceId), so the
// app can serve many practices once it moves from local storage to a server.

export type ID = string;

/** Local date-time without timezone, e.g. "2026-12-17T09:30". */
export type LocalDateTime = string;
/** Local date, e.g. "2026-12-17". */
export type LocalDate = string;

export interface Location {
  address: string;
  lat?: number;
  lng?: number;
}

export interface Practice {
  id: ID;
  name: string;
  phone: string;
  email: string;
  location: Location;
  /** Specialties the office uses, e.g. "Primary care", "Wound care". */
  specialties: string[];
  /** Qualifications the office tracks, e.g. "IV certified". */
  qualifications: string[];
  invoicePrefix: string;
  nextInvoiceNumber: number;
  reminderTemplate: string;
  createdAt: string;
}

export type Role = 'admin' | 'scheduler' | 'provider';

export interface User {
  id: ID;
  practiceId: ID;
  name: string;
  email: string;
  role: Role;
  /** Set when role is provider. */
  providerId?: ID;
}

export type PayBasis = 'per_visit' | 'per_hour';

export interface TravelPolicy {
  /** Pay the provider for time spent driving between stops. */
  payTravelTime: boolean;
  /** Hourly rate for travel time, when payTravelTime is on. */
  travelHourlyRate: number;
  /** Mileage reimbursement per mile. */
  mileageRate: number;
  /** Flat allowance added to every completed visit. */
  flatPerVisit: number;
  /** Miles per day that are not reimbursed (commute deduction). */
  dailyFreeMiles: number;
}

export interface ProviderType {
  id: ID;
  practiceId: ID;
  name: string;
  abbreviation: string;
  payBasis: PayBasis;
  /** Amount the office pays the provider: per visit, or per hour. */
  rate: number;
  /** Default time to schedule for a visit, in minutes. */
  defaultVisitMinutes: number;
  /** Minimum gap kept after each visit for notes, in minutes. */
  bufferMinutes: number;
  travel: TravelPolicy;
  color: string;
}

export interface DayHours {
  start: string; // "08:00"
  end: string; // "17:00"
}

/** Index 0 = Sunday ... 6 = Saturday. null = not working. */
export type WeeklyAvailability = (DayHours | null)[];

export interface Provider {
  id: ID;
  practiceId: ID;
  name: string;
  credentials: string;
  providerTypeId: ID;
  specialties: string[];
  qualifications: string[];
  phone: string;
  email: string;
  /** Where the provider starts and ends the day. */
  home: Location;
  availability: WeeklyAvailability;
  maxVisitsPerDay: number;
  /** Overrides the provider type rate for this person. */
  rateOverride?: number;
  /** Overrides the provider type visit length for this person. */
  visitMinutesOverride?: number;
  active: boolean;
}

export interface VisitType {
  id: ID;
  practiceId: ID;
  name: string;
  /** Default specialty required. The office can override per booking. */
  specialty: string;
  /** Provider types allowed to do this visit. Empty = any. */
  providerTypeIds: ID[];
  requiredQualifications: string[];
  /** Overrides the provider type default visit length. */
  durationMinutes?: number;
  description: string;
}

export interface Patient {
  id: ID;
  practiceId: ID;
  name: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  location: Location;
  notes: string;
}

export type PreferredWindow = 'any' | 'morning' | 'afternoon';
export type RequestSource = 'manual' | 'visit_connect';
export type RequestStatus = 'open' | 'scheduled' | 'cancelled';

export interface VisitRequest {
  id: ID;
  practiceId: ID;
  source: RequestSource;
  externalId?: string;
  patientId: ID;
  visitTypeId: ID;
  preferredDate: LocalDate;
  preferredWindow: PreferredWindow;
  reason: string;
  status: RequestStatus;
  visitId?: ID;
  createdAt: string;
}

export type VisitStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';

export interface Visit {
  id: ID;
  practiceId: ID;
  requestId?: ID;
  patientId: ID;
  providerId: ID;
  visitTypeId: ID;
  start: LocalDateTime;
  durationMinutes: number;
  status: VisitStatus;
  /** True when the office booked a provider outside the default match. */
  overrideReason?: string;
  /** Leg from the previous stop (or home) to this visit. */
  travelMinutes: number;
  travelMiles: number;
  travelEstimated: boolean;
  /** Actual time spent, set on completion (used for hourly pay). */
  actualMinutes?: number;
  notes: string;
  remindedAt?: string;
  completedAt?: string;
  invoiceId?: ID;
}

export interface InvoiceLine {
  visitId?: ID;
  date: LocalDate;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export type InvoiceStatus = 'issued' | 'paid';

export interface Invoice {
  id: ID;
  practiceId: ID;
  providerId: ID;
  number: string;
  periodStart: LocalDate;
  periodEnd: LocalDate;
  lines: InvoiceLine[];
  total: number;
  status: InvoiceStatus;
  createdAt: string;
  paidAt?: string;
}

export interface Database {
  version: number;
  practices: Practice[];
  users: User[];
  providerTypes: ProviderType[];
  providers: Provider[];
  visitTypes: VisitType[];
  patients: Patient[];
  requests: VisitRequest[];
  visits: Visit[];
  invoices: Invoice[];
  session: { userId: ID | null };
}

export type CollectionName = Exclude<keyof Database, 'version' | 'session'>;
export type RecordOf<C extends CollectionName> = Database[C][number];
