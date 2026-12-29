import { describe, expect, it } from 'vitest';
import {
  addDays,
  dueLabel,
  formatDuration,
  minutesSince,
  relativeDay,
  toHhmm,
  toMinutes,
  todayInZone,
} from './time';
import { describeFactor } from './text';

describe('time helpers', () => {
  it('converts between HH:MM and minutes', () => {
    expect(toMinutes('09:30')).toBe(570);
    expect(toMinutes('24:00')).toBe(1440);
    expect(toHhmm(570)).toBe('09:30');
    expect(toHhmm(2000)).toBe('24:00');
  });

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(25)).toBe('25m');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(95)).toBe('1h 35m');
    expect(formatDuration(-30)).toBe('-30m');
  });

  it('does date arithmetic and relative labels', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(relativeDay('2027-03-10', '2027-03-10')).toBe('Today');
    expect(relativeDay('2027-03-11', '2027-03-10')).toBe('Tomorrow');
    expect(relativeDay('2027-03-09', '2027-03-10')).toBe('Yesterday');
    expect(relativeDay('2027-03-15', '2027-03-10')).toBe('Monday 15 March');
  });

  it('describes due dates', () => {
    expect(dueLabel('2027-03-08', '2027-03-10')).toEqual({ text: '2 days overdue', tone: 'late' });
    expect(dueLabel('2027-03-09', '2027-03-10').text).toBe('1 day overdue');
    expect(dueLabel('2027-03-10', '2027-03-10')).toEqual({ text: 'due today', tone: 'soon' });
    expect(dueLabel('2027-03-11', '2027-03-10').text).toBe('due tomorrow');
    expect(dueLabel('2027-03-20', '2027-03-10')).toEqual({ text: 'due in 10 days', tone: 'later' });
  });

  it('measures running timers', () => {
    const now = Date.parse('2027-03-10T10:30:00Z');
    expect(minutesSince('2027-03-10T10:00:30Z', now)).toBe(29);
    expect(minutesSince('2027-03-10T11:00:00Z', now)).toBe(0);
  });

  it('works out today in a time zone', () => {
    const instant = new Date('2026-12-29T20:46:00Z');
    expect(todayInZone('Asia/Kuala_Lumpur', instant)).toBe('2026-12-30');
    expect(todayInZone('America/New_York', instant)).toBe('2026-12-29');
  });

  it('describes calibration factors in words', () => {
    expect(describeFactor(1.39)).toBe('takes 1.39× your estimate');
    expect(describeFactor(1.05)).toBe('takes about as long as you think');
    expect(describeFactor(0.7)).toMatch(/quicker than you think/);
  });
});
