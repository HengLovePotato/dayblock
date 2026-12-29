/**
 * "Plan my day": places open tasks into the free time of one day.
 *
 * 1. Free gaps are the working window minus every live block (padded by the buffer) and, for
 *    today, minus the time that has already gone.
 * 2. Tasks are ordered: due within two days first, then by priority, then by due date, then oldest
 *    first, so the plan is deterministic.
 * 3. Each task's need (calibrated forecast minus what is logged or already scheduled) is placed
 *    earliest-first. Long work is split into blocks of at most `maxBlockMinutes`, never leaving a
 *    piece shorter than `minChunkMinutes`; with splitting off, a task needs one gap that fits all
 *    of it. Whatever does not fit is reported rather than squeezed in.
 */
import { freeGaps, type Interval, length } from './intervals.js';
import { addDays } from './time.js';

export type Priority = 'HIGH' | 'NORMAL' | 'LOW';

const PRIORITY_RANK: Record<Priority, number> = { HIGH: 0, NORMAL: 1, LOW: 2 };
/** Tasks due within this many days of the planned day jump the queue. */
export const DUE_SOON_DAYS = 2;

export interface PlanCandidate {
  taskId: string;
  title: string;
  areaId: string | null;
  neededMinutes: number;
  priority: Priority;
  dueDate: string | null;
  createdAt: string;
}

export interface PlanOptions {
  date: string;
  /** Working window for the day; for today its start is already moved up to "now". */
  window: Interval;
  /** Live blocks already on the day. */
  busy: Interval[];
  bufferMinutes: number;
  minChunkMinutes: number;
  maxBlockMinutes: number;
  allowSplit: boolean;
}

export interface Proposal {
  taskId: string;
  title: string;
  areaId: string | null;
  start: number;
  end: number;
}

export interface Unplaced {
  taskId: string;
  title: string;
  neededMinutes: number;
  placedMinutes: number;
  reason: 'NO_ROOM' | 'PARTLY_PLACED';
}

export interface PlanResult {
  proposals: Proposal[];
  unplaced: Unplaced[];
  freeMinutesBefore: number;
  freeMinutesAfter: number;
}

export function compareCandidates(date: string) {
  const soon = addDays(date, DUE_SOON_DAYS);
  return (a: PlanCandidate, b: PlanCandidate): number => {
    const aSoon = a.dueDate !== null && a.dueDate <= soon ? 0 : 1;
    const bSoon = b.dueDate !== null && b.dueDate <= soon ? 0 : 1;
    if (aSoon !== bSoon) return aSoon - bSoon;
    const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pr !== 0) return pr;
    const ad = a.dueDate ?? '9999-12-31';
    const bd = b.dueDate ?? '9999-12-31';
    if (ad !== bd) return ad < bd ? -1 : 1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0;
  };
}

/**
 * Picks the length of the next piece of a task in a gap, or 0 when the gap cannot be used.
 * Pieces are at least `minChunk` long and never leave a remainder shorter than `minChunk`.
 */
export function chunkFor(
  remaining: number,
  available: number,
  minChunk: number,
  maxBlock: number,
): number {
  if (remaining <= 0 || available < Math.min(minChunk, remaining)) return 0;
  let chunk = Math.min(remaining, maxBlock, available);
  const leftover = remaining - chunk;
  if (leftover > 0 && leftover < minChunk) {
    // Absorb a short tail when it fits; otherwise leave exactly one minimum chunk for later.
    chunk = remaining <= available ? remaining : remaining - minChunk;
  }
  return chunk >= Math.min(minChunk, remaining) ? chunk : 0;
}

export function planDay(candidates: readonly PlanCandidate[], options: PlanOptions): PlanResult {
  const { bufferMinutes: buffer, minChunkMinutes: minChunk, maxBlockMinutes: maxBlock } = options;
  const gaps =
    options.window.end > options.window.start
      ? freeGaps(options.window, options.busy, buffer, Math.min(minChunk, 5))
      : [];
  const freeMinutesBefore = gaps.reduce((sum, g) => sum + length(g), 0);
  const proposals: Proposal[] = [];
  const unplaced: Unplaced[] = [];

  const ordered = candidates
    .filter((c) => c.neededMinutes > 0)
    .sort(compareCandidates(options.date));

  for (const task of ordered) {
    let remaining = task.neededMinutes;
    const pieces: Proposal[] = [];

    if (!options.allowSplit) {
      const gap = gaps.find((g) => length(g) >= remaining);
      if (gap) {
        pieces.push(piece(task, gap.start, remaining));
        gap.start += remaining + buffer;
        remaining = 0;
      }
    } else {
      for (const gap of gaps) {
        let chunk = chunkFor(remaining, length(gap), minChunk, maxBlock);
        while (chunk > 0) {
          pieces.push(piece(task, gap.start, chunk));
          gap.start += chunk + buffer;
          remaining -= chunk;
          chunk = chunkFor(remaining, length(gap), minChunk, maxBlock);
        }
        if (remaining === 0) break;
      }
    }

    proposals.push(...pieces);
    if (remaining > 0) {
      unplaced.push({
        taskId: task.taskId,
        title: task.title,
        neededMinutes: task.neededMinutes,
        placedMinutes: task.neededMinutes - remaining,
        reason: pieces.length > 0 ? 'PARTLY_PLACED' : 'NO_ROOM',
      });
    }
  }

  proposals.sort((a, b) => a.start - b.start);
  const freeMinutesAfter = gaps.reduce((sum, g) => sum + Math.max(0, length(g)), 0);
  return { proposals, unplaced, freeMinutesBefore, freeMinutesAfter };
}

function piece(task: PlanCandidate, start: number, minutes: number): Proposal {
  return {
    taskId: task.taskId,
    title: task.title,
    areaId: task.areaId,
    start,
    end: start + minutes,
  };
}
