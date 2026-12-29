import { describe, expect, it } from 'vitest';
import { freeGaps, merge, overlaps, totalMinutes } from './intervals.js';

describe('intervals', () => {
  it('treats touching intervals as not overlapping', () => {
    expect(overlaps({ start: 0, end: 10 }, { start: 10, end: 20 })).toBe(false);
    expect(overlaps({ start: 0, end: 11 }, { start: 10, end: 20 })).toBe(true);
  });

  it('merges overlapping and touching intervals', () => {
    expect(
      merge([
        { start: 30, end: 40 },
        { start: 0, end: 10 },
        { start: 10, end: 15 },
        { start: 35, end: 50 },
      ]),
    ).toEqual([
      { start: 0, end: 15 },
      { start: 30, end: 50 },
    ]);
    expect(
      totalMinutes([
        { start: 0, end: 30 },
        { start: 20, end: 40 },
      ]),
    ).toBe(40);
  });

  it('finds free gaps inside a window', () => {
    const gaps = freeGaps({ start: 540, end: 1020 }, [
      { start: 600, end: 660 },
      { start: 720, end: 780 },
    ]);
    expect(gaps).toEqual([
      { start: 540, end: 600 },
      { start: 660, end: 720 },
      { start: 780, end: 1020 },
    ]);
  });

  it('keeps a buffer around busy time but not at the window edges', () => {
    const gaps = freeGaps({ start: 540, end: 720 }, [{ start: 600, end: 660 }], 10);
    expect(gaps).toEqual([
      { start: 540, end: 590 },
      { start: 670, end: 720 },
    ]);
  });

  it('ignores busy time outside the window and drops short gaps', () => {
    const gaps = freeGaps(
      { start: 540, end: 720 },
      [
        { start: 400, end: 500 },
        { start: 540, end: 700 },
        { start: 800, end: 900 },
      ],
      0,
      25,
    );
    expect(gaps).toEqual([]);
  });

  it('returns the whole window when nothing is busy', () => {
    expect(freeGaps({ start: 0, end: 60 }, [])).toEqual([{ start: 0, end: 60 }]);
  });
});
