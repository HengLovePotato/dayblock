import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { useBlockMutations } from '../api/hooks';
import type { Block } from '../api/types';
import { formatDuration, minutesSince, toMinutes } from '../lib/time';
import { AreaChip, ConfirmButton, ErrorNotice } from './ui';

const STATUS_TEXT: Record<Block['displayStatus'], { label: string; className: string }> = {
  PLANNED: { label: 'Planned', className: 'bg-slate-100 text-slate-700' },
  ACTIVE: { label: 'In progress', className: 'bg-brand-100 text-brand-800' },
  DONE: { label: 'Done', className: 'bg-emerald-100 text-emerald-800' },
  SKIPPED: { label: 'Skipped', className: 'bg-slate-200 text-slate-700' },
  MISSED: { label: 'Missed', className: 'bg-red-100 text-red-700' },
};

const KIND_TEXT = { TASK: 'Task block', EVENT: 'Event', BREAK: 'Break' } as const;

function FinishForm({
  block,
  pending,
  onFinish,
  onCancel,
}: {
  block: Block;
  pending: boolean;
  onFinish: (body: { actualMinutes: number; taskDone: boolean }) => void;
  onCancel: () => void;
}) {
  const suggested =
    block.status === 'ACTIVE' && block.startedAt
      ? Math.max(1, minutesSince(block.startedAt))
      : block.durationMinutes;
  const [minutes, setMinutes] = useState(String(suggested));
  const [taskDone, setTaskDone] = useState(false);
  const value = Number(minutes);
  const valid = Number.isInteger(value) && value >= 1 && value <= 1440;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid) onFinish({ actualMinutes: value, taskDone });
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
      <label className="block text-sm font-medium text-slate-700" htmlFor="actual-minutes">
        Minutes worked
      </label>
      <input
        id="actual-minutes"
        type="number"
        min={1}
        max={1440}
        inputMode="numeric"
        className="input"
        value={minutes}
        onChange={(e) => setMinutes(e.target.value)}
        aria-invalid={!valid}
      />
      {!valid && <p className="text-xs text-red-700">Enter 1–1440 minutes.</p>}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="size-4 rounded border-slate-300"
          checked={taskDone}
          onChange={(e) => setTaskDone(e.target.checked)}
        />
        The task is finished
      </label>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={!valid || pending}>
          Log {valid ? formatDuration(value) : 'time'}
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function EditTimes({ block, onDone }: { block: Block; onDone: () => void }) {
  const { update } = useBlockMutations();
  const [start, setStart] = useState(block.start);
  const [end, setEnd] = useState(block.end);
  const running = block.status === 'ACTIVE';
  const tooShort = toMinutes(end) - toMinutes(start) < 5;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (tooShort) return;
    update.mutate(running ? { id: block.id, end } : { id: block.id, start, end }, {
      onSuccess: onDone,
    });
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm text-slate-700">
          Start
          <input
            type="time"
            step={300}
            className="input mt-1"
            value={start}
            disabled={running}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label className="text-sm text-slate-700">
          End
          <input
            type="time"
            step={300}
            className="input mt-1"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      {tooShort && <p className="text-xs text-red-700">End at least 5 minutes after the start.</p>}
      <ErrorNotice error={update.error} />
      <div className="flex gap-2">
        <button
          type="submit"
          className="btn-primary flex-1"
          disabled={tooShort || update.isPending}
        >
          Save times
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function BlockPanel({ block, onClose }: { block: Block; onClose: () => void }) {
  const { act, remove, update } = useBlockMutations();
  const [mode, setMode] = useState<'view' | 'finish' | 'edit'>('view');
  const status = STATUS_TEXT[block.displayStatus];
  const can = (action: Block['actions'][number]) => block.actions.includes(action);
  const pending = act.isPending || remove.isPending || update.isPending;
  const run = (action: Block['actions'][number]) => act.mutate({ id: block.id, action });
  const editable =
    block.status === 'PLANNED' || block.status === 'SKIPPED' || block.status === 'ACTIVE';

  return (
    <section className="card p-4" aria-label="Selected block">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            {KIND_TEXT[block.kind]}
            {block.source === 'AUTO' && ' · planned by Dayblock'}
          </p>
          <h2 className="mt-0.5 text-lg leading-snug font-semibold text-slate-900">
            {block.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {block.start}–{block.end} · {formatDuration(block.durationMinutes)}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}
        >
          {status.label}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {block.kind === 'TASK' && <AreaChip area={block.area} />}
        {block.pinned && block.kind !== 'EVENT' && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
            Pinned
          </span>
        )}
        {block.actualMinutes !== null && (
          <span className="text-xs text-slate-600">
            Logged {formatDuration(block.actualMinutes)}
          </span>
        )}
      </div>

      {block.task && (
        <p className="mt-2 text-sm">
          <Link
            to={`/tasks/${block.task.id}`}
            className="font-medium text-brand-700 hover:underline"
          >
            Open task
          </Link>
          <span className="text-slate-500">
            {' '}
            · estimate {formatDuration(block.task.estimateMinutes)}
          </span>
        </p>
      )}

      {mode === 'finish' ? (
        <FinishForm
          block={block}
          pending={act.isPending}
          onCancel={() => setMode('view')}
          onFinish={(body) =>
            act.mutate(
              { id: block.id, action: 'finish', body },
              { onSuccess: () => setMode('view') },
            )
          }
        />
      ) : mode === 'edit' ? (
        <EditTimes block={block} onDone={() => setMode('view')} />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {can('start') && (
            <button
              type="button"
              className="btn-primary"
              disabled={pending}
              onClick={() => run('start')}
            >
              Start
            </button>
          )}
          {can('finish') && (
            <button
              type="button"
              className={can('start') ? 'btn-secondary' : 'btn-primary'}
              disabled={pending}
              onClick={() => setMode('finish')}
            >
              {block.status === 'ACTIVE' ? 'Finish' : 'Log as done'}
            </button>
          )}
          {can('stop') && (
            <button
              type="button"
              className="btn-secondary"
              disabled={pending}
              onClick={() => run('stop')}
            >
              Stop timer
            </button>
          )}
          {can('reopen') && (
            <button
              type="button"
              className="btn-secondary"
              disabled={pending}
              onClick={() => run('reopen')}
            >
              Reopen
            </button>
          )}
          {can('skip') && (
            <button
              type="button"
              className="btn-ghost"
              disabled={pending}
              onClick={() => run('skip')}
            >
              Skip
            </button>
          )}
          {can('restore') && (
            <button
              type="button"
              className="btn-secondary"
              disabled={pending}
              onClick={() => run('restore')}
            >
              Restore
            </button>
          )}
          {editable && (
            <button type="button" className="btn-ghost" onClick={() => setMode('edit')}>
              Edit times
            </button>
          )}
          {block.kind !== 'EVENT' && block.status === 'PLANNED' && (
            <button
              type="button"
              className="btn-ghost"
              disabled={pending}
              onClick={() => update.mutate({ id: block.id, pinned: !block.pinned })}
            >
              {block.pinned ? 'Unpin' : 'Pin'}
            </button>
          )}
          {(block.status === 'PLANNED' || block.status === 'SKIPPED') && (
            <ConfirmButton
              label="Delete"
              prompt="Delete this block?"
              confirmLabel="Delete"
              pending={remove.isPending}
              onConfirm={() => remove.mutate(block.id, { onSuccess: onClose })}
            />
          )}
        </div>
      )}
      <ErrorNotice error={act.error ?? remove.error ?? update.error} className="mt-3" />
    </section>
  );
}
