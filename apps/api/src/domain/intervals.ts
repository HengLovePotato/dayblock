/** Half-open minute intervals [start, end) on one day. */
export interface Interval {
  start: number;
  end: number;
}

export function length(i: Interval): number {
  return i.end - i.start;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Sorts and merges overlapping or touching intervals. */
export function merge(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/**
 * Free time inside `window` once `busy` is taken out, keeping `buffer` minutes clear on either side
 * of every busy interval (but not at the window's own edges). Gaps shorter than `minLength` are
 * dropped.
 */
export function freeGaps(
  window: Interval,
  busy: readonly Interval[],
  buffer = 0,
  minLength = 1,
): Interval[] {
  const padded = merge(
    busy
      .map((b) => ({ start: b.start - buffer, end: b.end + buffer }))
      .filter((b) => overlaps(b, window)),
  );
  const gaps: Interval[] = [];
  let cursor = window.start;
  for (const b of padded) {
    if (b.start > cursor) gaps.push({ start: cursor, end: Math.min(b.start, window.end) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= window.end) break;
  }
  if (cursor < window.end) gaps.push({ start: cursor, end: window.end });
  return gaps.filter((g) => length(g) >= minLength);
}

/** Total minutes covered by the intervals (overlaps counted once). */
export function totalMinutes(intervals: readonly Interval[]): number {
  return merge(intervals).reduce((sum, i) => sum + length(i), 0);
}
