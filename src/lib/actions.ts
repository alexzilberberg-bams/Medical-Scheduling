import { recomputeDayTravel } from './scheduling';
import { upsertIn } from './store';
import type { Database, ID, Practice, ProviderType, User, Visit, VisitStage, VisitStatus } from './types';
import { datePart, newId } from './util';

// Pure database operations used by the screens. Each returns a new Database.

export interface ScheduleInput {
  /** Optional preset id, so callers can navigate to the new visit. */
  id?: ID;
  practiceId: ID;
  requestId?: ID;
  patientId: ID;
  visitTypeId: ID;
  providerId: ID;
  start: string;
  durationMinutes: number;
  overrideReason?: string;
  notes?: string;
  visitStage?: VisitStage;
}

export function scheduleVisit(db: Database, input: ScheduleInput): { db: Database; visit: Visit } {
  const visit: Visit = {
    id: input.id ?? newId('vis_'),
    practiceId: input.practiceId,
    requestId: input.requestId,
    patientId: input.patientId,
    providerId: input.providerId,
    visitTypeId: input.visitTypeId,
    start: input.start,
    durationMinutes: input.durationMinutes,
    status: 'scheduled',
    overrideReason: input.overrideReason || undefined,
    visitStage: input.visitStage,
    travelMinutes: 0,
    travelMiles: 0,
    travelEstimated: false,
    notes: input.notes ?? '',
  };
  let next: Database = { ...db, visits: [...db.visits, visit] };
  if (input.requestId) {
    next = {
      ...next,
      requests: next.requests.map((r) =>
        r.id === input.requestId
          ? {
              ...r,
              status: 'scheduled',
              visitId: visit.id,
              scheduledAt: r.scheduledAt ?? new Date().toISOString(),
              timeline: [...(r.timeline ?? []), { at: new Date().toISOString(), label: 'Visit scheduled' }],
            }
          : r,
      ),
    };
  }
  next = recomputeDayTravel(next, visit.providerId, datePart(visit.start));
  return { db: next, visit: next.visits.find((v) => v.id === visit.id)! };
}

export function moveVisit(
  db: Database,
  visitId: ID,
  changes: { providerId: ID; start: string; durationMinutes: number; overrideReason?: string },
): Database {
  const old = db.visits.find((v) => v.id === visitId);
  if (!old) return db;
  let next: Database = {
    ...db,
    visits: db.visits.map((v) => (v.id === visitId ? { ...v, ...changes, overrideReason: changes.overrideReason || undefined } : v)),
  };
  next = recomputeDayTravel(next, old.providerId, datePart(old.start));
  next = recomputeDayTravel(next, changes.providerId, datePart(changes.start));
  return next;
}

export function setVisitStatus(db: Database, visitId: ID, status: VisitStatus, extra: Partial<Visit> = {}): Database {
  const old = db.visits.find((v) => v.id === visitId);
  if (!old) return db;
  let next: Database = {
    ...db,
    visits: db.visits.map((v) =>
      v.id === visitId
        ? { ...v, ...extra, status, completedAt: status === 'completed' ? new Date().toISOString() : undefined }
        : v,
    ),
  };
  if ((status === 'completed' || status === 'no_show') && old.requestId) {
    const label = status === 'completed' ? 'Visit completed' : 'Visit missed, the office will call';
    next = { ...next, requests: next.requests.map((r) => (r.id === old.requestId ? { ...r, timeline: [...(r.timeline ?? []), { at: new Date().toISOString(), label }] } : r)) };
  }
  // A cancelled visit puts its request back in the inbox.
  if (status === 'cancelled' && old.requestId) {
    next = {
      ...next,
      requests: next.requests.map((r) =>
        r.id === old.requestId
          ? { ...r, status: 'open', visitId: undefined, timeline: [...(r.timeline ?? []), { at: new Date().toISOString(), label: 'Visit cancelled, the office will rebook' }] }
          : r,
      ),
    };
  }
  return recomputeDayTravel(next, old.providerId, datePart(old.start));
}

/** Provider taps "On my way" or "Arrived". Families with permission see it on the status page. */
export function setVisitProgress(db: Database, visitId: ID, step: 'en_route' | 'arrived'): Database {
  const now = new Date().toISOString();
  const v = db.visits.find((x) => x.id === visitId);
  if (!v) return db;
  const label = step === 'en_route' ? 'Provider on the way' : 'Provider arrived';
  return {
    ...db,
    visits: db.visits.map((x) => (x.id === visitId ? (step === 'en_route' ? { ...x, enRouteAt: now } : { ...x, arrivedAt: now, enRouteAt: x.enRouteAt ?? now }) : x)),
    requests: db.requests.map((r) => (r.id === v.requestId ? { ...r, timeline: [...(r.timeline ?? []), { at: now, label }] } : r)),
  };
}

export function defaultTravel(): ProviderType['travel'] {
  return { payTravelTime: false, travelHourlyRate: 0, mileageRate: 0.7, flatPerVisit: 0, dailyFreeMiles: 0 };
}

/** Creates a new practice with its first admin user and signs them in. */
export function createPractice(
  db: Database,
  input: { practiceName: string; adminName: string; email: string; phone: string; address: string },
): Database {
  const practiceId = newId('prc_');
  const practice: Practice = {
    id: practiceId,
    name: input.practiceName,
    phone: input.phone,
    email: input.email,
    location: { address: input.address },
    specialties: ['Primary care', 'Nursing', 'Wound care', 'Physical therapy'],
    qualifications: ['BLS certified', 'IV certified', 'Wound care certified', 'Phlebotomy'],
    invoicePrefix: 'INV-',
    nextInvoiceNumber: 1,
    reminderTemplate:
      'Hi {patient}, this is {practice}. Reminder: {provider} will visit you on {date} at {time} for your {visitType}. Reply or call {phone} with questions.',
    createdAt: new Date().toISOString(),
  };
  const user: User = { id: newId('usr_'), practiceId, name: input.adminName, email: input.email, role: 'admin' };
  let next = upsertIn(db, 'practices', practice);
  next = upsertIn(next, 'users', user);
  return { ...next, session: { userId: user.id } };
}

/** Makes sure a provider has a sign-in user so they can use the provider app. */
export function ensureProviderUser(db: Database, providerId: ID): { db: Database; userId: ID } {
  const existing = db.users.find((u) => u.providerId === providerId);
  if (existing) return { db, userId: existing.id };
  const provider = db.providers.find((p) => p.id === providerId)!;
  const user: User = {
    id: newId('usr_'),
    practiceId: provider.practiceId,
    name: provider.name,
    email: provider.email,
    role: 'provider',
    providerId,
  };
  return { db: upsertIn(db, 'users', user), userId: user.id };
}
