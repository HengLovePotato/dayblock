import { describe, expect, it } from 'vitest';
import { reviewDay, type ReviewBlock, verdictFor } from './review.js';

const tb = (
  status: ReviewBlock['status'],
  start: number,
  end: number,
  extra: Partial<ReviewBlock> = {},
): ReviewBlock => ({
  kind: 'TASK',
  status,
  start,
  end,
  actualMinutes: status === 'DONE' ? end - start : null,
  areaId: 'deep',
  ...extra,
});

describe('reviewDay', () => {
  it('summarises planned against done work', () => {
    const review = reviewDay(
      [
        tb('DONE', 540, 630, { actualMinutes: 110 }),
        tb('DONE', 660, 690, { areaId: 'admin' }),
        tb('SKIPPED', 700, 760),
        tb('MISSED', 780, 810),
        tb('PLANNED', 900, 960),
        {
          kind: 'EVENT',
          status: 'PLANNED',
          start: 630,
          end: 660,
          actualMinutes: null,
          areaId: null,
        },
      ],
      [],
    );
    expect(review.plannedFocusMinutes).toBe(90 + 30 + 30 + 60);
    expect(review.doneFocusMinutes).toBe(140);
    expect(review.blocks).toEqual({ total: 5, done: 2, skipped: 1, missed: 1, open: 1 });
    expect(review.followThroughPercent).toBe(40);
    expect(review.byArea).toEqual([
      { areaId: 'deep', minutes: 110 },
      { areaId: 'admin', minutes: 30 },
    ]);
  });

  it('has no follow-through without task blocks', () => {
    expect(reviewDay([], []).followThroughPercent).toBeNull();
  });

  it('grades estimates of tasks closed that day', () => {
    const review = reviewDay(
      [],
      [
        { taskId: 't1', title: 'Draft', areaId: null, estimateMinutes: 60, actualMinutes: 95 },
        { taskId: 't2', title: 'Email', areaId: null, estimateMinutes: 30, actualMinutes: 30 },
        { taskId: 't3', title: 'No time', areaId: null, estimateMinutes: 30, actualMinutes: 0 },
      ],
    );
    expect(review.estimates.map((e) => [e.taskId, e.ratio, e.verdict])).toEqual([
      ['t1', 1.58, 'OVER'],
      ['t2', 1, 'ON'],
    ]);
  });

  it('uses a ±15% band for "on target"', () => {
    expect(verdictFor(1.15)).toBe('ON');
    expect(verdictFor(1.16)).toBe('OVER');
    expect(verdictFor(0.84)).toBe('UNDER');
  });
});
