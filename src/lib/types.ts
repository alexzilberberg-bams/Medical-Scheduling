import type { PlanData } from './plan';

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
  /** Who the practice is: changes the wording families see and which visit categories are on. */
  organizationType?: OrganizationType;
  /** Large office group that uses the weekly plan instead of home visit scheduling. */
  weeklyPlan?: boolean;
  /** Offer non-medical help (rides, errands, light housekeeping) as its own visit category. Off by default. */
  allowNonMedical?: boolean;
  /** Hours an urgent request may wait before someone is scheduled. Default 4. */
  urgentResponseHours?: number;
  /** Hours a routine request may wait before it is overdue. Default 24. */
  routineResponseHours?: number;
  /** Months without a visit before a patient is treated as new again. Default 12. */
  newPatientAfterMonths?: number;
  createdAt: string;
}

export type OrganizationType = 'house_call_practice' | 'home_health_agency' | 'home_care_agency';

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
  /** Who does follow-ups, when that differs from the first visit. Missing = same rules every time. */
  followUp?: { specialty: string; providerTypeIds: ID[] };
  /** Overrides the provider type default visit length. */
  durationMinutes?: number;
  description: string;
  /** Medical visits (default) or non-medical help such as rides and errands. */
  category?: VisitCategory;
}

/** Whether this is the patient's first visit for this kind of care, or a follow-up. */
export type VisitStage = 'first' | 'follow_up';

export type VisitCategory = 'medical' | 'non_medical';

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
export type RequestSource = 'manual' | 'visit_connect' | 'family_form';
export type RequestStatus = 'open' | 'scheduled' | 'cancelled';
export type Urgency = 'routine' | 'urgent';
export type RequesterRelation = 'patient' | 'family' | 'caregiver' | 'clinician' | 'staff';
export type ContactPreference = 'call' | 'text' | 'email';

/** The person who asked for the visit, when it isn't the office itself. */
export interface Requester {
  relation: RequesterRelation;
  name: string;
  phone: string;
  email: string;
  /** e.g. "Daughter", "Home aide", "Dr. Patel's office". */
  relationship: string;
  contactPreference: ContactPreference;
  /** Family or caregiver only: the patient (or their legal representative) agreed that this person may see visit status. */
  patientPermission: boolean;
  /** Tell this person when the provider is on the way and when they arrive. */
  notifyOnArrival: boolean;
  /** Lives far from the patient (another city or state). */
  remote: boolean;
}

/** Repeat booking for a series of visits (wound care, PT, infusions). */
export interface Recurrence {
  /** Days between visits: 1 daily, 7 weekly, 14 every two weeks. 3.5 means twice a week (Mon/Thu pattern). */
  everyDays: number;
  /** Total number of visits in the series, including the first. */
  count: number;
  /** Try to book the same provider for every visit. */
  sameProvider: boolean;
}

/** A status the patient and approved family can see. */
export interface StatusEvent {
  at: string;
  /** Plain words for families, e.g. "Request received". */
  label: string;
}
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
  /** Who asked. Missing means the office entered it for the patient. */
  requester?: Requester;
  urgency?: Urgency;
  /** Why it's urgent, and who on staff decided. */
  urgentReason?: string;
  triagedBy?: string;
  /** Staff member responsible for this request. */
  ownerUserId?: ID;
  /** When the request should be scheduled by (ISO). */
  dueAt?: string;
  recurrence?: Recurrence;
  /** Series this request belongs to (set when booked as a series). */
  seriesId?: ID;
  /** Set when the office chose first visit or follow-up; otherwise worked out from earlier visits. */
  visitStage?: VisitStage;
  /** Patient and family wants a phone call instead of messages. */
  prefersCall?: boolean;
  /** Patient-visible timeline. */
  timeline?: StatusEvent[];
  /** First time it was scheduled, for time-to-schedule results. */
  scheduledAt?: string;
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
  /** First visit or follow-up, as booked. */
  visitStage?: VisitStage;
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
  /** Provider tapped "On my way". */
  enRouteAt?: string;
  /** Provider tapped "Arrived". */
  arrivedAt?: string;
  /** Series membership: visit 2 of 6 etc. */
  seriesId?: ID;
  seriesIndex?: number;
  seriesCount?: number;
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
  plans: PlanData[];
  session: { userId: ID | null };
}

export type CollectionName = Exclude<keyof Database, 'version' | 'session'>;
export type RecordOf<C extends CollectionName> = Database[C][number];
