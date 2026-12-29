import { describe, expect, it } from 'vitest';
import { block, day } from '../test/fixtures';
import { blockClasses, timelineRange } from './timeline';

describe('timelineRange', () => {
  it('covers the working window in whole hours', () => {
    expect(timelineRange(day({ window: { start: '09:15', end: '17:30', minutes: 495 } }))).toEqual({
      start: 540,
      end: 1080,
    });
  });

  it('widens to blocks outside the window but ignores skipped ones', () => {
    const d = day({
      blocks: [
        block({ start: '07:30', end: '08:00' }),
        block({
          id: 'late',
          start: '19:00',
          end: '20:15',
          status: 'SKIPPED',
          displayStatus: 'SKIPPED',
        }),
      ],
    });
    expect(timelineRange(d)).toEqual({ start: 420, end: 1020 });
  });
});

describe('blockClasses', () => {
  it('colours task blocks by area and events with a hatch', () => {
    expect(blockClasses(block())).toContain('violet');
    expect(blockClasses(block({ area: null }))).toContain('indigo');
    expect(blockClasses(block({ kind: 'EVENT' }))).toContain('hatch');
    expect(blockClasses(block({ kind: 'BREAK' }))).toContain('italic');
  });
});
