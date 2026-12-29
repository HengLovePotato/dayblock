import type { Block, Day, Span } from '../api/types';
import { formatDuration, toHhmm, toMinutes } from '../lib/time';
import {
  blockClasses,
  MIN_BLOCK_PX,
  PX_PER_MINUTE,
  type TimelineRange,
  timelineRange,
} from '../lib/timeline';
import { CheckIcon, PinIcon, PlusIcon } from './icons';

const STATUS_LABEL: Partial<Record<Block['displayStatus'], string>> = {
  ACTIVE: 'In progress',
  DONE: 'Done',
  MISSED: 'Missed',
};

function BlockCard({
  block,
  range,
  selected,
  onSelect,
}: {
  block: Block;
  range: TimelineRange;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const top = (toMinutes(block.start) - range.start) * PX_PER_MINUTE;
  const height = Math.max(MIN_BLOCK_PX, block.durationMinutes * PX_PER_MINUTE - 2);
  const compact = height < 46;
  const status = block.displayStatus;
  return (
    <button
      type="button"
      data-testid="timeline-block"
      data-status={status}
      onClick={() => onSelect(block.id)}
      aria-pressed={selected}
      aria-label={`${block.title}, ${block.start} to ${block.end}${STATUS_LABEL[status] ? `, ${STATUS_LABEL[status]}` : ''}`}
      style={{ top, height }}
      className={[
        'absolute right-1 left-1 overflow-hidden rounded-lg border-l-4 px-2.5 text-left text-sm shadow-xs transition',
        compact ? 'flex items-center gap-2 py-0.5' : 'py-1.5',
        blockClasses(block),
        status === 'DONE' ? 'opacity-70' : '',
        status === 'MISSED' ? 'border-dashed !border-red-400 ring-1 ring-red-200' : '',
        status === 'ACTIVE' ? 'ring-2 ring-brand-500' : '',
        selected ? 'z-10 ring-2 ring-brand-700' : 'hover:brightness-[0.98]',
      ].join(' ')}
    >
      <span className="flex min-w-0 items-center gap-1.5 font-semibold">
        {status === 'ACTIVE' && (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 animate-pulse rounded-full bg-brand-600"
          />
        )}
        {status === 'DONE' && <CheckIcon size={14} className="shrink-0" />}
        {block.pinned && block.kind !== 'TASK' && (
          <PinIcon size={12} className="shrink-0 opacity-60" />
        )}
        <span className="truncate">{block.title}</span>
      </span>
      <span
        className={`${compact ? 'ml-auto shrink-0' : 'mt-0.5 block'} text-xs opacity-80 tabular-nums`}
      >
        {block.start}–{block.end}
        {!compact && status === 'DONE' && block.actualMinutes !== null && (
          <> · logged {formatDuration(block.actualMinutes)}</>
        )}
        {status === 'MISSED' && <span className="ml-1 font-semibold text-red-700">· missed</span>}
      </span>
    </button>
  );
}

export function Timeline({
  day,
  selectedId,
  onSelect,
  onAddInGap,
}: {
  day: Day;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddInGap?: (gap: Span) => void;
}) {
  const range = timelineRange(day);
  const height = (range.end - range.start) * PX_PER_MINUTE;
  const hours: number[] = [];
  for (let m = range.start; m <= range.end; m += 60) hours.push(m);
  const windowTop = (toMinutes(day.window.start) - range.start) * PX_PER_MINUTE;
  const windowHeight = (toMinutes(day.window.end) - toMinutes(day.window.start)) * PX_PER_MINUTE;
  const nowMinute = day.now ? toMinutes(day.now) : null;
  const blocks = day.blocks.filter((b) => b.status !== 'SKIPPED');

  return (
    <div className="relative flex" aria-label="Day timeline">
      <ol className="relative w-14 shrink-0 text-right text-xs text-slate-400" style={{ height }}>
        {hours.map((m) => (
          <li
            key={m}
            className="absolute right-2 -translate-y-1/2 tabular-nums"
            style={{ top: (m - range.start) * PX_PER_MINUTE }}
          >
            {toHhmm(m)}
          </li>
        ))}
      </ol>
      <div className="relative flex-1 rounded-xl bg-slate-100/70" style={{ height }}>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 rounded-lg bg-white"
          style={{ top: windowTop, height: windowHeight }}
        />
        {hours.map((m) => (
          <div
            key={m}
            aria-hidden="true"
            className="absolute inset-x-0 border-t border-slate-200/80"
            style={{ top: (m - range.start) * PX_PER_MINUTE }}
          />
        ))}
        {onAddInGap &&
          day.freeGaps
            .filter((g) => g.minutes >= 15)
            .map((gap) => (
              <button
                key={gap.start}
                type="button"
                onClick={() => onAddInGap(gap)}
                className="group absolute right-1 left-1 flex items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-400 hover:border-brand-400 hover:bg-brand-50/60 hover:text-brand-700"
                style={{
                  top: (toMinutes(gap.start) - range.start) * PX_PER_MINUTE + 2,
                  height: gap.minutes * PX_PER_MINUTE - 4,
                }}
                aria-label={`Add a block in the free time ${gap.start}–${gap.end}`}
              >
                <span className="inline-flex items-center gap-1">
                  <PlusIcon size={14} /> {formatDuration(gap.minutes)} free
                </span>
              </button>
            ))}
        {blocks.map((block) => (
          <BlockCard
            key={block.id}
            block={block}
            range={range}
            selected={block.id === selectedId}
            onSelect={onSelect}
          />
        ))}
        {nowMinute !== null && nowMinute >= range.start && nowMinute <= range.end && (
          <div
            data-testid="now-line"
            className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-red-500"
            style={{ top: (nowMinute - range.start) * PX_PER_MINUTE }}
          >
            <span className="absolute -top-2.5 -left-1 size-2 translate-y-1/2 rounded-full bg-red-500" />
            <span className="absolute -top-5 right-1 rounded bg-red-500 px-1 text-[10px] font-semibold text-white tabular-nums">
              {day.now}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
