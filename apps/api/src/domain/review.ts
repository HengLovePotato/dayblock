/**
 * End-of-day review: what was planned, what happened, and how good the estimates were.
 */
import type { BlockKind, DisplayStatus } from './block-status.js';
import { ratioOf } from './calibration.js';

export interface ReviewBlock {
  kind: BlockKind;
  status: DisplayStatus;
  start: number;
  end: number;
  actualMinutes: number | null;
  areaId: string | null;
}

export interface ClosedTask {
  taskId: string;
  title: string;
  areaId: string | null;
  estimateMinutes: number;
  actualMinutes: number;
}

export interface DayReview {
  plannedFocusMinutes: number;
  doneFocusMinutes: number;
  /** Task blocks by outcome. */
  blocks: { total: number; done: number; skipped: number; missed: number; open: number };
  /** Done task blocks as a share of all task blocks (0–100), or null with no task blocks. */
  followThroughPercent: number | null;
  /** Logged minutes per area (null = no area), largest first. */
  byArea: Array<{ areaId: string | null; minutes: number }>;
  /** Tasks finished that day with logged time, and how far off the estimate was. */
  estimates: Array<ClosedTask & { ratio: number; verdict: 'UNDER' | 'ON' | 'OVER' }>;
}

/** Within ±15 % counts as on target. */
export const ON_TARGET_TOLERANCE = 0.15;

export function verdictFor(ratio: number): 'UNDER' | 'ON' | 'OVER' {
  if (ratio > 1 + ON_TARGET_TOLERANCE) return 'OVER';
  if (ratio < 1 - ON_TARGET_TOLERANCE) return 'UNDER';
  return 'ON';
}

export function reviewDay(
  blocks: readonly ReviewBlock[],
  closed: readonly ClosedTask[],
): DayReview {
  const taskBlocks = blocks.filter((b) => b.kind === 'TASK');
  const count = (status: DisplayStatus) => taskBlocks.filter((b) => b.status === status).length;
  const done = count('DONE');
  const byArea = new Map<string | null, number>();
  for (const b of taskBlocks) {
    if (b.status === 'DONE' && b.actualMinutes) {
      byArea.set(b.areaId, (byArea.get(b.areaId) ?? 0) + b.actualMinutes);
    }
  }
  return {
    plannedFocusMinutes: taskBlocks
      .filter((b) => b.status !== 'SKIPPED')
      .reduce((sum, b) => sum + (b.end - b.start), 0),
    doneFocusMinutes: taskBlocks.reduce((sum, b) => sum + (b.actualMinutes ?? 0), 0),
    blocks: {
      total: taskBlocks.length,
      done,
      skipped: count('SKIPPED'),
      missed: count('MISSED'),
      open: count('PLANNED') + count('ACTIVE'),
    },
    followThroughPercent:
      taskBlocks.length === 0 ? null : Math.round((done / taskBlocks.length) * 100),
    byArea: [...byArea.entries()]
      .map(([areaId, minutes]) => ({ areaId, minutes }))
      .sort((a, b) => b.minutes - a.minutes),
    estimates: closed
      .filter((t) => t.actualMinutes > 0)
      .map((t) => {
        const ratio = Math.round(ratioOf(t) * 100) / 100;
        return { ...t, ratio, verdict: verdictFor(ratio) };
      }),
  };
}
