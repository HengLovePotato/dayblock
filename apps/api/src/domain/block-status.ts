/**
 * Block lifecycle.
 *
 *   TASK:   PLANNED ─start→ ACTIVE ─finish→ DONE
 *           PLANNED ─finish→ DONE            (logged afterwards, defaults to the planned length)
 *           ACTIVE  ─stop→   PLANNED         (timer cancelled, nothing logged)
 *           DONE    ─reopen→ PLANNED         (undo a finish; the logged time is removed)
 *           PLANNED ─skip→   SKIPPED ─restore→ PLANNED
 *   EVENT, BREAK: PLANNED ─skip→ SKIPPED ─restore→ PLANNED
 *
 * "Missed" is not stored: it is a PLANNED block whose time has passed (see displayStatus).
 */
import { DomainError } from './errors.js';

export type BlockKind = 'TASK' | 'EVENT' | 'BREAK';
export type BlockStatus = 'PLANNED' | 'ACTIVE' | 'DONE' | 'SKIPPED';
export type BlockAction = 'start' | 'finish' | 'stop' | 'reopen' | 'skip' | 'restore';
export type DisplayStatus = BlockStatus | 'MISSED';

const TASK_TRANSITIONS: Record<BlockAction, Partial<Record<BlockStatus, BlockStatus>>> = {
  start: { PLANNED: 'ACTIVE' },
  finish: { PLANNED: 'DONE', ACTIVE: 'DONE' },
  stop: { ACTIVE: 'PLANNED' },
  reopen: { DONE: 'PLANNED' },
  skip: { PLANNED: 'SKIPPED' },
  restore: { SKIPPED: 'PLANNED' },
};

const OTHER_TRANSITIONS: Record<BlockAction, Partial<Record<BlockStatus, BlockStatus>>> = {
  start: {},
  finish: {},
  stop: {},
  reopen: {},
  skip: { PLANNED: 'SKIPPED' },
  restore: { SKIPPED: 'PLANNED' },
};

export function allowedActions(kind: BlockKind, status: BlockStatus): BlockAction[] {
  const table = kind === 'TASK' ? TASK_TRANSITIONS : OTHER_TRANSITIONS;
  return (Object.keys(table) as BlockAction[]).filter((action) => table[action][status]);
}

/** The status after `action`, or INVALID_TRANSITION when the action is not allowed. */
export function nextStatus(kind: BlockKind, status: BlockStatus, action: BlockAction): BlockStatus {
  const table = kind === 'TASK' ? TASK_TRANSITIONS : OTHER_TRANSITIONS;
  const next = table[action][status];
  if (!next) {
    const what = kind === 'TASK' ? 'task block' : kind.toLowerCase();
    throw new DomainError(
      'INVALID_TRANSITION',
      `Cannot ${action} a ${status.toLowerCase()} ${what}.`,
      { status, action, allowed: allowedActions(kind, status) },
    );
  }
  return next;
}

/** Whole minutes between two instants, at least 1 and at most a day. */
export function elapsedMinutes(startedAt: Date, now: Date): number {
  const minutes = Math.round((now.getTime() - startedAt.getTime()) / 60_000);
  return Math.min(1440, Math.max(1, minutes));
}

/**
 * PLANNED task blocks whose time has passed are shown as MISSED. Events and breaks simply happen
 * (or not); they are never "missed".
 */
export function displayStatus(
  block: { kind: BlockKind; status: BlockStatus; day: string; end: number },
  today: string,
  nowMinute: number,
): DisplayStatus {
  if (block.kind !== 'TASK' || block.status !== 'PLANNED') return block.status;
  if (block.day < today || (block.day === today && block.end <= nowMinute)) return 'MISSED';
  return 'PLANNED';
}
