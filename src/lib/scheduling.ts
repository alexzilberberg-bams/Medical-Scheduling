import { estimateTravel } from './travel';
import type {
  Database,
  ID,
  LocalDate,
  Location,
  PreferredWindow,
  Provider,
  ProviderType,
  Visit,
  VisitType,
} from './types';
import { addDays, datePart, hhmmToMinutes, minutesOfDay, minutesToHhmm, today, weekday } from './util';

const SLOT_STEP = 15;
const NOON = 12 * 60;

export function visitDuration(visitType: VisitType | undefined, provider: Provider, type: ProviderType | undefined): number {
  return visitType?.durationMinutes ?? provider.visitMinutesOverride ?? type?.defaultVisitMinutes ?? 30;
}

export interface Eligibility {
  eligible: boolean;
  issues: string[];
}

/**
 * Checks a provider against a visit type. requiredSpecialty defaults to the
 * visit type's specialty; pass '' to drop the specialty rule (office override).
 */
export function checkEligibility(
  provider: Provider,
  visitType: VisitType,
  providerTypes: ProviderType[],
  requiredSpecialty: string = visitType.specialty,
): Eligibility {
  const issues: string[] = [];
  if (!provider.active) issues.push('Inactive');
  if (visitType.providerTypeIds.length && !visitType.providerTypeIds.includes(provider.providerTypeId)) {
    const allowed = visitType.providerTypeIds
      .map((id) => providerTypes.find((t) => t.id === id)?.abbreviation)
      .filter(Boolean)
      .join(', ');
    issues.push(`Provider type not allowed (needs ${allowed})`);
  }
  if (requiredSpecialty && !provider.specialties.includes(requiredSpecialty)) {
    issues.push(`No ${requiredSpecialty} specialty`);
  }
  const missing = visitType.requiredQualifications.filter((q) => !provider.qualifications.includes(q));
  if (missing.length) issues.push(`Missing ${missing.join(', ')}`);
  return { eligible: issues.length === 0, issues };
}

