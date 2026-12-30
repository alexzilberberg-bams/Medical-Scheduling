import { scheduleVisit, setVisitStatus, type ScheduleInput } from './actions';
import { checkEligibility, conflictsFor, findSlotOnDay, suggestProviders, visitDuration } from './scheduling';
import { requestStage, rulesFor } from './stages';
import { estimateTravel } from './travel';
import type { Database, ID, Practice, Recurrence, StatusEvent, Urgency, User, Visit, VisitRequest } from './types';
import { addDays, datePart, formatDate, formatTime, minutesToHhmm, newId, timePart } from './util';

// Request handling: every request has an owner, a due time and a status the
// patient and approved family can see.

export const DEFAULT_URGENT_HOURS = 4;
export const DEFAULT_ROUTINE_HOURS = 24;

export function responseHours(practice: Practice, urgency: Urgency | undefined): number {
  return urgency === 'urgent'
    ? practice.urgentResponseHours ?? DEFAULT_URGENT_HOURS
    : practice.routineResponseHours ?? DEFAULT_ROUTINE_HOURS;
}

export function dueAtFor(practice: Practice, urgency: Urgency | undefined, createdAt: string): string {
  return new Date(new Date(createdAt).getTime() + responseHours(practice, urgency) * 3600_000).toISOString();
}

/** Due time, falling back to the practice's response time for older requests. */
export function dueOf(practice: Practice, r: VisitRequest): string {
  return r.dueAt ?? dueAtFor(practice, r.urgency, r.createdAt);
}

export function isOverdue(practice: Practice, r: VisitRequest, now = new Date()): boolean {
  return r.status === 'open' && new Date(dueOf(practice, r)).getTime() < now.getTime();
}

/** "Due in 2 h 10 min", "Overdue by 35 min". */
export function dueLabel(practice: Practice, r: VisitRequest, now = new Date()): string {
  const diff = Math.round((new Date(dueOf(practice, r)).getTime() - now.getTime()) / 60000);
  const fmt = (m: number) => {
    const a = Math.abs(m);
    if (a >= 48 * 60) return `${Math.round(a / (24 * 60))} days`;
    if (a >= 60) return `${Math.floor(a / 60)} h${a % 60 ? ` ${a % 60} min` : ''}`;
    return `${a} min`;
  };
  return diff >= 0 ? `Due in ${fmt(diff)}` : `Overdue by ${fmt(diff)}`;
}

export function withEvent(r: VisitRequest, label: string, at = new Date().toISOString()): VisitRequest {
  return { ...r, timeline: [...(r.timeline ?? []), { at, label }] };
}

export type FamilyStage = 'received' | 'scheduled' | 'on_the_way' | 'arrived' | 'completed' | 'cancelled' | 'missed';

export interface FamilyStatus {
  stage: FamilyStage;
  headline: string;
  detail: string;
}

