import { toAreaRef } from '../areas/areas.service.js';
import { allowedActions, displayStatus } from '../domain/block-status.js';
import { dateFromDb, formatTime } from '../domain/time.js';
import type { Area, Block, Task } from '../generated/prisma/client.js';
import type { BlockDto, BlockKindDto } from './blocks.dto.js';

export type BlockWithTask = Block & { task: (Task & { area: Area | null }) | null };

export const BLOCK_INCLUDE = { task: { include: { area: true } } } as const;

export function toBlockDto(block: BlockWithTask, today: string, nowMinute: number): BlockDto {
  const date = dateFromDb(block.day);
  const actions = allowedActions(block.kind, block.status).filter((action) => {
    if (action === 'start') return date === today && block.task?.status === 'OPEN';
    if (action === 'finish') return date <= today;
    if (action === 'reopen') return block.task?.status === 'OPEN';
    return true;
  });
  return {
    id: block.id,
    date,
    start: formatTime(block.startMinute),
    end: formatTime(block.endMinute),
    durationMinutes: block.endMinute - block.startMinute,
    kind: block.kind as BlockKindDto,
    title: block.title ?? block.task?.title ?? '',
    task: block.task
      ? {
          id: block.task.id,
          title: block.task.title,
          status: block.task.status,
          estimateMinutes: block.task.estimateMinutes,
        }
      : null,
    area: block.task?.area ? toAreaRef(block.task.area) : null,
    pinned: block.pinned || block.kind === 'EVENT',
    status: block.status,
    displayStatus: displayStatus(
      { kind: block.kind, status: block.status, day: date, end: block.endMinute },
      today,
      nowMinute,
    ),
    source: block.source,
    startedAt: block.startedAt?.toISOString() ?? null,
    finishedAt: block.finishedAt?.toISOString() ?? null,
    actualMinutes: block.actualMinutes,
    actions,
  };
}
