import type { Priority, Task, TaskInput } from '../api/types';

export interface TaskDraft {
  title: string;
  notes: string;
  estimateMinutes: string;
  priority: Priority;
  dueDate: string;
  areaId: string;
}

export const ESTIMATE_PRESETS = [15, 30, 45, 60, 90, 120];

export function draftFromTask(task?: Task): TaskDraft {
  return {
    title: task?.title ?? '',
    notes: task?.notes ?? '',
    estimateMinutes: String(task?.estimateMinutes ?? 30),
    priority: task?.priority ?? 'NORMAL',
    dueDate: task?.dueDate ?? '',
    areaId: task?.area?.id ?? '',
  };
}

export function validateTask(draft: TaskDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!draft.title.trim()) errors.title = 'Give the task a title.';
  const minutes = Number(draft.estimateMinutes);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 600) {
    errors.estimateMinutes = 'Estimate 5–600 whole minutes.';
  }
  return errors;
}

export function toTaskInput(draft: TaskDraft): TaskInput {
  return {
    title: draft.title.trim(),
    notes: draft.notes,
    estimateMinutes: Number(draft.estimateMinutes),
    priority: draft.priority,
    dueDate: draft.dueDate || null,
    areaId: draft.areaId || null,
  };
}
