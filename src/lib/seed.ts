import { recomputeDayTravel } from './scheduling';
import type { Database, DayHours, Patient, Provider, ProviderType, Visit, VisitRequest, VisitType, WeeklyAvailability } from './types';
import { addDays, today, weekday } from './util';

export function emptyDatabase(): Database {
  return {
    version: 1,
    practices: [],
    users: [],
    providerTypes: [],
    providers: [],
    visitTypes: [],
    patients: [],
    requests: [],
    visits: [],
    invoices: [],
    session: { userId: null },
  };
}

const P = 'demo_prc';
const weekdays = (start: string, end: string): WeeklyAvailability => {
  const h: DayHours = { start, end };
  return [null, h, h, h, h, h, null];
};

// Fictional practice, people and addresses for the demo. Coordinates are
// spread around a mid-sized US metro so travel estimates look realistic.
const BASE = { lat: 39.952, lng: -75.165 };
const at = (dLat: number, dLng: number) => ({ lat: BASE.lat + dLat, lng: BASE.lng + dLng });

export function buildDemoDatabase(): Database {
  const db = emptyDatabase();
  db.practices.push({
    id: P,
    name: 'Riverbend Home Health (demo)',
    phone: '(555) 010-2000',
    email: 'office@riverbend.example',
    location: { address: '100 Market Plaza, Suite 300', ...at(0, 0) },
    specialties: ['Primary care', 'Geriatrics', 'Nursing', 'Wound care', 'Physical therapy'],
    qualifications: ['BLS certified', 'IV certified', 'Wound care certified', 'Phlebotomy', 'Vaccine administration'],
    invoicePrefix: 'RB-',
    nextInvoiceNumber: 1,
    reminderTemplate:
      'Hi {patient}, this is {practice}. Reminder: {provider} will visit you on {date} at {time} for your {visitType}. Reply or call {phone} with questions.',
    createdAt: new Date().toISOString(),
  });
  db.users.push(
    { id: 'demo_usr_admin', practiceId: P, name: 'Jordan Ellis', email: 'jordan@riverbend.example', role: 'admin' },
    { id: 'demo_usr_sched', practiceId: P, name: 'Casey Morgan', email: 'casey@riverbend.example', role: 'scheduler' },
  );

  const travel = (o: Partial<ProviderType['travel']>): ProviderType['travel'] => ({
    payTravelTime: false,
    travelHourlyRate: 0,
    mileageRate: 0.7,
    flatPerVisit: 0,
    dailyFreeMiles: 0,
    ...o,
  });
  const types: ProviderType[] = [
    { id: 'demo_pt_md', practiceId: P, name: 'Physician', abbreviation: 'MD', payBasis: 'per_visit', rate: 185, defaultVisitMinutes: 45, bufferMinutes: 10, travel: travel({ dailyFreeMiles: 10 }), color: '#2563eb' },
    { id: 'demo_pt_np', practiceId: P, name: 'Nurse Practitioner', abbreviation: 'NP', payBasis: 'per_visit', rate: 135, defaultVisitMinutes: 45, bufferMinutes: 10, travel: travel({ flatPerVisit: 5 }), color: '#7c3aed' },
    { id: 'demo_pt_rn', practiceId: P, name: 'Registered Nurse', abbreviation: 'RN', payBasis: 'per_visit', rate: 85, defaultVisitMinutes: 40, bufferMinutes: 10, travel: travel({ flatPerVisit: 5 }), color: '#059669' },
    { id: 'demo_pt_ma', practiceId: P, name: 'Medical Assistant', abbreviation: 'MA', payBasis: 'per_hour', rate: 26, defaultVisitMinutes: 30, bufferMinutes: 5, travel: travel({ payTravelTime: true, travelHourlyRate: 20 }), color: '#d97706' },
    { id: 'demo_pt_pt', practiceId: P, name: 'Physical Therapist', abbreviation: 'PT', payBasis: 'per_visit', rate: 115, defaultVisitMinutes: 60, bufferMinutes: 10, travel: travel({}), color: '#db2777' },
  ];
  db.providerTypes.push(...types);

  const prov = (p: Omit<Provider, 'practiceId' | 'active' | 'maxVisitsPerDay'> & Partial<Provider>): Provider => ({
    practiceId: P,
    active: true,
    maxVisitsPerDay: 7,
    ...p,
  });
  db.providers.push(
    prov({ id: 'demo_pr_1', name: 'Dr. Maya Okafor', credentials: 'MD', providerTypeId: 'demo_pt_md', specialties: ['Primary care', 'Geriatrics'], qualifications: ['BLS certified'], phone: '(555) 010-1101', email: 'maya@riverbend.example', home: { address: '22 Linden Ave', ...at(0.035, -0.04) }, availability: weekdays('09:00', '16:00'), maxVisitsPerDay: 6 }),
    prov({ id: 'demo_pr_2', name: 'Sam Reyes', credentials: 'NP', providerTypeId: 'demo_pt_np', specialties: ['Primary care', 'Wound care'], qualifications: ['BLS certified', 'Wound care certified', 'Phlebotomy'], phone: '(555) 010-1102', email: 'sam@riverbend.example', home: { address: '8 Harbor St', ...at(-0.03, 0.02) }, availability: weekdays('08:00', '17:00') }),
    prov({ id: 'demo_pr_3', name: 'Priya Nair', credentials: 'RN', providerTypeId: 'demo_pt_rn', specialties: ['Nursing', 'Wound care'], qualifications: ['BLS certified', 'IV certified', 'Wound care certified'], phone: '(555) 010-1103', email: 'priya@riverbend.example', home: { address: '415 Elm Ct', ...at(0.01, 0.06) }, availability: weekdays('07:30', '15:30') }),
    prov({ id: 'demo_pr_4', name: 'Leo Brandt', credentials: 'RN', providerTypeId: 'demo_pt_rn', specialties: ['Nursing'], qualifications: ['BLS certified', 'Phlebotomy', 'Vaccine administration'], phone: '(555) 010-1104', email: 'leo@riverbend.example', home: { address: '77 Orchard Rd', ...at(-0.05, -0.05) }, availability: [null, { start: '10:00', end: '18:00' }, { start: '10:00', end: '18:00' }, null, { start: '10:00', end: '18:00' }, { start: '10:00', end: '18:00' }, { start: '09:00', end: '13:00' }] }),
    prov({ id: 'demo_pr_5', name: 'Ana Silva', credentials: 'CMA', providerTypeId: 'demo_pt_ma', specialties: ['Primary care'], qualifications: ['Phlebotomy', 'Vaccine administration'], phone: '(555) 010-1105', email: 'ana@riverbend.example', home: { address: '310 Birch Ln', ...at(0.02, -0.01) }, availability: weekdays('08:00', '16:00'), maxVisitsPerDay: 8 }),
    prov({ id: 'demo_pr_6', name: 'Marcus Lee', credentials: 'DPT', providerTypeId: 'demo_pt_pt', specialties: ['Physical therapy'], qualifications: ['BLS certified'], phone: '(555) 010-1106', email: 'marcus@riverbend.example', home: { address: '9 Summit Dr', ...at(0.06, 0.03) }, availability: weekdays('08:30', '16:30'), maxVisitsPerDay: 6 }),
  );
  db.users.push(
    { id: 'demo_usr_p2', practiceId: P, name: 'Sam Reyes', email: 'sam@riverbend.example', role: 'provider', providerId: 'demo_pr_2' },
    { id: 'demo_usr_p3', practiceId: P, name: 'Priya Nair', email: 'priya@riverbend.example', role: 'provider', providerId: 'demo_pr_3' },
    { id: 'demo_usr_p5', practiceId: P, name: 'Ana Silva', email: 'ana@riverbend.example', role: 'provider', providerId: 'demo_pr_5' },
  );

  const vt = (v: Omit<VisitType, 'practiceId' | 'description'> & { description?: string }): VisitType => ({
    practiceId: P,
    description: '',
    ...v,
  });
  db.visitTypes.push(
    vt({ id: 'demo_vt_awv', name: 'Annual wellness visit', specialty: 'Primary care', providerTypeIds: ['demo_pt_md', 'demo_pt_np'], requiredQualifications: [], durationMinutes: 60, description: 'Yearly checkup at home.' }),
    vt({ id: 'demo_vt_sick', name: 'Sick visit', specialty: 'Primary care', providerTypeIds: ['demo_pt_md', 'demo_pt_np'], requiredQualifications: [] }),
    vt({ id: 'demo_vt_postop', name: 'Post-op check', specialty: 'Primary care', providerTypeIds: ['demo_pt_md', 'demo_pt_np', 'demo_pt_rn'], requiredQualifications: [] }),
    vt({ id: 'demo_vt_wound', name: 'Wound care', specialty: 'Wound care', providerTypeIds: ['demo_pt_np', 'demo_pt_rn'], requiredQualifications: ['Wound care certified'] }),
    vt({ id: 'demo_vt_iv', name: 'IV therapy', specialty: 'Nursing', providerTypeIds: ['demo_pt_rn', 'demo_pt_np'], requiredQualifications: ['IV certified'], durationMinutes: 75 }),
    vt({ id: 'demo_vt_labs', name: 'Lab draw', specialty: '', providerTypeIds: ['demo_pt_ma', 'demo_pt_rn', 'demo_pt_np'], requiredQualifications: ['Phlebotomy'], durationMinutes: 20 }),
    vt({ id: 'demo_vt_vacc', name: 'Vaccination', specialty: '', providerTypeIds: ['demo_pt_ma', 'demo_pt_rn'], requiredQualifications: ['Vaccine administration'], durationMinutes: 20 }),
    vt({ id: 'demo_vt_vitals', name: 'Vitals & medication review', specialty: '', providerTypeIds: ['demo_pt_ma', 'demo_pt_rn'], requiredQualifications: [] }),
    vt({ id: 'demo_vt_pteval', name: 'PT evaluation', specialty: 'Physical therapy', providerTypeIds: ['demo_pt_pt'], requiredQualifications: [], durationMinutes: 75 }),
    vt({ id: 'demo_vt_ptsess', name: 'PT session', specialty: 'Physical therapy', providerTypeIds: ['demo_pt_pt'], requiredQualifications: [] }),
  );

  const patients: [string, string, number, number][] = [
    ['Eleanor Whitfield', '14 Cedar Row', 0.012, -0.022],
    ['Harold Kim', '2201 Pine St, Apt 4', -0.008, -0.031],
    ['Rosa Delgado', '58 Willow Bend', 0.028, 0.015],
    ['Frank Novak', '903 River Rd', -0.022, 0.041],
    ['Gloria Bennett', '7 Aspen Way', 0.041, -0.012],
    ['Walter Brooks', '160 Chestnut Hill Ave', 0.055, -0.035],
    ['Irene Castillo', '45 Maple Ter', -0.035, -0.018],
    ['Thomas Wright', '381 Spruce St', 0.004, 0.027],
    ['Dorothy Evans', '12 Laurel Ct', -0.047, 0.009],
    ['Henry Adeyemi', '640 Oak Park Blvd', 0.019, 0.052],
    ['Margaret Sullivan', '29 Juniper Pl', -0.014, 0.064],
    ['George Patel', '5 Hawthorne Sq', 0.033, -0.058],
  ];
  patients.forEach(([name, address, dLat, dLng], i) => {
    const p: Patient = {
      id: `demo_pat_${i + 1}`,
      practiceId: P,
      name,
      phone: `(555) 010-3${String(i + 1).padStart(3, '0')}`,
      email: `${name.split(' ')[0].toLowerCase()}@example.com`,
      dateOfBirth: `19${40 + i}-0${(i % 9) + 1}-1${i % 9}`,
      location: { address, ...at(dLat, dLng) },
      notes: i % 3 === 0 ? 'Ring doorbell twice. Small dog.' : '',
    };
    db.patients.push(p);
  });

  // Working days around today: a few completed visits in the past week,
  // a schedule for the coming days, and open requests in the inbox.
  const t = today();
  const workday = (offset: number) => {
    let d = addDays(t, offset);
    while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, offset < 0 ? -1 : 1);
    return d;
  };
  const past1 = workday(-1);
  const past2 = workday(-2);
  const past3 = workday(-3);
  const nextAfter = (d: string) => {
    let x = addDays(d, 1);
    while (weekday(x) === 0 || weekday(x) === 6) x = addDays(x, 1);
    return x;
  };
  // next1 is today on a weekday (so the dashboard has a live day), else Monday.
  const next1 = workday(0);
  const next2 = nextAfter(next1);
  let n = 0;
  const visit = (patient: number, provider: string, type: string, date: string, time: string, minutes: number, status: Visit['status']): Visit => ({
    id: `demo_vis_${++n}`,
    practiceId: P,
    patientId: `demo_pat_${patient}`,
    providerId: provider,
    visitTypeId: type,
    start: `${date}T${time}`,
    durationMinutes: minutes,
    status,
    travelMinutes: 0,
    travelMiles: 0,
    travelEstimated: false,
    notes: '',
    actualMinutes: status === 'completed' ? minutes + (n % 3) * 5 : undefined,
    completedAt: status === 'completed' ? new Date().toISOString() : undefined,
  });
  db.visits.push(
    visit(1, 'demo_pr_2', 'demo_vt_wound', past3, '09:00', 45, 'completed'),
    visit(4, 'demo_pr_2', 'demo_vt_sick', past3, '10:30', 45, 'completed'),
    visit(9, 'demo_pr_2', 'demo_vt_awv', past3, '13:00', 60, 'completed'),
    visit(2, 'demo_pr_3', 'demo_vt_iv', past2, '08:30', 75, 'completed'),
    visit(3, 'demo_pr_3', 'demo_vt_wound', past2, '10:30', 40, 'completed'),
    visit(5, 'demo_pr_5', 'demo_vt_labs', past2, '08:30', 20, 'completed'),
    visit(7, 'demo_pr_5', 'demo_vt_vitals', past2, '09:30', 30, 'completed'),
    visit(8, 'demo_pr_5', 'demo_vt_vacc', past2, '10:30', 20, 'completed'),
    visit(6, 'demo_pr_1', 'demo_vt_awv', past1, '09:30', 60, 'completed'),
    visit(12, 'demo_pr_1', 'demo_vt_postop', past1, '11:15', 45, 'completed'),
    visit(10, 'demo_pr_6', 'demo_vt_pteval', past1, '09:00', 75, 'completed'),
    visit(11, 'demo_pr_2', 'demo_vt_postop', past1, '14:00', 45, 'no_show'),
    visit(1, 'demo_pr_3', 'demo_vt_wound', next1, '08:30', 40, 'scheduled'),
    visit(11, 'demo_pr_3', 'demo_vt_iv', next1, '10:00', 75, 'scheduled'),
    visit(4, 'demo_pr_2', 'demo_vt_wound', next1, '09:00', 45, 'scheduled'),
    visit(5, 'demo_pr_1', 'demo_vt_sick', next1, '10:00', 45, 'scheduled'),
    visit(2, 'demo_pr_5', 'demo_vt_labs', next1, '08:15', 20, 'scheduled'),
    visit(9, 'demo_pr_5', 'demo_vt_vitals', next1, '09:15', 30, 'scheduled'),
    visit(10, 'demo_pr_6', 'demo_vt_ptsess', next2, '09:00', 60, 'scheduled'),
    visit(6, 'demo_pr_1', 'demo_vt_postop', next2, '13:00', 45, 'scheduled'),
  );

  const req = (i: number, patient: number, type: string, date: string, window: VisitRequest['preferredWindow'], reason: string, source: VisitRequest['source'] = 'visit_connect'): VisitRequest => ({
    id: `demo_req_${i}`,
    practiceId: P,
    source,
    externalId: source === 'visit_connect' ? `VC-${1040 + i}` : undefined,
    patientId: `demo_pat_${patient}`,
    visitTypeId: type,
    preferredDate: date,
    preferredWindow: window,
    reason,
    status: 'open',
    createdAt: new Date().toISOString(),
  });
  db.requests.push(
    req(1, 3, 'demo_vt_awv', next1, 'morning', 'Due for annual wellness exam.'),
    req(2, 7, 'demo_vt_wound', next1, 'any', 'Pressure wound on left heel, dressing change.'),
    req(3, 8, 'demo_vt_labs', next1, 'morning', 'Fasting labs ordered by PCP.'),
    req(4, 12, 'demo_vt_pteval', next2, 'afternoon', 'Hip replacement 2 weeks ago, needs PT eval.'),
    req(5, 10, 'demo_vt_iv', next2, 'any', 'Antibiotic infusion, day 1 of 5.', 'manual'),
    req(6, 6, 'demo_vt_vacc', next1, 'afternoon', 'Flu shot.'),
  );

  // Mark the requests that already have visits as scheduled.
  let out: Database = db;
  const days = new Set(out.visits.map((v) => `${v.providerId}|${v.start.slice(0, 10)}`));
  days.forEach((key) => {
    const [pid, date] = key.split('|');
    out = recomputeDayTravel(out, pid, date);
  });
  out.session = { userId: 'demo_usr_admin' };
  return out;
}
