import { returnLeg } from './scheduling';
import type { Database, ID, Invoice, InvoiceLine, LocalDate, Provider, ProviderType, Visit } from './types';
import { datePart, formatMinutes, inRange, newId, round2 } from './util';

export function effectiveRate(provider: Provider, type: ProviderType): number {
  return provider.rateOverride ?? type.rate;
}

export function visitMinutesWorked(v: Visit): number {
  return v.actualMinutes ?? v.durationMinutes;
}

/** What the office owes the provider for the visit itself. */
export function visitBasePay(v: Visit, provider: Provider, type: ProviderType): number {
  const rate = effectiveRate(provider, type);
  return type.payBasis === 'per_visit' ? rate : round2((rate * visitMinutesWorked(v)) / 60);
}

export function travelTimePay(v: Visit, type: ProviderType): number {
  return type.travel.payTravelTime ? round2((v.travelMinutes / 60) * type.travel.travelHourlyRate) : 0;
}

export function estimatedVisitPay(v: Pick<Visit, 'durationMinutes' | 'travelMinutes'>, provider: Provider, type: ProviderType) {
  const base = visitBasePay({ ...(v as Visit), actualMinutes: undefined }, provider, type);
  const travel = travelTimePay(v as Visit, type);
  return round2(base + travel);
}

function lookup(db: Database, providerId: ID) {
  const provider = db.providers.find((p) => p.id === providerId);
  const type = provider ? db.providerTypes.find((t) => t.id === provider.providerTypeId) : undefined;
  return { provider, type };
}

