import type { ID, LocalDate } from './types';
import { addDays, endOfMonth, formatDate, parseLocal, startOfMonth, toLocalDate, today, weekday } from './util';

// Weekly plan for a large specialty group: start from the patients who are due
// back, work out the staff time they need, then fill it. The plan only reads
// data; staff make the changes in the systems they already use.
// APP = advanced practice provider (a PA or NP).

export type Half = 'am' | 'pm';
/** Weekly half-day, e.g. "2-am" for Tuesday morning. */
export type SlotKey = string;

export interface PlanClinician {
  id: ID;
  name: string;
  credential: string;
  kind: 'physician' | 'app';
  /** Clinic hours in the planning month, and how many are already booked. */
  availableHours: number;
  bookedHours: number;
  /** Half-days already worked each week. */
  works: SlotKey[];
  /** Extra half-days a week this person could take on. */
  canAdd: number;
}

export interface PlanVisitType {
  id: ID;
  name: string;
  minutes: number;
  /** The group's physicians decide which visit types suit an APP. */
  appAllowed: boolean;
}

export type OutreachStatus = 'open' | 'contacted' | 'booked' | 'staff' | 'declined';

export interface DuePatient {
  id: ID;
  name: string;
  phone: string;
  visitTypeId: ID;
  /** When the clinician asked them to come back. */
  dueDate: LocalDate;
  orderedById: ID;
  hasPlan: boolean;
  newProblem: boolean;
  unstable: boolean;
  recentHospital: boolean;
  monthsSincePhysician: number;
  /** Someone on staff decided this one needs a physician. */
  sentToPhysician?: boolean;
  /** On the approved invite list. */
  invited?: boolean;
  status: OutreachStatus;
}

export interface PlanRules {
  hospitalToPhysician: boolean;
  /** Physician visit needed after this many months without one. Undefined = no limit. */
  physicianEveryMonths?: number;
}

export interface SupportSlot {
  key: SlotKey;
  freeAssistants: number;
  freeRooms: number;
}

export interface PlanReport {
  month: LocalDate;
  weeklyHours: number[];
  visitsSeen: number;
  overdueSeen: number;
  invited: number;
  booked: number;
  tookOver: number;
  collected: number;
  workingDays: number;
}

export interface FitCheck {
  apps?: number;
  weeks: { available?: number; booked?: number }[];
  due: { id: ID; name: string; patients?: number; appShare?: number; minutes?: number }[];
  scheduleLead: string;
  currentTool: string;
}

export interface PlanData {
  id: ID;
  practiceId: ID;
  /** First day of the month being planned. */
  month: LocalDate;
  clinicians: PlanClinician[];
  visitTypes: PlanVisitType[];
  patients: DuePatient[];
  support: SupportSlot[];
  rules: PlanRules;
  halfDayHours: number;
  /** Staffing changes by "clinicianId|slot". */
  approved: string[];
  declined: string[];
  /** Medicare payment for a typical follow-up at the full rate. */
  paymentFull: number;
  /** Flat monthly fee per clinician, if the group wants to compare it with the return. */
  feePerClinician?: number;
  report: PlanReport;
  fit: FitCheck;
}

/** Share of the physician rate Medicare pays when the supervision rules aren't met, or for a new problem. */
export const APP_REDUCED_RATE = 0.85;

/** The month that is 8 to 12 weeks out, early enough to change the staff schedule. */
export function planningMonth(from: LocalDate = today()): LocalDate {
  return startOfMonth(addDays(from, 70));
}

export function monthName(month: LocalDate, withYear = false): string {
  return parseLocal(month).toLocaleDateString('en-US', { month: 'long', year: withYear ? 'numeric' : undefined });
}

export function slotLabel(key: SlotKey): string {
  const [d, half] = key.split('-');
  return `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][Number(d)]} ${half === 'am' ? 'morning' : 'afternoon'}`;
}

/** How many times a weekday falls in the month. Holidays are not taken out. */
export function timesInMonth(key: SlotKey, month: LocalDate): number {
  const day = Number(key.split('-')[0]);
  const end = endOfMonth(month);
  let n = 0;
  for (let d = month; d <= end; d = addDays(d, 1)) if (weekday(d) === day) n++;
  return n;
}

