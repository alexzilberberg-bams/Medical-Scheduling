import type { LocalDate, LocalDateTime } from './types';

export function newId(prefix = ''): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}${time}${rand}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toLocalDateTime(d: Date): LocalDateTime {
  return `${toLocalDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parses "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" as local time. */
export function parseLocal(s: string): Date {
  const [datePart, timePart = '00:00'] = s.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0);
}

export function today(): LocalDate {
  return toLocalDate(new Date());
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = parseLocal(date);
  d.setDate(d.getDate() + days);
  return toLocalDate(d);
}

export function addMinutes(dt: LocalDateTime, minutes: number): LocalDateTime {
  const d = parseLocal(dt);
  d.setMinutes(d.getMinutes() + minutes);
  return toLocalDateTime(d);
}

export function datePart(dt: LocalDateTime): LocalDate {
  return dt.slice(0, 10);
}

export function timePart(dt: LocalDateTime): string {
  return dt.slice(11, 16);
}

/** "08:30" -> 510 */
export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToHhmm(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
}

export function minutesOfDay(dt: LocalDateTime): number {
  return hhmmToMinutes(timePart(dt));
}

export function weekday(date: LocalDate): number {
  return parseLocal(date).getDay();
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatDate(date: LocalDate, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = parseLocal(date);
  return d.toLocaleDateString('en-US', {
    weekday: opts.weekday ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
    year: opts.year ? 'numeric' : undefined,
  });
}

export function formatTime(dtOrHhmm: string): string {
  const hhmm = dtOrHhmm.includes('T') ? timePart(dtOrHhmm) : dtOrHhmm;
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

export function formatDateTime(dt: LocalDateTime): string {
  return `${formatDate(datePart(dt), { weekday: true })}, ${formatTime(dt)}`;
}

export function formatMoney(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function formatMinutes(mins: number): string {
  const m = Math.round(mins);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseNumber(s: string, fallback = 0): number {
  const n = Number(String(s).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

/** Start (Monday) of the week containing date. */
export function startOfWeek(date: LocalDate): LocalDate {
  const wd = weekday(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export function startOfMonth(date: LocalDate): LocalDate {
  return `${date.slice(0, 8)}01`;
}

export function endOfMonth(date: LocalDate): LocalDate {
  const d = parseLocal(startOfMonth(date));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return toLocalDate(d);
}

export function inRange(date: LocalDate, start: LocalDate, end: LocalDate): boolean {
  return date >= start && date <= end;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function splitList(s: string): string[] {
  return s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}
