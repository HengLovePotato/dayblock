import { useEffect, useState } from 'react';
import type { Block } from '../api/types';
import { formatDuration, minutesSince } from '../lib/time';

/** The running block with a live timer. */
export function ActiveBanner({ block, onOpen }: { block: Block; onOpen: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const elapsed = block.startedAt ? minutesSince(block.startedAt, now) : 0;
  const over = elapsed > block.durationMinutes;
  const pct = Math.min(100, Math.round((elapsed / block.durationMinutes) * 100));
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-4 rounded-2xl bg-brand-800 px-4 py-3 text-white shadow-sm"
    >
      <span aria-hidden="true" className="size-2.5 animate-pulse rounded-full bg-amber-300" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">Working on {block.title}</p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20">
          <div
            className={`h-full ${over ? 'bg-amber-300' : 'bg-white'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <p className="text-sm tabular-nums">
        {formatDuration(elapsed)} of {formatDuration(block.durationMinutes)}
        {over && <span className="ml-1 font-semibold text-amber-300">· over</span>}
      </p>
      <button
        type="button"
        className="btn bg-white/15 px-3 py-1.5 text-white hover:bg-white/25"
        onClick={onOpen}
      >
        Open
      </button>
    </div>
  );
}
