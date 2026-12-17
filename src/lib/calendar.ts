import type { Patient, Practice, Provider, Visit, VisitType } from './types';
import { addMinutes, formatDate, formatTime, datePart } from './util';

const icsDate = (dt: string) => dt.replace(/[-:]/g, '').slice(0, 13) + '00';
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

/** Calendar file (.ics) for one or more visits. Times are floating local time. */
export function visitsToIcs(
  items: { visit: Visit; patient?: Patient; provider?: Provider; visitType?: VisitType }[],
  practice: Practice,
  audience: 'provider' | 'patient',
): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const events = items.map(({ visit, patient, provider, visitType }) => {
    const summary =
      audience === 'provider'
        ? `${visitType?.name ?? 'Visit'}: ${patient?.name ?? 'Patient'}`
        : `${visitType?.name ?? 'Home visit'} with ${provider?.name ?? practice.name}`;
    const description =
      audience === 'provider'
        ? [patient?.phone && `Patient phone: ${patient.phone}`, patient?.notes && `Notes: ${patient.notes}`, visit.notes].filter(Boolean).join('\n')
        : `${practice.name} will visit you at home. Questions: ${practice.phone}`;
    return [
      'BEGIN:VEVENT',
      `UID:${visit.id}@medsched`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(visit.start)}`,
      `DTEND:${icsDate(addMinutes(visit.start, visit.durationMinutes))}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      patient ? `LOCATION:${icsEscape(patient.location.address)}` : '',
      'END:VEVENT',
    ]
      .filter(Boolean)
      .join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Home Visit Scheduler//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
}

/** Google Calendar "add event" link for one visit. */
export function googleCalendarLink(visit: Visit, title: string, location: string, details: string): string {
  const dates = `${icsDate(visit.start)}/${icsDate(addMinutes(visit.start, visit.durationMinutes))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, location, details });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** Fills the practice's reminder template. */
export function reminderMessage(practice: Practice, visit: Visit, patient?: Patient, provider?: Provider, visitType?: VisitType): string {
  const first = patient?.name.split(' ')[0] ?? 'there';
  return practice.reminderTemplate
    .replace(/\{patient\}/g, first)
    .replace(/\{practice\}/g, practice.name)
    .replace(/\{provider\}/g, provider?.name ?? 'your provider')
    .replace(/\{date\}/g, formatDate(datePart(visit.start), { weekday: true }))
    .replace(/\{time\}/g, formatTime(visit.start))
    .replace(/\{visitType\}/g, visitType?.name.toLowerCase() ?? 'visit')
    .replace(/\{phone\}/g, practice.phone);
}
