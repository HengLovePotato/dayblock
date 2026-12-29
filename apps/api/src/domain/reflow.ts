/**
 * "I'm running late": pushes the rest of the day forward from a point in time.
 *
 * Anchors never move: events, pinned blocks, the running block (stretched to "now" if it is
 * overrunning) and blocks already done. Movable blocks are planned, unpinned task and break blocks.
 * Taken in their original order, a movable block stays where it is when it starts at or after the
 * cursor and clashes with nothing; otherwise it moves to the earliest time after the cursor that
 * keeps `buffer` minutes clear of every anchor. A block that would end after the working day (or
 * after its own original end, if that was later) is bumped off the day instead, so the user can
 * re-plan it rather than find it at midnight.
 */
import { type Interval, overlaps } from './intervals.js';
import { MINUTES_PER_DAY } from './time.js';

export interface ReflowBlock extends Interval {
  id: string;
  movable: boolean;
}

export interface ReflowInput {
  blocks: readonly ReflowBlock[];
  /** Nothing movable may start before this minute (usually "now" rounded up to 5 minutes). */
  from: number;
  /** End of the working window. */
  dayEnd: number;
  bufferMinutes: number;
}

export interface Move {
  id: string;
  from: Interval;
  to: Interval;
}

export interface ReflowResult {
  moves: Move[];
  bumped: Array<{ id: string } & Interval>;
  unchanged: number;
}

export function reflow({ blocks, from, dayEnd, bufferMinutes: buffer }: ReflowInput): ReflowResult {
  const anchors: Interval[] = blocks
    .filter((b) => !b.movable)
    .map(({ start, end }) => ({ start, end }));
  const padded = anchors.map((a) => ({ start: a.start - buffer, end: a.end + buffer }));
  const movable = blocks
    .filter((b) => b.movable)
    .sort((a, b) => a.start - b.start || a.end - b.end || (a.id < b.id ? -1 : 1));

  const result: ReflowResult = { moves: [], bumped: [], unchanged: 0 };
  let cursor = from;

  for (const block of movable) {
    const clashes = anchors.some((a) => overlaps(a, block));
    if (block.start >= cursor && !clashes) {
      result.unchanged += 1;
      cursor = block.end;
      continue;
    }
    const duration = block.end - block.start;
    const limit = Math.min(MINUTES_PER_DAY, Math.max(dayEnd, block.end));
    let start = Math.max(cursor, block.start);
    // Step past every padded anchor the candidate slot runs into.
    for (;;) {
      const slot = { start, end: start + duration };
      const hit = padded
        .filter((a) => overlaps(a, slot))
        .reduce<number | null>((max, a) => (max === null || a.end > max ? a.end : max), null);
      if (hit === null) break;
      start = hit;
    }
    if (start + duration > limit) {
      result.bumped.push({ id: block.id, start: block.start, end: block.end });
      continue;
    }
    result.moves.push({
      id: block.id,
      from: { start: block.start, end: block.end },
      to: { start, end: start + duration },
    });
    cursor = start + duration + buffer;
  }
  return result;
}
