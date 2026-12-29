import { Inject, Injectable } from '@nestjs/common';
import { fieldError, notFound } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { lockDay, lockUser } from '../common/locks.js';
import { CLOCK, type Clock } from '../clock/clock.js';
import { type BlockAction, elapsedMinutes, nextStatus } from '../domain/block-status.js';
import { DomainError } from '../domain/errors.js';
import {
  assertDate,
  dateFromDb,
  dateToDb,
  formatTime,
  minuteOfDayIn,
  parseTime,
  todayIn,
} from '../domain/time.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService, type Db } from '../prisma/prisma.service.js';
import { TasksService } from '../tasks/tasks.service.js';
import { BLOCK_INCLUDE, type BlockWithTask, toBlockDto } from './block-mapper.js';
import type { BlockDto, CreateBlockDto, FinishBlockDto, UpdateBlockDto } from './blocks.dto.js';

export interface Span {
  start: number;
  end: number;
}

export function assertSpan(start: number, end: number): void {
  if (end - start < 5) {
    throw new DomainError(
      'INVALID_TIME_RANGE',
      'A block must end at least 5 minutes after it starts.',
      { start: formatTime(start), end: formatTime(end) },
    );
  }
}

/** Throws OVERLAP naming the first live block on `day` that intersects `span`. */
export async function assertFree(
  db: Db,
  userId: string,
  day: string,
  span: Span,
  exceptId?: string,
): Promise<void> {
  const clash = await db.block.findFirst({
    where: {
      userId,
      day: dateToDb(day),
      status: { not: 'SKIPPED' },
      startMinute: { lt: span.end },
      endMinute: { gt: span.start },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    include: BLOCK_INCLUDE,
    orderBy: { startMinute: 'asc' },
  });
  if (clash) {
    const title = clash.title ?? clash.task?.title ?? 'another block';
    throw new DomainError(
      'OVERLAP',
      `That overlaps "${title}" (${formatTime(clash.startMinute)}–${formatTime(clash.endMinute)}).`,
      {
        blockId: clash.id,
        start: formatTime(clash.startMinute),
        end: formatTime(clash.endMinute),
      },
    );
  }
}

@Injectable()
export class BlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: TasksService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private context(user: AuthUser) {
    const now = this.clock.now();
    return {
      now,
      today: todayIn(user.timezone, now),
      nowMinute: minuteOfDayIn(user.timezone, now),
    };
  }

  async dto(user: AuthUser, id: string, db: Db = this.prisma): Promise<BlockDto> {
    const { today, nowMinute } = this.context(user);
    return toBlockDto(await this.find(user.id, id, db), today, nowMinute);
  }

  async create(user: AuthUser, dto: CreateBlockDto): Promise<BlockDto> {
    const day = assertDate(dto.date);
    const span = { start: parseTime(dto.start, 'start'), end: parseTime(dto.end, 'end') };
    assertSpan(span.start, span.end);
    if (dto.kind === 'TASK') {
      if (dto.title !== undefined) {
        throw fieldError('title', 'Task blocks use their task title; leave the title empty.');
      }
      const task = await this.tasks.find(user.id, dto.taskId!);
      if (task.status !== 'OPEN') {
        throw new DomainError('TASK_CLOSED', `"${task.title}" is ${task.status.toLowerCase()}.`);
      }
    }
    const id = await this.prisma.$transaction(async (tx) => {
      await lockDay(tx, user.id, day);
      await assertFree(tx, user.id, day, span);
      const block = await tx.block.create({
        data: {
          userId: user.id,
          day: dateToDb(day),
          startMinute: span.start,
          endMinute: span.end,
          kind: dto.kind,
          taskId: dto.kind === 'TASK' ? dto.taskId! : null,
          title: dto.kind === 'TASK' ? null : dto.title!,
          pinned: dto.kind === 'EVENT' ? true : (dto.pinned ?? false),
          source: 'MANUAL',
        },
      });
      return block.id;
    });
    return this.dto(user, id);
  }

  async update(user: AuthUser, id: string, dto: UpdateBlockDto): Promise<BlockDto> {
    const block = await this.find(user.id, id);
    const oldDay = dateFromDb(block.day);
    const day = dto.date !== undefined ? assertDate(dto.date) : oldDay;
    const span = {
      start: dto.start !== undefined ? parseTime(dto.start, 'start') : block.startMinute,
      end: dto.end !== undefined ? parseTime(dto.end, 'end') : block.endMinute,
    };
    const moved =
      day !== oldDay || span.start !== block.startMinute || span.end !== block.endMinute;
    if (moved && block.status === 'DONE') {
      throw new DomainError(
        'INVALID_TRANSITION',
        'Finished blocks keep their times. Reopen the block to move it.',
      );
    }
    if (block.status === 'ACTIVE' && (day !== oldDay || span.start !== block.startMinute)) {
      throw new DomainError(
        'INVALID_TRANSITION',
        'A running block can only be extended or shortened. Stop it to move it.',
      );
    }
    if (dto.title !== undefined && block.kind === 'TASK') {
      throw fieldError('title', 'Task blocks use their task title. Rename the task instead.');
    }
    assertSpan(span.start, span.end);
    await this.prisma.$transaction(async (tx) => {
      for (const d of [...new Set([oldDay, day])].sort()) await lockDay(tx, user.id, d);
      if (moved && block.status !== 'SKIPPED') await assertFree(tx, user.id, day, span, block.id);
      await tx.block.update({
        where: { id: block.id },
        data: {
          day: dateToDb(day),
          startMinute: span.start,
          endMinute: span.end,
          title: dto.title,
          pinned: block.kind === 'EVENT' ? true : dto.pinned,
        },
      });
    });
    return this.dto(user, block.id);
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const block = await this.find(user.id, id);
    if (block.status === 'DONE') {
      throw new DomainError(
        'INVALID_TRANSITION',
        'Finished blocks are your history. Reopen the block first if it was logged by mistake.',
      );
    }
    if (block.status === 'ACTIVE') {
      throw new DomainError('INVALID_TRANSITION', 'Stop the running block before deleting it.');
    }
    await this.prisma.block.delete({ where: { id: block.id } });
  }

  async act(
    user: AuthUser,
    id: string,
    action: BlockAction,
    body: FinishBlockDto = {},
  ): Promise<BlockDto> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      const block = await this.find(user.id, id, tx);
      const { now, today } = this.context(user);
      const day = dateFromDb(block.day);
      const next = nextStatus(block.kind, block.status, action);
      const data: Prisma.BlockUncheckedUpdateInput = { status: next };

      switch (action) {
        case 'start': {
          if (day !== today) {
            throw new DomainError('NOT_TODAY', "Only today's blocks can be started.", {
              date: day,
              today,
            });
          }
          this.assertTaskOpen(block);
          const running = await tx.block.findFirst({
            where: { userId: user.id, status: 'ACTIVE' },
            include: BLOCK_INCLUDE,
          });
          if (running) {
            throw new DomainError(
              'ALREADY_ACTIVE',
              `"${running.task?.title ?? running.title}" is still running. Finish or stop it first.`,
              { blockId: running.id },
            );
          }
          data.startedAt = now;
          break;
        }
        case 'finish': {
          if (day > today) {
            throw new DomainError('NOT_TODAY', 'Future blocks cannot be finished yet.', {
              date: day,
              today,
            });
          }
          data.actualMinutes =
            body.actualMinutes ??
            (block.status === 'ACTIVE' && block.startedAt
              ? elapsedMinutes(block.startedAt, now)
              : block.endMinute - block.startMinute);
          data.finishedAt = now;
          if (block.status === 'PLANNED') data.startedAt = null;
          break;
        }
        case 'stop':
          data.startedAt = null;
          break;
        case 'reopen':
          this.assertTaskOpen(block);
          data.actualMinutes = null;
          data.finishedAt = null;
          data.startedAt = null;
          break;
        case 'restore':
          await lockDay(tx, user.id, day);
          await assertFree(
            tx,
            user.id,
            day,
            { start: block.startMinute, end: block.endMinute },
            block.id,
          );
          break;
        case 'skip':
          break;
      }

      await tx.block.update({ where: { id: block.id }, data });
      if (action === 'finish' && body.taskDone && block.taskId) {
        await this.tasks.closeTask(tx, user, block.taskId, 'DONE', block.id);
      }
    });
    return this.dto(user, id);
  }

  private assertTaskOpen(block: BlockWithTask): void {
    if (block.task && block.task.status !== 'OPEN') {
      throw new DomainError(
        'TASK_CLOSED',
        `"${block.task.title}" is ${block.task.status.toLowerCase()}. Reopen the task first.`,
      );
    }
  }

  async find(userId: string, id: string, db: Db = this.prisma): Promise<BlockWithTask> {
    const block = await db.block.findFirst({ where: { id, userId }, include: BLOCK_INCLUDE });
    if (!block) throw notFound('Block');
    return block;
  }
}
