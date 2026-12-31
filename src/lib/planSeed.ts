import { emptyFit, lastMonth, planningMonth, type DuePatient, type PlanClinician, type PlanData } from './plan';
import type { Practice, User } from './types';
import { addDays, endOfMonth, parseLocal, today } from './util';

// Fictional cardiology group for the weekly plan demo. All people and numbers are made up.
export const GROUP_ID = 'demo_grp';

const PHYSICIANS = ['Helen Marsh', 'Victor Osei', 'Lena Fischer', 'Raj Malhotra', 'Colin Drake', 'Teresa Molina', 'Naomi Blum', 'Peter Lindqvist', 'Grace Adebayo', 'Owen Hartley'];
const APPS: [string, string][] = [['Dana Whitlock', 'PA'], ['Miguel Santos', 'PA'], ['Erin Kessler', 'PA'], ['Tariq Hassan', 'PA'], ['Julia Novak', 'PA'], ['Ben Calloway', 'PA'], ['Sofia Marin', 'NP'], ['Kate Lindgren', 'NP']];
const FIRST = ['Alice', 'Bernard', 'Carmen', 'Douglas', 'Elena', 'Francis', 'Gail', 'Howard', 'Inez', 'Jerome', 'Kathleen', 'Leonard', 'Marta', 'Nelson', 'Olive', 'Philip', 'Ruth', 'Stanley', 'Theresa', 'Vernon'];
const LAST = ['Abbott', 'Barlow', 'Costa', 'Dunn', 'Engel', 'Farley', 'Goss', 'Hale', 'Ibarra', 'Joyce', 'Keane', 'Lowry', 'Mercer', 'Nash', 'Ortega'];

export function buildGroupDemo(): { practice: Practice; user: User; plan: PlanData } {
  const month = planningMonth();
  const now = today();
  const practice: Practice = {
    id: GROUP_ID,
    name: 'Northgate Cardiology Group (demo)',
    phone: '(555) 010-9000',
    email: 'operations@northgate.example',
    location: { address: '400 Northgate Pkwy' },
    specialties: ['Cardiology'],
    qualifications: [],
    invoicePrefix: 'NG-',
    nextInvoiceNumber: 1,
    reminderTemplate: '',
    weeklyPlan: true,
    createdAt: new Date().toISOString(),
  };
  const user: User = { id: 'demo_grp_ops', practiceId: GROUP_ID, name: 'Robin Avery', email: 'robin@northgate.example', role: 'admin' };

  const physicianOpen = [9, 6, 8, 5, 10, 7, 6, 8, 5, 6];
  const appOpen = [11, 6, 9, 8, 10, 5, 9, 7];
  const slots = (skip: number[]) => ['1-am', '1-pm', '2-am', '2-pm', '3-am', '3-pm', '4-am', '4-pm', '5-am', '5-pm'].filter((_, i) => !skip.includes(i));
  const appOff = [[3], [4], [2, 7], [9], [3, 5], [8], [5], [6, 9]];
  const clinicians: PlanClinician[] = [
    ...PHYSICIANS.map((name, i) => ({ id: `grp_md_${i + 1}`, name: `Dr. ${name}`, credential: 'MD', kind: 'physician' as const, availableHours: 120, bookedHours: 120 - physicianOpen[i], works: slots([9]), canAdd: 0 })),
    ...APPS.map(([name, credential], i) => {
      const availableHours = 144 - appOff[i].length * 8;
      return { id: `grp_app_${i + 1}`, name, credential, kind: 'app' as const, availableHours, bookedHours: availableHours - appOpen[i], works: slots(appOff[i]), canAdd: 1 };
    }),
  ];

  const visitTypes: PlanData['visitTypes'] = [
    { id: 'grp_vt_bp', name: 'Blood pressure follow-up', minutes: 20, appAllowed: true },
    { id: 'grp_vt_hf', name: 'Heart failure follow-up', minutes: 40, appAllowed: true },
    { id: 'grp_vt_af', name: 'Heart rhythm follow-up', minutes: 30, appAllowed: true },
    { id: 'grp_vt_chol', name: 'Cholesterol and medicine check', minutes: 30, appAllowed: true },
    { id: 'grp_vt_valve', name: 'Valve disease review', minutes: 40, appAllowed: false },
  ];

  // 300 patients due back with nothing booked: 200 suit an APP, 100 need a physician.
  const span = Math.round((parseLocal(endOfMonth(month)).getTime() - parseLocal(now).getTime()) / 86400_000);
  const patients: DuePatient[] = Array.from({ length: 300 }, (_, i) => {
    const suits = i % 3 !== 2;
    const n = suits ? Math.floor(i / 3) * 2 + (i % 3) : Math.floor(i / 3);
    // For the 200: 50 at 20 minutes, 50 at 40 and 100 at 30, which is 100 hours.
    const typeIndex = suits ? n % 4 : n % 5;
    const why = suits || typeIndex === 4 ? -1 : n % 4;
    const spread = (i * 97) % 300;
    // Two in five are already overdue, by up to 20 weeks.
    const dueDate = spread < 120 ? addDays(now, -1 - Math.floor((spread * 140) / 120)) : addDays(now, Math.floor(((spread - 120) * span) / 180));
    return {
      id: `grp_pat_${i + 1}`,
      name: `${FIRST[i % 20]} ${LAST[(i + Math.floor(i / 60)) % 15]}`,
      phone: `(555) 010-${String(4000 + i)}`,
      visitTypeId: visitTypes[typeIndex].id,
      dueDate,
      orderedById: `grp_md_${(i % 10) + 1}`,
      hasPlan: why !== 0,
      newProblem: why === 1,
      unstable: why === 2,
      recentHospital: why === 3,
      monthsSincePhysician: 3 + (i % 8),
      status: 'open',
    };
  });

  const plan: PlanData = {
    id: 'demo_grp_plan',
    practiceId: GROUP_ID,
    month,
    clinicians,
    visitTypes,
    patients,
    support: [
      { key: '2-pm', freeAssistants: 2, freeRooms: 2 },
      { key: '3-am', freeAssistants: 1, freeRooms: 2 },
      { key: '3-pm', freeAssistants: 1, freeRooms: 1 },
      { key: '4-pm', freeAssistants: 1, freeRooms: 1 },
      { key: '5-am', freeAssistants: 1, freeRooms: 2 },
      { key: '5-pm', freeAssistants: 2, freeRooms: 3 },
    ],
    rules: { hospitalToPhysician: true, physicianEveryMonths: 12 },
    halfDayHours: 4,
    approved: [],
    declined: [],
    paymentFull: 134.27,
    report: { month: lastMonth(), weeklyHours: [11, 14.5, 17, 19.5], visitsSeen: 124, overdueSeen: 88, invited: 170, booked: 136, tookOver: 9, collected: 14880, workingDays: 20 },
    fit: {
      ...emptyFit(),
      apps: 8,
      weeks: [{ available: 272, booked: 249 }, { available: 272, booked: 253 }, { available: 264, booked: 243 }, { available: 272, booked: 251 }],
      due: [
        { id: 'fit_1', name: 'Blood pressure follow-up', patients: 90, appShare: 80, minutes: 20 },
        { id: 'fit_2', name: 'Heart rhythm follow-up', patients: 120, appShare: 70, minutes: 30 },
        { id: 'fit_3', name: 'Heart failure follow-up', patients: 90, appShare: 50, minutes: 40 },
      ],
      scheduleLead: '10 weeks ahead, set by the operations manager',
      currentTool: 'Monthly recall list, called by the front desk',
    },
  };
  return { practice, user, plan };
}
