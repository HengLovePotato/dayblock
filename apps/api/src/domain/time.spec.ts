import { describe, expect, it } from 'vitest';
import { DomainError } from './errors.js';
import {
  addDays,
  assertDate,
  daysBetween,
  formatTime,
  isValidDate,
  isValidTimezone,
  minuteOfDayIn,
  mondayOf,
  parseTime,
  roundUpTo,
  todayIn,
  weekdayOf,
} from './time.js';

describe('dates', () => {
  it('accepts real dates only', () => {
    expect(isValidDate('2026-12-30')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('30-12-2026')).toBe(false);
    expect(() => assertDate('nope')).toThrow(DomainError);
  });

  it('adds days across months, years and DST changes', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });

  it('knows weekdays and the Monday of a week', () => {
    expect(weekdayOf('2026-12-30')).toBe(3); // Wednesday
    expect(mondayOf('2026-12-30')).toBe('2026-12-28');
    expect(mondayOf('2026-12-28')).toBe('2026-12-28');
    expect(mondayOf('2027-01-03')).toBe('2026-12-28'); // Sunday
  });
});

describe('time zones', () => {
  const instant = new Date('2026-12-29T20:46:00Z');

  it('works out the local date and minute', () => {
    expect(todayIn('Asia/Kuala_Lumpur', instant)).toBe('2026-12-30');
    expect(minuteOfDayIn('Asia/Kuala_Lumpur', instant)).toBe(4 * 60 + 46);
    expect(todayIn('America/New_York', instant)).toBe('2026-12-29');
    expect(minuteOfDayIn('UTC', instant)).toBe(20 * 60 + 46);
  });

  it('validates IANA zone names', () => {
    expect(isValidTimezone('Europe/London')).toBe(true);
    expect(isValidTimezone('Mars/Olympus')).toBe(false);
  });
});

describe('wall-clock times', () => {
  it('parses HH:MM including the end of the day', () => {
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('24:00')).toBe(1440);
  });

  it('rejects malformed or out-of-range times', () => {
    for (const bad of ['9:30', '24:01', '12:60', '25:00', 'noon', '']) {
      expect(() => parseTime(bad, 'start')).toThrow(/start must be a time/);
    }
  });

  it('formats minutes back to HH:MM', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(545)).toBe('09:05');
    expect(formatTime(1440)).toBe('24:00');
  });

  it('rounds up to a step', () => {
    expect(roundUpTo(61, 5)).toBe(65);
    expect(roundUpTo(60, 5)).toBe(60);
  });
});
