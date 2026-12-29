import type { Block, Day } from '../api/types';
import { AREA_STYLES, NO_AREA } from './colors';
import { toMinutes } from './time';

/** Vertical pixels per minute of the day. */
export const PX_PER_MINUTE = 1.15;
export const MIN_BLOCK_PX = 26;

export interface TimelineRange {
  start: number;
  end: number;
}

/**
 * The visible part of the day: the working window widened to whole hours and to any block
 * outside it.
 */
export function timelineRange(day: Pick<Day, 'window' | 'blocks'>): TimelineRange {
  const live = day.blocks.filter((b) => b.status !== 'SKIPPED');
  const starts = [toMinutes(day.window.start), ...live.map((b) => toMinutes(b.start))];
  const ends = [toMinutes(day.window.end), ...live.map((b) => toMinutes(b.end))];
  return {
    start: Math.max(0, Math.floor(Math.min(...starts) / 60) * 60),
    end: Math.min(1440, Math.ceil(Math.max(...ends) / 60) * 60),
  };
}

export function blockClasses(block: Block): string {
  if (block.kind === 'EVENT') return 'hatch bg-white border-slate-400 text-slate-800';
  if (block.kind === 'BREAK') return 'bg-slate-50 border-slate-300 text-slate-600 italic';
  const style = block.area ? AREA_STYLES[block.area.color] : NO_AREA;
  return style.block;
}
