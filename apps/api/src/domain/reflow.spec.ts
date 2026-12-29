import { describe, expect, it } from 'vitest';
import { reflow, type ReflowBlock } from './reflow.js';

const block = (id: string, start: number, end: number, movable = true): ReflowBlock => ({
  id,
  start,
  end,
  movable,
});

const run = (
  blocks: ReflowBlock[],
  from: number,
  extra: { dayEnd?: number; buffer?: number } = {},
) => reflow({ blocks, from, dayEnd: extra.dayEnd ?? 1020, bufferMinutes: extra.buffer ?? 0 });

describe('reflow', () => {
  it('leaves blocks that start after the cursor alone', () => {
    const result = run([block('a', 600, 660), block('b', 700, 760)], 590);
    expect(result).toEqual({ moves: [], bumped: [], unchanged: 2 });
  });

  it('pushes missed and overlapping blocks forward, keeping their order', () => {
    const result = run([block('a', 540, 600), block('b', 600, 630), block('c', 700, 730)], 615);
    expect(result.moves).toEqual([
      { id: 'a', from: { start: 540, end: 600 }, to: { start: 615, end: 675 } },
      { id: 'b', from: { start: 600, end: 630 }, to: { start: 675, end: 705 } },
      { id: 'c', from: { start: 700, end: 730 }, to: { start: 705, end: 735 } },
    ]);
    expect(result.unchanged).toBe(0);
  });

  it('stops cascading once there is slack', () => {
    const result = run([block('a', 540, 600), block('b', 800, 830)], 610);
    expect(result.moves.map((m) => m.id)).toEqual(['a']);
    expect(result.unchanged).toBe(1);
  });

  it('never moves anchors and steps past them with a buffer', () => {
    const result = run([block('meeting', 660, 720, false), block('a', 600, 660)], 630, {
      buffer: 5,
    });
    // 10:30 + 60 minutes would run into the 11:00 meeting, so 'a' goes after it.
    expect(result.moves).toEqual([
      { id: 'a', from: { start: 600, end: 660 }, to: { start: 725, end: 785 } },
    ]);
  });

  it('fits a short block before an anchor when there is room', () => {
    const result = run([block('meeting', 700, 760, false), block('a', 560, 590)], 620, {
      buffer: 5,
    });
    expect(result.moves[0]!.to).toEqual({ start: 620, end: 650 });
  });

  it('bumps blocks that would run past the end of the working day', () => {
    const result = run([block('a', 900, 960), block('b', 960, 1020)], 930);
    expect(result.moves).toEqual([
      { id: 'a', from: { start: 900, end: 960 }, to: { start: 930, end: 990 } },
    ]);
    expect(result.bumped).toEqual([{ id: 'b', start: 960, end: 1020 }]);
  });

  it('lets evening blocks run until their own original end', () => {
    const result = run([block('late', 1080, 1140)], 1100, { dayEnd: 1020 });
    expect(result.bumped).toEqual([{ id: 'late', start: 1080, end: 1140 }]);
    const ok = run([block('late', 1080, 1110)], 1085, { dayEnd: 1020 });
    expect(ok.bumped).toEqual([{ id: 'late', start: 1080, end: 1110 }]);
    const roomy = run([block('late', 1080, 1110)], 1060, { dayEnd: 1020 });
    expect(roomy.unchanged).toBe(1);
  });

  it('moves a block that clashes with an anchor even if it starts after the cursor', () => {
    const result = run([block('meeting', 600, 660, false), block('a', 630, 690)], 540);
    expect(result.moves[0]!.to).toEqual({ start: 660, end: 720 });
  });

  it('keeps moved blocks clear of each other with the buffer', () => {
    const result = run([block('a', 540, 570), block('b', 570, 600)], 600, { buffer: 10 });
    expect(result.moves.map((m) => m.to)).toEqual([
      { start: 600, end: 630 },
      { start: 640, end: 670 },
    ]);
  });
});
