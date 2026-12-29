import { type FormEvent, useState } from 'react';
import { ApiError } from '../api/client';
import type { BlockInput, BlockKind, Task } from '../api/types';
import { type BlockDraft, toBlockInput, validateDraft } from './block-draft';
import { formatDuration, toMinutes } from '../lib/time';
import { ErrorNotice, Field } from './ui';

const KINDS: Array<{ value: BlockKind; label: string; hint: string }> = [
  { value: 'TASK', label: 'Task', hint: 'Time to work on one of your tasks.' },
  { value: 'EVENT', label: 'Event', hint: 'A meeting or appointment. Never moved.' },
  { value: 'BREAK', label: 'Break', hint: 'Rest. Moves with the day unless pinned.' },
];

export function BlockForm({
  date,
  initial,
  tasks,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  date: string;
  initial: Partial<BlockDraft>;
  tasks: Task[];
  pending?: boolean;
  error?: unknown;
  onSubmit: (input: BlockInput) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<BlockDraft>({
    kind: 'TASK',
    taskId: '',
    title: '',
    start: '09:00',
    end: '10:00',
    pinned: false,
    ...initial,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const serverFields = error instanceof ApiError ? error.fieldErrors : {};
  const set = <K extends keyof BlockDraft>(key: K, value: BlockDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(toBlockInput(date, draft));
  }

  const minutes = draft.start && draft.end ? toMinutes(draft.end) - toMinutes(draft.start) : 0;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <fieldset>
        <legend className="field-label">Kind</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {KINDS.map((k) => (
            <label
              key={k.value}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-center text-sm font-medium ${draft.kind === k.value ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
              <input
                type="radio"
                name="kind"
                value={k.value}
                className="sr-only"
                checked={draft.kind === k.value}
                onChange={() => set('kind', k.value)}
              />
              {k.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {KINDS.find((k) => k.value === draft.kind)?.hint}
        </p>
      </fieldset>

      {draft.kind === 'TASK' ? (
        <Field label="Task" htmlFor="block-task" error={errors.taskId ?? serverFields.taskId}>
          <select
            id="block-task"
            className="input"
            value={draft.taskId}
            onChange={(e) => set('taskId', e.target.value)}
          >
            <option value="">Choose an open task…</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
                {t.neededMinutes > 0 ? ` (needs ${formatDuration(t.neededMinutes)})` : ''}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="Title" htmlFor="block-title" error={errors.title ?? serverFields.title}>
          <input
            id="block-title"
            className="input"
            maxLength={120}
            value={draft.title}
            placeholder={draft.kind === 'EVENT' ? 'Team stand-up' : 'Walk'}
            onChange={(e) => set('title', e.target.value)}
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Start" htmlFor="block-start" error={errors.start ?? serverFields.start}>
          <input
            id="block-start"
            type="time"
            step={300}
            className="input"
            value={draft.start}
            onChange={(e) => set('start', e.target.value)}
          />
        </Field>
        <Field
          label="End"
          htmlFor="block-end"
          error={errors.end ?? serverFields.end}
          hint={minutes > 0 ? formatDuration(minutes) : undefined}
        >
          <input
            id="block-end"
            type="time"
            step={300}
            className="input"
            value={draft.end}
            onChange={(e) => set('end', e.target.value)}
          />
        </Field>
      </div>

      {draft.kind !== 'EVENT' && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="size-4 rounded border-slate-300"
            checked={draft.pinned}
            onChange={(e) => set('pinned', e.target.checked)}
          />
          Pin it: “Running late” won’t move this block
        </label>
      )}

      {!(error instanceof ApiError && Object.keys(serverFields).length) && (
        <ErrorNotice error={error} />
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : 'Add block'}
        </button>
      </div>
    </form>
  );
}