/** Plain-language status for the patient and approved family. Uses first names only. */
export function familyStatus(practice: Practice, r: VisitRequest, visit: Visit | undefined, providerName: string | undefined): FamilyStatus {
  const parts = (providerName ?? '').trim().split(/\s+/).filter(Boolean);
  const first = !parts.length ? 'Your provider' : parts[0] === 'Dr.' ? `Dr. ${parts[parts.length - 1]}` : parts[0];
  if (r.status === 'cancelled') return { stage: 'cancelled', headline: 'Request cancelled', detail: `Call ${practice.name} at ${practice.phone} if you still need a visit.` };
  if (!visit || r.status === 'open') {
    const urgent = r.urgency === 'urgent';
    return {
      stage: 'received',
      headline: 'Request received',
      detail: urgent
        ? r.triagedBy
          ? `The office marked this urgent and aims to schedule it within ${responseHours(practice, 'urgent')} hours.`
          : `You asked for an urgent visit. A nurse or provider will review it and call, aiming within ${responseHours(practice, 'urgent')} hours. For an emergency, call 911.`
        : `The office will schedule it and confirm here${r.requester?.contactPreference === 'call' || r.prefersCall ? ', and by phone' : ''}.`,
    };
  }
  const when = `${formatDate(datePart(visit.start), { weekday: true })} at ${formatTime(visit.start)}`;
  if (visit.status === 'completed') return { stage: 'completed', headline: 'Visit completed', detail: `${first} finished the visit${visit.completedAt ? ` at ${formatTime(toLocalHm(visit.completedAt))}` : ''}.` };
  if (visit.status === 'cancelled') return { stage: 'cancelled', headline: 'Visit cancelled', detail: 'The office will contact you to rebook.' };
  if (visit.status === 'no_show') return { stage: 'missed', headline: 'Visit missed', detail: `${first} couldn't complete the visit. The office will call you.` };
  if (visit.arrivedAt) return { stage: 'arrived', headline: `${first} has arrived`, detail: `Arrived at ${formatTime(toLocalHm(visit.arrivedAt))}.` };
  if (visit.enRouteAt) return { stage: 'on_the_way', headline: `${first} is on the way`, detail: `Expected around ${formatTime(addMin(toLocalHm(visit.enRouteAt), visit.travelMinutes || 20))}.` };
  return { stage: 'scheduled', headline: 'Visit scheduled', detail: `${first} will visit ${when}.` };
}

