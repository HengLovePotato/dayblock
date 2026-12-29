import { describe, expect, it } from 'vitest';
import {
  chunkFor,
  compareCandidates,
  type PlanCandidate,
  type PlanOptions,
  planDay,
} from './planner.js';

const DATE = '2026-12-30';

function task(
  id: string,
  neededMinutes: number,
  extra: Partial<PlanCandidate> = {},
): PlanCandidate {
  return {
    taskId: id,
    title: `Task ${id}`,
    areaId: null,
    neededMinutes,
    priority: 'NORMAL',
    dueDate: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...extra,
  };
}

const options = (extra: Partial<PlanOptions> = {}): PlanOptions => ({
  date: DATE,
  window: { start: 540, end: 1020 }, // 09:00–17:00
  busy: [],
  bufferMinutes: 0,
  minChunkMinutes: 25,
  maxBlockMinutes: 90,
  allowSplit: true,
  ...extra,
});

describe('compareCandidates', () => {
  it('puts tasks due soon first, then priority, due date and age', () => {
    const list = [
      task('low-old', 30, { priority: 'LOW', createdAt: '2026-11-01T00:00:00Z' }),
      task('high', 30, { priority: 'HIGH' }),
      task('due-later', 30, { dueDate: '2027-01-20' }),
      task('due-soon-low', 30, { priority: 'LOW', dueDate: '2027-01-01' }),
      task('normal-newer', 30, { createdAt: '2026-12-20T00:00:00Z' }),
      task('overdue', 30, { dueDate: '2026-12-20' }),
    ];
    expect(list.sort(compareCandidates(DATE)).map((t) => t.taskId)).toEqual([
      'overdue',
      'due-soon-low',
      'high',
      'due-later',
      'normal-newer',
      'low-old',
    ]);
  });
});

describe('chunkFor', () => {
  it('takes the whole task when it fits', () => {
    expect(chunkFor(60, 120, 25, 90)).toBe(60);
  });

  it('caps pieces at the maximum block length', () => {
    expect(chunkFor(200, 300, 25, 90)).toBe(90);
  });

  it('absorbs a short tail rather than leaving a tiny piece', () => {
    expect(chunkFor(100, 120, 25, 90)).toBe(100);
  });

  it('leaves exactly one minimum chunk when the tail cannot be absorbed', () => {
    expect(chunkFor(100, 80, 25, 90)).toBe(75);
  });

  it('refuses gaps shorter than a minimum chunk', () => {
    expect(chunkFor(60, 20, 25, 90)).toBe(0);
    expect(chunkFor(0, 100, 25, 90)).toBe(0);
  });
});

describe('planDay', () => {
  it('places tasks earliest-first in priority order', () => {
    const result = planDay([task('b', 30), task('a', 60, { priority: 'HIGH' })], options());
    expect(result.proposals.map((p) => [p.taskId, p.start, p.end])).toEqual([
      ['a', 540, 600],
      ['b', 600, 630],
    ]);
    expect(result.unplaced).toEqual([]);
    expect(result.freeMinutesBefore).toBe(480);
    expect(result.freeMinutesAfter).toBe(390);
  });

  it('works around busy blocks with a buffer', () => {
    const result = planDay(
      [task('a', 60), task('b', 30)],
      options({ busy: [{ start: 570, end: 630 }], bufferMinutes: 5 }),
    );
    // 09:00–09:25 is free before the 5-minute buffer, so 'a' starts there and continues later.
    expect(result.proposals.map((p) => [p.taskId, p.start, p.end])).toEqual([
      ['a', 540, 565],
      ['a', 635, 670],
      ['b', 675, 705],
    ]);
  });

  it('fills an early short gap with a task that fits when splitting is allowed', () => {
    const result = planDay(
      [task('a', 50)],
      options({ busy: [{ start: 570, end: 630 }], minChunkMinutes: 25 }),
    );
    expect(result.proposals.map((p) => [p.start, p.end])).toEqual([
      [540, 565],
      [630, 655],
    ]);
  });

  it('splits long work into blocks no longer than the maximum, with buffers between', () => {
    const result = planDay([task('a', 200)], options({ bufferMinutes: 10 }));
    // 90 + 110: the last 20 minutes are absorbed rather than left as a tiny third block.
    expect(result.proposals.map((p) => [p.start, p.end])).toEqual([
      [540, 630],
      [640, 750],
    ]);
  });

  it('keeps a task in one piece when splitting is off', () => {
    const result = planDay(
      [task('a', 120)],
      options({ allowSplit: false, busy: [{ start: 600, end: 660 }] }),
    );
    expect(result.proposals.map((p) => [p.start, p.end])).toEqual([[660, 780]]);
  });

  it('reports work that does not fit', () => {
    const result = planDay(
      [task('a', 300), task('b', 300)],
      options({ window: { start: 540, end: 900 } }),
    );
    expect(result.proposals.filter((p) => p.taskId === 'a')).toHaveLength(4);
    expect(result.unplaced).toEqual([
      {
        taskId: 'b',
        title: 'Task b',
        neededMinutes: 300,
        placedMinutes: 60,
        reason: 'PARTLY_PLACED',
      },
    ]);
  });

  it('reports NO_ROOM when nothing of a task fits', () => {
    const result = planDay([task('a', 60)], options({ window: { start: 1000, end: 1020 } }));
    expect(result.proposals).toEqual([]);
    expect(result.unplaced[0]).toMatchObject({ taskId: 'a', reason: 'NO_ROOM', placedMinutes: 0 });
  });

  it('plans nothing when the window has already closed', () => {
    const result = planDay([task('a', 60)], options({ window: { start: 1030, end: 1020 } }));
    expect(result.freeMinutesBefore).toBe(0);
    expect(result.unplaced).toHaveLength(1);
  });

  it('skips tasks that need nothing', () => {
    expect(planDay([task('a', 0)], options()).proposals).toEqual([]);
  });

  it('is deterministic for the same input', () => {
    const input = [task('x', 45), task('y', 45), task('z', 45)];
    expect(planDay(input, options())).toEqual(planDay([...input].reverse(), options()));
  });
});