/** Why a visit needs a physician. Empty means it suits an APP. */
export function physicianReasons(p: DuePatient, plan: Pick<PlanData, 'rules' | 'visitTypes'>): string[] {
  const out: string[] = [];
  const type = plan.visitTypes.find((v) => v.id === p.visitTypeId);
  if (p.status === 'staff' || p.newProblem) out.push('New problem or feeling worse');
  if (!p.hasPlan) out.push('No treatment plan yet');
  if (p.unstable) out.push('Something unstable in the chart');
  if (p.sentToPhysician) out.push('Staff chose a physician');
  if (type && !type.appAllowed) out.push(`${type.name} goes to a physician`);
  if (plan.rules.hospitalToPhysician && p.recentHospital) out.push('Hospital stay in the last 30 days');
  const every = plan.rules.physicianEveryMonths;
  if (every && p.monthsSincePhysician >= every) out.push(`No physician visit in ${p.monthsSincePhysician} months`);
  return out;
}

export interface StaffingChange {
  id: string;
  clinician: PlanClinician;
  slot: SlotKey;
  times: number;
  hours: number;
  status: 'approved' | 'suggested';
}

export interface PlanSummary {
  /** Everyone still in the plan (not declined). */
  due: DuePatient[];
  overdue: number;
  app: DuePatient[];
  physician: DuePatient[];
  byType: { type: PlanVisitType; total: number; app: number }[];
  appHoursNeeded: number;
  appHoursOpen: number;
  approvedHours: number;
  suggestedHours: number;
  physicianHoursNeeded: number;
  physicianHoursOpen: number;
  changes: StaffingChange[];
  /** Hours still not covered after every approved and suggested change. */
  uncoveredHours: number;
  /** APP patients that fit the open and approved time, most overdue first. */
  fits: DuePatient[];
  /** APP patients waiting for more time. */
  waiting: DuePatient[];
  /** Fits, but not on the approved invite list yet. */
  toApprove: DuePatient[];
}

export const openHours = (c: PlanClinician) => Math.max(0, c.availableHours - c.bookedHours);
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

function parseChange(plan: PlanData, id: string, status: StaffingChange['status']): StaffingChange | undefined {
  const [clinicianId, slot] = id.split('|');
  const clinician = plan.clinicians.find((c) => c.id === clinicianId);
  if (!clinician) return undefined;
  const times = timesInMonth(slot, plan.month);
  return { id, clinician, slot, times, hours: times * plan.halfDayHours, status };
}

/** Half-days that could still be added: the APP is free, and so are a medical assistant and a room. */
export function possibleChanges(plan: PlanData, taken: string[]): StaffingChange[] {
  const out: StaffingChange[] = [];
  for (const s of plan.support) {
    const used = taken.filter((t) => t.split('|')[1] === s.key).length;
    if (used >= Math.min(s.freeAssistants, s.freeRooms)) continue;
    for (const c of plan.clinicians) {
      const id = `${c.id}|${s.key}`;
      if (c.kind !== 'app' || c.works.includes(s.key) || taken.includes(id) || plan.declined.includes(id)) continue;
      if (taken.filter((t) => t.startsWith(`${c.id}|`)).length >= c.canAdd) continue;
      const change = parseChange(plan, id, 'suggested');
      if (change && change.hours > 0) out.push(change);
    }
  }
  // Most hours first, then people who haven't been asked for extra time yet.
  const load = (c: StaffingChange) => taken.filter((t) => t.startsWith(`${c.clinician.id}|`)).length;
  return out.sort((a, b) => b.hours - a.hours || load(a) - load(b) || a.slot.localeCompare(b.slot) || a.clinician.name.localeCompare(b.clinician.name));
}

