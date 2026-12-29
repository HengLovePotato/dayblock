/**
 * Calendar dates and wall-clock minutes.
 *
 * A day plan lives on one local calendar date ("2026-12-30") and its blocks are measured in minutes
 * after local midnight (0–1440). That keeps a 09:00 meeting at 09:00 even on a daylight-saving
 * change day; "today" and "now" are worked out in the user's IANA time zone.
 */
import { DateTime, IANAZone } from 'luxon';
import { DomainError } from './errors.js';

export const MINUTES_PER_DAY = 1440;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

export function isValidTimezone(zone: string): boolean {
  return IANAZone.isValidZone(zone);
}

export function isValidDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const dt = DateTime.fromObject(
    { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) },
    { zone: 'UTC' },
  );
  return dt.isValid && dt.toISODate() === value;
}

/** Throws INVALID_DATE unless `value` is a real YYYY-MM-DD date. */
export function assertDate(value: string): string {
  if (!isValidDate(value)) {
    throw new DomainError('INVALID_DATE', `"${value}" is not a date in YYYY-MM-DD form.`);
  }
  return value;
}

/** The calendar date in `zone` at instant `now`. */
export function todayIn(zone: string, now: Date): string {
  return DateTime.fromJSDate(now, { zone }).toISODate()!;
}

/** Minutes after local midnight in `zone` at instant `now` (0–1439). */
export function minuteOfDayIn(zone: string, now: Date): number {
  const dt = DateTime.fromJSDate(now, { zone });
  return dt.hour * 60 + dt.minute;
}

export function addDays(date: string, days: number): string {
  return DateTime.fromISO(date, { zone: 'UTC' }).plus({ days }).toISODate()!;
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return Math.round(
    DateTime.fromISO(b, { zone: 'UTC' }).diff(DateTime.fromISO(a, { zone: 'UTC' }), 'days').days,
  );
}

/** ISO weekday, 1 = Monday … 7 = Sunday. */
export function weekdayOf(date: string): number {
  return DateTime.fromISO(date, { zone: 'UTC' }).weekday;
}

/** The Monday on or before `date`. */
export function mondayOf(date: string): string {
  return addDays(date, 1 - weekdayOf(date));
}

/** A @db.Date column comes back as a Date at UTC midnight. */
export function dateFromDb(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function dateToDb(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

/** "HH:MM" → minutes after midnight. "24:00" is allowed as the end of the day. */
export function parseTime(value: string, field = 'time'): number {
  const m = TIME_RE.exec(value);
  const hours = m ? Number(m[1]) : NaN;
  const minutes = m ? Number(m[2]) : NaN;
  const total = hours * 60 + minutes;
  if (!m || minutes > 59 || total > MINUTES_PER_DAY) {
    throw new DomainError('INVALID_TIME', `${field} must be a time from 00:00 to 24:00 (HH:MM).`, {
      field,
    });
  }
  return total;
}

/** Minutes after midnight → "HH:MM" (1440 → "24:00"). */
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function roundUpTo(value: number, step: number): number {
  return Math.ceil(value / step) * step;
}
