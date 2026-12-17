import type { Database, ID, Patient, PreferredWindow, VisitRequest, VisitType } from './types';
import { addDays, newId, today } from './util';

// Adapter for bookings coming from Visit Connect. Until the real connection
// exists, the office pastes or uploads bookings in this shape (or uses the
// sample generator). When an API or webhook is available, it should produce
// the same VisitConnectBooking objects and call importBookings.

export interface VisitConnectBooking {
  bookingId: string;
  patient: {
    firstName: string;
    lastName: string;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    address: string;
    lat?: number;
    lng?: number;
  };
  /** Service name as booked in Visit Connect, matched to a visit type by name. */
  service: string;
  requestedDate: string; // YYYY-MM-DD
  timePreference?: 'morning' | 'afternoon' | 'any';
  notes?: string;
}

export interface PreviewRow {
  booking: VisitConnectBooking;
  visitTypeId: ID | null;
  existingPatientId: ID | null;
  duplicate: boolean;
  errors: string[];
}

export function parseBookings(text: string): { bookings: VisitConnectBooking[]; error?: string } {
  try {
    const data = JSON.parse(text);
    const list = Array.isArray(data) ? data : Array.isArray(data?.bookings) ? data.bookings : [data];
    return { bookings: list as VisitConnectBooking[] };
  } catch (e) {
    return { bookings: [], error: 'That is not valid JSON. Paste the bookings export, or load the sample.' };
  }
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase();
const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '');

export function matchVisitType(service: string, visitTypes: VisitType[]): VisitType | undefined {
  const s = norm(service);
  return (
    visitTypes.find((v) => norm(v.name) === s) ??
    visitTypes.find((v) => s.includes(norm(v.name)) || norm(v.name).includes(s))
  );
}

export function previewBookings(db: Database, practiceId: ID, bookings: VisitConnectBooking[]): PreviewRow[] {
  const visitTypes = db.visitTypes.filter((v) => v.practiceId === practiceId);
  const patients = db.patients.filter((p) => p.practiceId === practiceId);
  const existingIds = new Set(
    db.requests.filter((r) => r.practiceId === practiceId && r.externalId).map((r) => r.externalId!),
  );
  return bookings.map((b) => {
    const errors: string[] = [];
    if (!b?.bookingId) errors.push('Missing bookingId');
    if (!b?.patient?.firstName && !b?.patient?.lastName) errors.push('Missing patient name');
    if (!b?.patient?.address) errors.push('Missing patient address');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b?.requestedDate ?? '')) errors.push('requestedDate must be YYYY-MM-DD');
    const vt = b?.service ? matchVisitType(b.service, visitTypes) : undefined;
    const fullName = norm(`${b?.patient?.firstName ?? ''} ${b?.patient?.lastName ?? ''}`);
    const phone = digits(b?.patient?.phone);
    const existing = patients.find(
      (p) => (phone && digits(p.phone) === phone) || (norm(p.name) === fullName && (!b.patient.dateOfBirth || p.dateOfBirth === b.patient.dateOfBirth)),
    );
    return {
      booking: b,
      visitTypeId: vt?.id ?? null,
      existingPatientId: existing?.id ?? null,
      duplicate: !!b?.bookingId && existingIds.has(b.bookingId),
      errors,
    };
  });
}

/** Adds requests (and new patients) for valid, non-duplicate rows that have a visit type. */
export function importBookings(db: Database, practiceId: ID, rows: PreviewRow[]): { db: Database; imported: number } {
  const newPatients: Patient[] = [];
  const newRequests: VisitRequest[] = [];
  for (const row of rows) {
    if (row.errors.length || row.duplicate || !row.visitTypeId) continue;
    const b = row.booking;
    let patientId = row.existingPatientId;
    if (!patientId) {
      const p: Patient = {
        id: newId('pat_'),
        practiceId,
        name: `${b.patient.firstName ?? ''} ${b.patient.lastName ?? ''}`.trim(),
        phone: b.patient.phone ?? '',
        email: b.patient.email ?? '',
        dateOfBirth: b.patient.dateOfBirth ?? '',
        location: { address: b.patient.address, lat: b.patient.lat, lng: b.patient.lng },
        notes: '',
      };
      newPatients.push(p);
      patientId = p.id;
    }
    const window: PreferredWindow = b.timePreference === 'morning' || b.timePreference === 'afternoon' ? b.timePreference : 'any';
    newRequests.push({
      id: newId('req_'),
      practiceId,
      source: 'visit_connect',
      externalId: b.bookingId,
      patientId,
      visitTypeId: row.visitTypeId,
      preferredDate: b.requestedDate,
      preferredWindow: window,
      reason: b.notes ?? '',
      status: 'open',
      createdAt: new Date().toISOString(),
    });
  }
  return {
    imported: newRequests.length,
    db: { ...db, patients: [...db.patients, ...newPatients], requests: [...db.requests, ...newRequests] },
  };
}

/** Sample bookings in the expected format, using this practice's visit types. */
export function sampleBookings(visitTypes: VisitType[], center?: { lat?: number; lng?: number }): VisitConnectBooking[] {
  const names = [
    ['Beatrice', 'Holloway', '18 Garden Walk'],
    ['Raymond', 'Ochoa', '702 Quarry Ln'],
    ['Lillian', 'Park', '33 Fairview Ave, Unit 2'],
  ];
  const lat = center?.lat ?? 39.952;
  const lng = center?.lng ?? -75.165;
  const stamp = Date.now().toString().slice(-5);
  return names.map(([first, last, address], i) => ({
    bookingId: `VC-${stamp}${i}`,
    patient: {
      firstName: first,
      lastName: last,
      phone: `(555) 010-7${stamp.slice(-2)}${i}`,
      email: `${first.toLowerCase()}@example.com`,
      dateOfBirth: `19${45 + i * 7}-0${i + 3}-15`,
      address,
      lat: Math.round((lat + (i - 1) * 0.025) * 10000) / 10000,
      lng: Math.round((lng + (1 - i) * 0.03) * 10000) / 10000,
    },
    service: visitTypes[i % Math.max(1, visitTypes.length)]?.name ?? 'Sick visit',
    requestedDate: addDays(today(), i + 1),
    timePreference: (['morning', 'any', 'afternoon'] as const)[i],
    notes: ['Booked online. Prefers a call before arrival.', 'Caregiver will be present.', 'Second-floor apartment, no elevator.'][i],
  }));
}