export function summarize(plan: PlanData, from: LocalDate = today()): PlanSummary {
  const minutes = (p: DuePatient) => plan.visitTypes.find((v) => v.id === p.visitTypeId)?.minutes ?? 30;
  const due = plan.patients.filter((p) => p.status !== 'declined').sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
  const app = due.filter((p) => !physicianReasons(p, plan).length);
  const physician = due.filter((p) => physicianReasons(p, plan).length);
  const appHoursNeeded = sum(app.map(minutes)) / 60;
  const appHoursOpen = sum(plan.clinicians.filter((c) => c.kind === 'app').map(openHours));

  const approved = plan.approved.map((id) => parseChange(plan, id, 'approved')).filter((c): c is StaffingChange => !!c);
  const approvedHours = sum(approved.map((c) => c.hours));
  const suggested: StaffingChange[] = [];
  let gap = appHoursNeeded - appHoursOpen - approvedHours;
  while (gap > 0) {
    const next = possibleChanges(plan, [...approved, ...suggested].map((c) => c.id))[0];
    if (!next) break;
    suggested.push(next);
    gap -= next.hours;
  }

  // People already contacted or booked keep their place, then most overdue first.
  let room = (appHoursOpen + approvedHours) * 60;
  const fits: DuePatient[] = [];
  const waiting: DuePatient[] = [];
  const held = (p: DuePatient) => (p.status === 'booked' || p.status === 'contacted' ? 0 : 1);
  for (const p of app.slice().sort((a, b) => held(a) - held(b))) {
    const m = minutes(p);
    if (!held(p) || (!waiting.length && m <= room)) {
      fits.push(p);
      room -= m;
    } else waiting.push(p);
  }

  return {
    due,
    overdue: due.filter((p) => p.dueDate < from).length,
    app,
    physician,
    byType: plan.visitTypes.map((type) => ({
      type,
      total: due.filter((p) => p.visitTypeId === type.id).length,
      app: app.filter((p) => p.visitTypeId === type.id).length,
    })),
    appHoursNeeded,
    appHoursOpen,
    approvedHours,
    suggestedHours: sum(suggested.map((c) => c.hours)),
    physicianHoursNeeded: sum(physician.map(minutes)) / 60,
    physicianHoursOpen: sum(plan.clinicians.filter((c) => c.kind === 'physician').map(openHours)),
    changes: [...approved, ...suggested],
    uncoveredHours: Math.max(0, gap),
    fits,
    waiting,
    toApprove: fits.filter((p) => !p.invited),
  };
}

export function overdueText(dueDate: LocalDate, from: LocalDate = today()): string {
  const days = Math.round((parseLocal(from).getTime() - parseLocal(dueDate).getTime()) / 86400_000);
  if (days <= 0) return `Due ${formatDate(dueDate)}`;
  return days < 14 ? `${days} day${days === 1 ? '' : 's'} overdue` : `${Math.round(days / 7)} weeks overdue`;
}

export interface FitResult {
  ready: boolean;
  openHours: number;
  minutes: number;
  roomVisits: number;
  suited: number;
  /** One extra visit per APP per working day over the four weeks. */
  target: number;
  perAppPerDay: number;
  hasRoom: boolean;
  hasPatients: boolean;
}

/** Four weeks of totals, no patient information: is there open APP time, and enough patients due back to fill it? */
export function checkFit(f: FitCheck): FitResult {
  const rows = f.due.filter((d) => d.patients);
  const suitedOf = (d: FitCheck['due'][number]) => ((d.patients ?? 0) * Math.min(100, Math.max(0, d.appShare ?? 0))) / 100;
  const suited = Math.round(sum(rows.map(suitedOf)));
  const weighted = sum(rows.map((d) => suitedOf(d) * (d.minutes || 30)));
  const minutes = suited ? weighted / sum(rows.map(suitedOf)) : 30;
  const open = sum(f.weeks.map((w) => Math.max(0, (w.available ?? 0) - (w.booked ?? 0))));
  const roomVisits = Math.floor((open * 60) / minutes);
  const target = (f.apps ?? 0) * f.weeks.length * 5;
  const ready = !!f.apps && f.weeks.every((w) => w.available !== undefined && w.booked !== undefined) && rows.length > 0 && rows.every((d) => d.appShare !== undefined);
  return {
    ready,
    openHours: open,
    minutes,
    roomVisits,
    suited,
    target,
    perAppPerDay: target ? Math.min(roomVisits, suited) / target : 0,
    hasRoom: roomVisits >= target,
    hasPatients: suited >= target,
  };
}

export function emptyFit(): FitCheck {
  return { weeks: [{}, {}, {}, {}], due: [{ id: 'fit_1', name: 'Follow-up' }], scheduleLead: '', currentTool: '' };
}

/** First day of the last full month, for the results report. */
export function lastMonth(from: LocalDate = today()): LocalDate {
  const d = parseLocal(startOfMonth(from));
  d.setMonth(d.getMonth() - 1);
  return toLocalDate(d);
}