export function completedVisits(db: Database, providerId: ID, start: LocalDate, end: LocalDate): Visit[] {
  return db.visits
    .filter((v) => v.providerId === providerId && v.status === 'completed' && inRange(datePart(v.start), start, end))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Invoice lines for completed visits in the period (visit pay + paid travel time). */
export function payLines(db: Database, providerId: ID, visits: Visit[]): InvoiceLine[] {
  const { provider, type } = lookup(db, providerId);
  if (!provider || !type) return [];
  const rate = effectiveRate(provider, type);
  const lines: InvoiceLine[] = [];
  for (const v of visits) {
    const vt = db.visitTypes.find((t) => t.id === v.visitTypeId);
    const patient = db.patients.find((p) => p.id === v.patientId);
    const date = datePart(v.start);
    const label = `${vt?.name ?? 'Visit'}${patient ? ` (${initials(patient.name)})` : ''}`;
    if (type.payBasis === 'per_visit') {
      lines.push({ visitId: v.id, date, description: label, quantity: 1, unit: 'visit', rate, amount: rate });
    } else {
      const hours = round2(visitMinutesWorked(v) / 60);
      lines.push({ visitId: v.id, date, description: label, quantity: hours, unit: 'hr', rate, amount: round2(hours * rate) });
    }
    const tp = travelTimePay(v, type);
    if (tp > 0) {
      lines.push({
        visitId: v.id,
        date,
        description: `Travel time to visit (${formatMinutes(v.travelMinutes)})`,
        quantity: round2(v.travelMinutes / 60),
        unit: 'hr',
        rate: type.travel.travelHourlyRate,
        amount: tp,
      });
    }
  }
  return lines;
}

export function sumLines(lines: InvoiceLine[]): number {
  return round2(lines.reduce((s, l) => s + l.amount, 0));
}

/** Initials only, so pay documents do not carry full patient names. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + '.')
    .join('');
}

export interface TravelDay {
  date: LocalDate;
  legs: { description: string; miles: number; minutes: number; estimated: boolean }[];
  totalMiles: number;
  reimbursableMiles: number;
  mileageAmount: number;
  visits: number;
  allowanceAmount: number;
  total: number;
}

export interface TravelReport {
  days: TravelDay[];
  totalMiles: number;
  reimbursableMiles: number;
  mileageAmount: number;
  allowanceAmount: number;
  total: number;
  travelMinutes: number;
  mileageRate: number;
}

/** Mileage and travel allowance owed for completed visits, day by day. */
export function travelReport(db: Database, providerId: ID, start: LocalDate, end: LocalDate): TravelReport {
  const { provider, type } = lookup(db, providerId);
  const empty: TravelReport = {
    days: [],
    totalMiles: 0,
    reimbursableMiles: 0,
    mileageAmount: 0,
    allowanceAmount: 0,
    total: 0,
    travelMinutes: 0,
    mileageRate: type?.travel.mileageRate ?? 0,
  };
  if (!provider || !type) return empty;
  const visits = completedVisits(db, providerId, start, end);
  const byDate = new Map<LocalDate, Visit[]>();
  visits.forEach((v) => byDate.set(datePart(v.start), [...(byDate.get(datePart(v.start)) ?? []), v]));
  const days: TravelDay[] = [];
  for (const [date, list] of [...byDate.entries()].sort()) {
    const legs = list.map((v) => {
      const patient = db.patients.find((p) => p.id === v.patientId);
      return {
        description: `To ${patient ? initials(patient.name) : 'patient'} — ${patient?.location.address ?? ''}`,
        miles: v.travelMiles,
        minutes: v.travelMinutes,
        estimated: v.travelEstimated,
      };
    });
    // Return home only counts when the last visit of the day is completed.
    const allDay = db.visits.filter(
      (v) => v.providerId === providerId && datePart(v.start) === date && (v.status === 'completed' || v.status === 'scheduled'),
    );
    const last = allDay.sort((a, b) => a.start.localeCompare(b.start))[allDay.length - 1];
    if (last && last.status === 'completed') {
      const back = returnLeg(db, providerId, date);
      if (back) legs.push({ description: 'Return to home base', miles: back.miles, minutes: back.minutes, estimated: back.estimated });
    }
    const totalMiles = round2(legs.reduce((s, l) => s + l.miles, 0));
    const reimbursableMiles = round2(Math.max(0, totalMiles - type.travel.dailyFreeMiles));
    const mileageAmount = round2(reimbursableMiles * type.travel.mileageRate);
    const allowanceAmount = round2(list.length * type.travel.flatPerVisit);
    days.push({
      date,
      legs,
      totalMiles,
      reimbursableMiles,
      mileageAmount,
      visits: list.length,
      allowanceAmount,
      total: round2(mileageAmount + allowanceAmount),
    });
  }
  const sum = (f: (d: TravelDay) => number) => round2(days.reduce((s, d) => s + f(d), 0));
  return {
    days,
    totalMiles: sum((d) => d.totalMiles),
    reimbursableMiles: sum((d) => d.reimbursableMiles),
    mileageAmount: sum((d) => d.mileageAmount),
    allowanceAmount: sum((d) => d.allowanceAmount),
    total: sum((d) => d.total),
    travelMinutes: days.reduce((s, d) => s + d.legs.reduce((a, l) => a + l.minutes, 0), 0),
    mileageRate: type.travel.mileageRate,
  };
}

/** Creates an invoice for completed visits in the period that are not on an invoice yet. */
export function createInvoice(
  db: Database,
  practiceId: ID,
  providerId: ID,
  start: LocalDate,
  end: LocalDate,
): { db: Database; invoice: Invoice | null } {
  const practice = db.practices.find((p) => p.id === practiceId);
  if (!practice) return { db, invoice: null };
  const visits = completedVisits(db, providerId, start, end).filter((v) => !v.invoiceId);
  const lines = payLines(db, providerId, visits);
  if (!lines.length) return { db, invoice: null };
  const invoice: Invoice = {
    id: newId('inv_'),
    practiceId,
    providerId,
    number: `${practice.invoicePrefix}${String(practice.nextInvoiceNumber).padStart(4, '0')}`,
    periodStart: start,
    periodEnd: end,
    lines,
    total: sumLines(lines),
    status: 'issued',
    createdAt: new Date().toISOString(),
  };
  const ids = new Set(visits.map((v) => v.id));
  return {
    invoice,
    db: {
      ...db,
      invoices: [...db.invoices, invoice],
      practices: db.practices.map((p) => (p.id === practiceId ? { ...p, nextInvoiceNumber: p.nextInvoiceNumber + 1 } : p)),
      visits: db.visits.map((v) => (ids.has(v.id) ? { ...v, invoiceId: invoice.id } : v)),
    },
  };
}

/** Deleting an invoice frees its visits to be invoiced again. */
export function voidInvoice(db: Database, invoiceId: ID): Database {
  return {
    ...db,
    invoices: db.invoices.filter((i) => i.id !== invoiceId),
    visits: db.visits.map((v) => (v.invoiceId === invoiceId ? { ...v, invoiceId: undefined } : v)),
  };
}