export function providerDayVisits(db: Database, providerId: ID, date: LocalDate, excludeVisitId?: ID): Visit[] {
  return db.visits
    .filter(
      (v) =>
        v.providerId === providerId &&
        v.id !== excludeVisitId &&
        datePart(v.start) === date &&
        (v.status === 'scheduled' || v.status === 'completed'),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
}

export interface Slot {
  date: LocalDate;
  startMinutes: number;
  start: string; // LocalDateTime
  travelInMinutes: number;
  travelInMiles: number;
  /** Extra driving this visit adds to the provider's day. */
  addedTravelMinutes: number;
  estimated: boolean;
}

export interface SlotResult {
  slot: Slot | null;
  reason?: string;
}

function patientLocation(db: Database, patientId: ID): Location | undefined {
  return db.patients.find((p) => p.id === patientId)?.location;
}

/** Finds the earliest slot on one day that fits the visit plus travel. */
export function findSlotOnDay(
  db: Database,
  provider: Provider,
  type: ProviderType | undefined,
  date: LocalDate,
  duration: number,
  location: Location,
  window: PreferredWindow,
  excludeVisitId?: ID,
): SlotResult {
  const hours = provider.availability[weekday(date)];
  if (!hours) return { slot: null, reason: 'Not working this day' };
  const buffer = type?.bufferMinutes ?? 0;
  const dayVisits = providerDayVisits(db, provider.id, date, excludeVisitId);
  if (dayVisits.length >= provider.maxVisitsPerDay) return { slot: null, reason: 'Fully booked' };

  // Today, never offer a start time that has already passed.
  const now = new Date();
  const earliestToday = date === today() ? now.getHours() * 60 + now.getMinutes() + 30 : 0;
  if (date < today()) return { slot: null, reason: 'In the past' };
  const dayStart = Math.max(hhmmToMinutes(hours.start), earliestToday);
  const dayEnd = hhmmToMinutes(hours.end);
  const windowStart = window === 'afternoon' ? Math.max(dayStart, NOON) : dayStart;
  const windowLatestStart = window === 'morning' ? NOON - 1 : dayEnd;

  let prevEnd = dayStart;
  let prevLoc: Location = provider.home;
  for (let i = 0; i <= dayVisits.length; i++) {
    const next = dayVisits[i];
    const nextLoc = next ? patientLocation(db, next.patientId) : undefined;
    const travelIn = estimateTravel(prevLoc, location);
    const arrival = prevEnd + travelIn.minutes;
    let start = Math.max(windowStart, Math.ceil(arrival / SLOT_STEP) * SLOT_STEP);
    const end = start + duration;
    let fits = start <= windowLatestStart;
    if (next) {
      const travelOut = estimateTravel(location, nextLoc);
      fits = fits && end + buffer + travelOut.minutes <= minutesOfDay(next.start);
      if (fits) {
        const direct = estimateTravel(prevLoc, nextLoc).minutes;
        return {
          slot: {
            date,
            startMinutes: start,
            start: `${date}T${minutesToHhmm(start)}`,
            travelInMinutes: travelIn.minutes,
            travelInMiles: travelIn.miles,
            addedTravelMinutes: Math.max(0, travelIn.minutes + travelOut.minutes - direct),
            estimated: travelIn.estimated || travelOut.estimated,
          },
        };
      }
      prevEnd = minutesOfDay(next.start) + next.durationMinutes + buffer;
      prevLoc = nextLoc ?? prevLoc;
    } else {
      fits = fits && end <= dayEnd;
      if (fits) {
        const home = estimateTravel(location, provider.home).minutes;
        const direct = estimateTravel(prevLoc, provider.home).minutes;
        return {
          slot: {
            date,
            startMinutes: start,
            start: `${date}T${minutesToHhmm(start)}`,
            travelInMinutes: travelIn.minutes,
            travelInMiles: travelIn.miles,
            addedTravelMinutes: Math.max(0, travelIn.minutes + home - direct),
            estimated: travelIn.estimated,
          },
        };
      }
    }
  }
  return { slot: null, reason: window === 'any' ? 'No open time' : `No open ${window} time` };
}

export interface Suggestion {
  provider: Provider;
  type?: ProviderType;
  eligibility: Eligibility;
  duration: number;
  slot: Slot | null;
  reason?: string;
}

export interface SuggestOptions {
  date: LocalDate;
  window: PreferredWindow;
  /** '' drops the specialty rule; undefined uses the visit type's specialty. */
  requiredSpecialty?: string;
  /** Days to look ahead when the date has no room. */
  lookAheadDays?: number;
  excludeVisitId?: ID;
}

export function suggestProviders(
  db: Database,
  practiceId: ID,
  visitType: VisitType,
  patientLoc: Location,
  opts: SuggestOptions,
): Suggestion[] {
  const types = db.providerTypes.filter((t) => t.practiceId === practiceId);
  const providers = db.providers.filter((p) => p.practiceId === practiceId);
  const look = opts.lookAheadDays ?? 6;
  const out: Suggestion[] = providers.map((provider) => {
    const type = types.find((t) => t.id === provider.providerTypeId);
    const eligibility = checkEligibility(provider, visitType, types, opts.requiredSpecialty ?? visitType.specialty);
    const duration = visitDuration(visitType, provider, type);
    let firstReason: string | undefined;
    if (provider.active) {
      for (let d = 0; d <= look; d++) {
        const date = addDays(opts.date, d);
        const res = findSlotOnDay(db, provider, type, date, duration, patientLoc, opts.window, opts.excludeVisitId);
        if (res.slot) return { provider, type, eligibility, duration, slot: res.slot };
        if (d === 0) firstReason = res.reason;
      }
    }
    return { provider, type, eligibility, duration, slot: null, reason: firstReason ?? 'Inactive' };
  });
  return out.sort((a, b) => {
    const rank = (s: Suggestion) => (s.eligibility.eligible ? 0 : 2) + (s.slot ? 0 : 1);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.slot && b.slot) {
      if (a.slot.date !== b.slot.date) return a.slot.date.localeCompare(b.slot.date);
      if (a.slot.addedTravelMinutes !== b.slot.addedTravelMinutes)
        return a.slot.addedTravelMinutes - b.slot.addedTravelMinutes;
      return a.slot.startMinutes - b.slot.startMinutes;
    }
    return a.provider.name.localeCompare(b.provider.name);
  });
}

/** Recalculates travel legs for a provider's day: home -> visit 1 -> visit 2 ... */
export function recomputeDayTravel(db: Database, providerId: ID, date: LocalDate): Database {
  const provider = db.providers.find((p) => p.id === providerId);
  if (!provider) return db;
  const day = providerDayVisits(db, providerId, date);
  const updates = new Map<ID, Partial<Visit>>();
  let prev: Location = provider.home;
  for (const v of day) {
    const loc = patientLocation(db, v.patientId);
    const t = estimateTravel(prev, loc);
    updates.set(v.id, { travelMinutes: t.minutes, travelMiles: t.miles, travelEstimated: t.estimated });
    prev = loc ?? prev;
  }
  if (!updates.size) return db;
  return { ...db, visits: db.visits.map((v) => (updates.has(v.id) ? { ...v, ...updates.get(v.id) } : v)) };
}

/** Return leg from the last stop of the day back to the provider's home. */
export function returnLeg(db: Database, providerId: ID, date: LocalDate) {
  const provider = db.providers.find((p) => p.id === providerId);
  const day = providerDayVisits(db, providerId, date);
  if (!provider || !day.length) return null;
  const last = day[day.length - 1];
  return estimateTravel(patientLocation(db, last.patientId), provider.home);
}

/** Returns visits that overlap the given time for a provider (for warnings). */
export function conflictsFor(db: Database, providerId: ID, start: string, duration: number, excludeVisitId?: ID): Visit[] {
  const date = datePart(start);
  const s = minutesOfDay(start);
  const e = s + duration;
  return providerDayVisits(db, providerId, date, excludeVisitId).filter((v) => {
    const vs = minutesOfDay(v.start);
    const ve = vs + v.durationMinutes;
    return vs < e && s < ve;
  });
}
