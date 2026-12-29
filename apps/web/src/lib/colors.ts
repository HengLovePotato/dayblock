import type { AreaColor } from '../api/types';

/** Tailwind classes per area colour. Literal strings so Tailwind keeps them in the build. */
export const AREA_STYLES: Record<
  AreaColor,
  { block: string; dot: string; chip: string; bar: string; label: string }
> = {
  slate: {
    block: 'bg-slate-100 border-slate-500 text-slate-900',
    dot: 'bg-slate-500',
    chip: 'bg-slate-100 text-slate-700',
    bar: 'bg-slate-500',
    label: 'Slate',
  },
  blue: {
    block: 'bg-blue-50 border-blue-500 text-blue-950',
    dot: 'bg-blue-500',
    chip: 'bg-blue-50 text-blue-800',
    bar: 'bg-blue-500',
    label: 'Blue',
  },
  teal: {
    block: 'bg-teal-50 border-teal-600 text-teal-950',
    dot: 'bg-teal-600',
    chip: 'bg-teal-50 text-teal-800',
    bar: 'bg-teal-600',
    label: 'Teal',
  },
  green: {
    block: 'bg-green-50 border-green-600 text-green-950',
    dot: 'bg-green-600',
    chip: 'bg-green-50 text-green-800',
    bar: 'bg-green-600',
    label: 'Green',
  },
  amber: {
    block: 'bg-amber-50 border-amber-500 text-amber-950',
    dot: 'bg-amber-500',
    chip: 'bg-amber-50 text-amber-800',
    bar: 'bg-amber-500',
    label: 'Amber',
  },
  orange: {
    block: 'bg-orange-50 border-orange-500 text-orange-950',
    dot: 'bg-orange-500',
    chip: 'bg-orange-50 text-orange-800',
    bar: 'bg-orange-500',
    label: 'Orange',
  },
  rose: {
    block: 'bg-rose-50 border-rose-500 text-rose-950',
    dot: 'bg-rose-500',
    chip: 'bg-rose-50 text-rose-800',
    bar: 'bg-rose-500',
    label: 'Rose',
  },
  violet: {
    block: 'bg-violet-50 border-violet-500 text-violet-950',
    dot: 'bg-violet-500',
    chip: 'bg-violet-50 text-violet-800',
    bar: 'bg-violet-500',
    label: 'Violet',
  },
};

export const AREA_COLORS = Object.keys(AREA_STYLES) as AreaColor[];

/** Blocks without an area (tasks with no area) use the brand colour. */
export const NO_AREA = {
  block: 'bg-indigo-50 border-indigo-500 text-indigo-950',
  dot: 'bg-indigo-400',
  chip: 'bg-indigo-50 text-indigo-800',
  bar: 'bg-indigo-400',
};
