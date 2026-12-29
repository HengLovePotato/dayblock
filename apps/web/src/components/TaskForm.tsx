import { type FormEvent, useState } from 'react';
import { ApiError } from '../api/client';
import type { Area, Priority, Task, TaskInput } from '../api/types';
import {
  ESTIMATE_PRESETS,
  type TaskDraft,
  draftFromTask,
  toTaskInput,
  validateTask,
} from './task-draft';
import { ErrorNotice, Field } from './ui';

export function TaskForm({
  task,
  areas,
  pending,
  error,
  submitLabel = 'Save task',
  onSubmit,
  onCancel,
}: {
  task?: Task;
  areas: Area[];
  pending?: boolean;
  error?: unknown;
  submitLabel?: string;
  onSubmit: (input: TaskInput) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<TaskDraft>(() => draftFromTask(task));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const server = error instanceof ApiError ? error.fieldErrors : {};
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateTask(draft);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(toTaskInput(draft));
  }

  const usable = areas.filter((a) => !a.archived || a.id === draft.areaId);

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Title" htmlFor="task-title" error={errors.title ?? server.title}>
        <input
          id="task-title"
          className="input"
          maxLength={120}
          value={draft.title}
          placeholder="Draft the quarterly update"
          onChange={(e) => set('title', e.target.value)}
        />
      </Field>
      <Field
        label="Estimate (minutes)"
        htmlFor="task-estimate"
        error={errors.estimateMinutes ?? server.estimateMinutes}
        hint="Your honest guess. Dayblock learns how far off it tends to be."
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            id="task-estimate"
            type="number"
            inputMode="numeric"
            min={5}
            max={600}
            step={5}
            className="input w-28"
            value={draft.estimateMinutes}
            onChange={(e) => set('estimateMinutes', e.target.value)}
          />
          {ESTIMATE_PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              className={`rounded-lg px-2 py-1 text-xs font-medium ${String(m) === draft.estimateMinutes ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              onClick={() => set('estimateMinutes', String(m))}
            >
              {m}m
            </button>
          ))}
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Area" htmlFor="task-area" error={server.areaId}>
          <select
            id="task-area"
            className="input"
            value={draft.areaId}
            onChange={(e) => set('areaId', e.target.value)}
          >
            <option value="">No area</option>
            {usable.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority" htmlFor="task-priority">
          <select
            id="task-priority"
            className="input"
            value={draft.priority}
            onChange={(e) => set('priority', e.target.value as Priority)}
          >
            <option value="HIGH">High</option>
            <option value="NORMAL">Normal</option>
            <option value="LOW">Low</option>
          </select>
        </Field>
        <Field label="Due date" htmlFor="task-due" error={server.dueDate}>
          <input
            id="task-due"
            type="date"
            className="input"
            value={draft.dueDate}
            onChange={(e) => set('dueDate', e.target.value)}
          />
        </Field>
      </div>
      <Field label="Notes" htmlFor="task-notes">
        <textarea
          id="task-notes"
          rows={3}
          maxLength={2000}
          className="input"
          value={draft.notes}
          onChange={(e) => set('notes', e.target.value)}
        />
      </Field>
      {!(error instanceof ApiError && Object.keys(server).length) && <ErrorNotice error={error} />}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
