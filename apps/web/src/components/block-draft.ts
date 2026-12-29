import type { BlockInput, BlockKind } from '../api/types';
import { toMinutes } from '../lib/time';

export interface BlockDraft {
  kind: BlockKind;
  taskId: string;
  title: string;
  start: string;
  end: string;
  pinned: boolean;
}

/** Checks a draft before it is sent; returns an error per field. */
export function validateDraft(draft: BlockDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (draft.kind === 'TASK' && !draft.taskId) errors.taskId = 'Pick a task.';
  if (draft.kind !== 'TASK' && !draft.title.trim()) errors.title = 'Give the block a title.';
  if (!draft.start) errors.start = 'Pick a start time.';
  if (!draft.end) errors.end = 'Pick an end time.';
  if (draft.start && draft.end && toMinutes(draft.end) - toMinutes(draft.start) < 5) {
    errors.end = 'End at least 5 minutes after the start.';
  }
  return errors;
}

export function toBlockInput(date: string, draft: BlockDraft): BlockInput {
  return draft.kind === 'TASK'
    ? {
        date,
        kind: 'TASK',
        taskId: draft.taskId,
        start: draft.start,
        end: draft.end,
        pinned: draft.pinned,
      }
    : {
        date,
        kind: draft.kind,
        title: draft.title.trim(),
        start: draft.start,
        end: draft.end,
        pinned: draft.pinned,
      };
}