function toLocalHm(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function addMin(hhmm: string, m: number): string {
  const [h, mi] = hhmm.split(':').map(Number);
  return minutesToHhmm(h * 60 + mi + m);
}

/** People on staff who can own requests. */
export function owners(users: User[], practiceId: ID): User[] {
  return users.filter((u) => u.practiceId === practiceId && u.role !== 'provider');
}

export function recurrenceLabel(r: Recurrence): string {
  const every =
    r.everyDays === 1 ? 'daily' : r.everyDays === 3.5 ? 'twice a week' : r.everyDays === 7 ? 'weekly' : r.everyDays === 14 ? 'every 2 weeks' : `every ${r.everyDays} days`;
  return `${r.count} visits, ${every}${r.sameProvider ? ', same provider' : ''}`;
}

/** Target date of the i-th visit (0-based) in a series. */
export function seriesDate(first: string, r: Recurrence, i: number): string {
  if (r.everyDays === 3.5) return addDays(first, Math.floor(i / 2) * 7 + (i % 2 ? 3 : 0));
  return addDays(first, Math.round(i * r.everyDays));
}

export interface SeriesResult {
  db: Database;
  firstVisitId: ID;
  booked: number;
  sameProvider: number;
  leftOpen: number;
  /** Set when follow-ups moved to someone else because the first provider only does first visits. */
  followUpProviderId?: ID;
}

/**
 * Books the first visit at the chosen time, then the rest of the series:
 * same provider at the same time when free, else that provider's earliest
 * open time that day (or the next two days), else the best other match, else
 * an open request in the inbox for the office to place by hand.
 * When the visit type sends follow-ups to other provider types, the first visit
 * stays with the chosen provider and the rest go to one follow-up provider.
 */
export function scheduleSeries(db: Database, input: ScheduleInput, request: VisitRequest, recurrence: Recurrence): SeriesResult {
  const seriesId = newId('ser_');
  const count = Math.max(1, Math.min(30, Math.round(recurrence.count)));
  const visitType = db.visitTypes.find((v) => v.id === request.visitTypeId);
  const stage = visitType ? requestStage(db, request, visitType) : undefined;
  const followRules = visitType ? rulesFor(visitType, 'follow_up') : undefined;
  const firstProvider = db.providers.find((p) => p.id === input.providerId);
  const types = db.providerTypes.filter((t) => t.practiceId === input.practiceId);
  const handOff = !!(stage === 'first' && visitType?.followUp && followRules && firstProvider && checkEligibility(firstProvider, visitType, types).eligible && !checkEligibility(firstProvider, followRules, types).eligible);
  let keepId: ID | undefined = handOff ? undefined : input.providerId;
  let keepMinutes = input.durationMinutes;
  const first = scheduleVisit(db, { ...input, visitStage: stage });
  let next = tagSeries(first.db, first.visit.id, seriesId, 1, count);
  let booked = 1;
  let same = handOff ? 0 : 1;
  let leftOpen = 0;
  const patient = next.patients.find((p) => p.id === request.patientId);
  const firstDate = datePart(input.start);
  const time = timePart(input.start);
  for (let i = 1; i < count; i++) {
    const target = seriesDate(firstDate, recurrence, i);
    let placed: { providerId: ID; start: string; duration: number } | null = null;
    const provider = next.providers.find((p) => p.id === keepId);
    const type = provider ? next.providerTypes.find((t) => t.id === provider.providerTypeId) : undefined;
    if (recurrence.sameProvider && provider && patient) {
      const duration = keepMinutes;
      const exact = `${target}T${time}`;
      const hours = provider.availability[new Date(`${target}T12:00`).getDay()];
      if (hours && hours.start <= time && !conflictsFor(next, provider.id, exact, duration).length) {
        placed = { providerId: provider.id, start: exact, duration };
      } else {
        for (let d = 0; d <= 2 && !placed; d++) {
          const res = findSlotOnDay(next, provider, type, addDays(target, d), duration, patient.location, 'any');
          if (res.slot) placed = { providerId: provider.id, start: res.slot.start, duration };
        }
      }
      if (placed) same++;
    }
    if (!placed && followRules && patient) {
      const best = suggestProviders(next, input.practiceId, followRules, patient.location, { date: target, window: request.preferredWindow, lookAheadDays: 2 }).find(
        (s) => s.eligibility.eligible && s.slot,
      );
      if (best?.slot) placed = { providerId: best.provider.id, start: best.slot.start, duration: visitDuration(followRules, best.provider, best.type) };
      if (placed && !keepId) {
        // First follow-up after a hand-off: this provider takes the rest of the series.
        keepId = placed.providerId;
        keepMinutes = placed.duration;
      }
      if (placed && placed.providerId === keepId) same++;
    }
    if (placed) {
      const res = scheduleVisit(next, { practiceId: input.practiceId, patientId: input.patientId, visitTypeId: input.visitTypeId, providerId: placed.providerId, start: placed.start, durationMinutes: placed.duration, notes: input.notes, visitStage: 'follow_up' });
      next = tagSeries(res.db, res.visit.id, seriesId, i + 1, count);
      booked++;
    } else {
      const open: VisitRequest = withEvent(
        {
          ...request,
          id: newId('req_'),
          status: 'open',
          visitId: undefined,
          preferredDate: target,
          recurrence: undefined,
          seriesId,
          visitStage: 'follow_up',
          reason: `Visit ${i + 1} of ${count} in a series. ${request.reason}`.trim(),
          createdAt: new Date().toISOString(),
          scheduledAt: undefined,
          timeline: [],
        },
        'Request received',
      );
      next = { ...next, requests: [...next.requests, open] };
      leftOpen++;
    }
  }
  next = { ...next, requests: next.requests.map((r) => (r.id === request.id ? { ...r, seriesId } : r)) };
  return { db: next, firstVisitId: first.visit.id, booked, sameProvider: same, leftOpen, followUpProviderId: handOff ? keepId : undefined };
}

function tagSeries(db: Database, visitId: ID, seriesId: ID, index: number, count: number): Database {
  return { ...db, visits: db.visits.map((v) => (v.id === visitId ? { ...v, seriesId, seriesIndex: index, seriesCount: count } : v)) };
}

/**
 * Makes room for an urgent visit: each overlapping visit is cancelled and its
 * request goes back to the inbox (a request is created for visits booked
 * without one), so nothing is lost.
 */
export function bumpVisits(db: Database, visitIds: ID[], reason: string): Database {
  let next = db;
  for (const id of visitIds) {
    const v = next.visits.find((x) => x.id === id);
    if (!v || v.status !== 'scheduled') continue;
    if (!v.requestId) {
      const req: VisitRequest = withEvent(
        {
          id: newId('req_'),
          practiceId: v.practiceId,
          source: 'manual',
          patientId: v.patientId,
          visitTypeId: v.visitTypeId,
          preferredDate: datePart(v.start),
          preferredWindow: 'any',
          reason: `Moved to make room for an urgent visit. ${v.notes}`.trim(),
          status: 'scheduled',
          visitId: v.id,
          createdAt: new Date().toISOString(),
          urgency: 'routine',
          visitStage: v.visitStage,
        },
        'Request received',
      );
      next = { ...next, requests: [...next.requests, req], visits: next.visits.map((x) => (x.id === v.id ? { ...x, requestId: req.id } : x)) };
    }
    next = setVisitStatus(next, id, 'cancelled', { notes: `${v.notes ? v.notes + ' · ' : ''}Bumped: ${reason}` });
    const reqId = next.visits.find((x) => x.id === id)?.requestId;
    next = {
      ...next,
      requests: next.requests.map((r) =>
        r.id === reqId ? withEvent({ ...r, reason: r.reason.startsWith('Moved') ? r.reason : `Moved to make room for an urgent visit. ${r.reason}`.trim() }, 'The office needs to move your visit and will call you') : r,
      ),
    };
  }
  return next;
}

export interface FillCandidate {
  request: VisitRequest;
  durationMinutes: number;
  travelMinutes: number;
  estimated: boolean;
}

/**
 * Filling a late cancellation: open requests the same provider is qualified for that fit in the freed time,
 * urgent first, then those closest to their due time, then the least driving from the cancelled stop.
 */
export function fillCandidates(db: Database, practice: Practice, cancelled: Visit, limit = 5): FillCandidate[] {
  const provider = db.providers.find((p) => p.id === cancelled.providerId);
  if (!provider || !provider.active) return [];
  const type = db.providerTypes.find((t) => t.id === provider.providerTypeId);
  const types = db.providerTypes.filter((t) => t.practiceId === practice.id);
  const hours = provider.availability[new Date(`${datePart(cancelled.start)}T12:00`).getDay()];
  if (!hours) return [];
  const from = db.patients.find((p) => p.id === cancelled.patientId)?.location;
  const startMin = Number(timePart(cancelled.start).slice(0, 2)) * 60 + Number(timePart(cancelled.start).slice(3, 5));
  const endOfDay = Number(hours.end.slice(0, 2)) * 60 + Number(hours.end.slice(3, 5));
  const out: FillCandidate[] = [];
  for (const r of db.requests) {
    if (r.practiceId !== practice.id || r.status !== 'open' || r.id === cancelled.requestId) continue;
    const rawType = db.visitTypes.find((v) => v.id === r.visitTypeId);
    const patient = db.patients.find((p) => p.id === r.patientId);
    if (!rawType || !patient) continue;
    const vt = rulesFor(rawType, requestStage(db, r, rawType));
    if (!checkEligibility(provider, vt, types).eligible) continue;
    const duration = visitDuration(vt, provider, type);
    if (startMin + duration > endOfDay) continue;
    if (conflictsFor(db, provider.id, cancelled.start, duration).length) continue;
    const t = estimateTravel(from, patient.location);
    out.push({ request: r, durationMinutes: duration, travelMinutes: t.minutes, estimated: t.estimated });
  }
  return out
    .sort(
      (a, b) =>
        Number(b.request.urgency === 'urgent') - Number(a.request.urgency === 'urgent') ||
        dueOf(practice, a.request).localeCompare(dueOf(practice, b.request)) ||
        a.travelMinutes - b.travelMinutes,
    )
    .slice(0, limit);
}
