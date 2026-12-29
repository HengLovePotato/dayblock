import { Inject, Injectable } from '@nestjs/common';
import { toAreaRef } from '../areas/areas.service.js';
import type { AuthUser } from '../common/current-user.js';
import { lockDay } from '../common/locks.js';
import { CLOCK, type Clock } from '../clock/clock.js';
import { displayStatus } from '../domain/block-status.js';
import { DomainError } from '../domain/errors.js';
import { freeGaps, type Interval } from '../domain/intervals.js';
import { planDay, type PlanCandidate } from '../domain/planner.js';
import { reflow } from '../domain/reflow.js';
import { reviewDay } from '../domain/review.js';
import {
  addDays,
  assertDate,
  dateFromDb,
  dateToDb,
  formatTime,
  minuteOfDayIn,
  parseTime,
  roundUpTo,
  todayIn,
} from '../domain/time.js';
import type { Area } from '../generated/prisma/client.js';
import { WorkloadService } from '../insights/workload.service.js';
import { PrismaService, type Db } from '../prisma/prisma.service.js';
import { BLOCK_INCLUDE, type BlockWithTask, toBlockDto } from './block-mapper.js';
import type { BlockDto } from './blocks.dto.js';
import type {
  DayDto,
  DayReviewDto,
  PlanRequestDto,
  PlanResultDto,
  ReflowRequestDto,
  ReflowResultDto,
  SpanDto,
} from './days.dto.js';

interface DayContext {
  date: string;
  today: string;
  nowMinute: number;
  isToday: boolean;
  isPast: boolean;
}

const span = (start: number, end: number): SpanDto => ({
  start: formatTime(start),
  end: formatTime(end),
  minutes: end - start,
});

/** Live (non-skipped) block intervals; a running block that has overrun is stretched to now. */
function busyIntervals(blocks: BlockWithTask[], ctx: DayContext): Interval[] {
  return blocks
    .filter((b) => b.status !== 'SKIPPED')
    .map((b) => ({
      start: b.startMinute,
      end:
        b.status === 'ACTIVE' && ctx.isToday ? Math.max(b.endMinute, ctx.nowMinute) : b.endMinute,
    }));
}

@Injectable()
export class DaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workload: WorkloadService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  context(user: AuthUser, date: string): DayContext {
    assertDate(date);
    const now = this.clock.now();
    const today = todayIn(user.timezone, now);
    return {
      date,
      today,
      nowMinute: minuteOfDayIn(user.timezone, now),
      isToday: date === today,
      isPast: date < today,
    };
  }

  /** The planning window: the working day, from now (rounded up) when it is today. */
  private window(user: AuthUser, ctx: DayContext): Interval {
    const start = ctx.isToday
      ? Math.max(user.dayStartMinute, roundUpTo(ctx.nowMinute, 5))
      : user.dayStartMinute;
    return { start, end: user.dayEndMinute };
  }

  private blocks(userId: string, date: string, db: Db = this.prisma): Promise<BlockWithTask[]> {
    return db.block.findMany({
      where: { userId, day: dateToDb(date) },
      include: BLOCK_INCLUDE,
      orderBy: [{ startMinute: 'asc' }, { endMinute: 'asc' }],
    });
  }

  private toDtos(blocks: BlockWithTask[], ctx: DayContext): BlockDto[] {
    return blocks.map((b) => toBlockDto(b, ctx.today, ctx.nowMinute));
  }

  async getDay(user: AuthUser, date: string): Promise<DayDto> {
    const ctx = this.context(user, date);
    const [blocks, active] = await Promise.all([
      this.blocks(user.id, date),
      this.prisma.block.findFirst({ where: { userId: user.id, status: 'ACTIVE' } }),
    ]);
    const window = this.window(user, ctx);
    // Slivers shorter than 10 minutes (usually planner buffers) are not worth showing as free time.
    const gaps = ctx.isPast ? [] : freeGaps(window, busyIntervals(blocks, ctx), 0, 10);
    const live = blocks.filter((b) => b.status !== 'SKIPPED');
    return {
      date,
      today: ctx.today,
      isToday: ctx.isToday,
      isPast: ctx.isPast,
      now: ctx.isToday ? formatTime(ctx.nowMinute) : null,
      window: span(user.dayStartMinute, user.dayEndMinute),
      blocks: this.toDtos(blocks, ctx),
      freeGaps: gaps.map((g) => span(g.start, g.end)),
      summary: {
        plannedFocusMinutes: live
          .filter((b) => b.kind === 'TASK')
          .reduce((sum, b) => sum + b.endMinute - b.startMinute, 0),
        doneFocusMinutes: blocks.reduce((sum, b) => sum + (b.actualMinutes ?? 0), 0),
        otherMinutes: live
          .filter((b) => b.kind !== 'TASK')
          .reduce((sum, b) => sum + b.endMinute - b.startMinute, 0),
        freeMinutes: gaps.reduce((sum, g) => sum + g.end - g.start, 0),
      },
      activeBlockId: active?.id ?? null,
    };
  }

  /** Preview or apply "Plan my day". */
  async plan(user: AuthUser, date: string, dto: PlanRequestDto): Promise<PlanResultDto> {
    const ctx = this.context(user, date);
    if (ctx.isPast) {
      throw new DomainError('DAY_IN_PAST', 'Past days cannot be planned.', { today: ctx.today });
    }
    const apply = dto.apply ?? false;
    const run = async (db: Db): Promise<PlanResultDto> => {
      if (apply) await lockDay(db, user.id, date);
      const blocks = await this.blocks(user.id, date, db);
      const tasks = await db.task.findMany({
        where: {
          userId: user.id,
          status: 'OPEN',
          ...(dto.taskIds ? { id: { in: dto.taskIds } } : {}),
        },
        include: { area: true },
      });
      const [calibrations, loads] = await Promise.all([
        this.workload.calibrations(user.id, db),
        this.workload.loads(
          user.id,
          tasks.map((t) => t.id),
          ctx.today,
          db,
        ),
      ]);
      const areas = new Map<string, Area>();
      const candidates: PlanCandidate[] = tasks.map((t) => {
        if (t.area) areas.set(t.area.id, t.area);
        return {
          taskId: t.id,
          title: t.title,
          areaId: t.areaId,
          neededMinutes: this.workload.need(t, loads.get(t.id)!, calibrations, user.minChunkMinutes)
            .neededMinutes,
          priority: t.priority,
          dueDate: t.dueDate ? dateFromDb(t.dueDate) : null,
          createdAt: t.createdAt.toISOString(),
        };
      });
      const window = this.window(user, ctx);
      const result = planDay(candidates, {
        date,
        window,
        busy: busyIntervals(blocks, ctx),
        bufferMinutes: user.bufferMinutes,
        minChunkMinutes: user.minChunkMinutes,
        maxBlockMinutes: user.maxBlockMinutes,
        allowSplit: dto.allowSplit ?? true,
      });
      if (apply && result.proposals.length > 0) {
        await db.block.createMany({
          data: result.proposals.map((p) => ({
            userId: user.id,
            day: dateToDb(date),
            startMinute: p.start,
            endMinute: p.end,
            kind: 'TASK' as const,
            taskId: p.taskId,
            source: 'AUTO' as const,
          })),
        });
      }
      return {
        date,
        applied: apply,
        window: span(window.start, Math.max(window.start, window.end)),
        proposals: result.proposals.map((p) => {
          const area = p.areaId ? areas.get(p.areaId) : undefined;
          return {
            taskId: p.taskId,
            title: p.title,
            area: area ? toAreaRef(area) : null,
            start: formatTime(p.start),
            end: formatTime(p.end),
            minutes: p.end - p.start,
          };
        }),
        unplaced: result.unplaced,
        freeMinutesBefore: result.freeMinutesBefore,
        freeMinutesAfter: result.freeMinutesAfter,
        blocks: apply ? this.toDtos(await this.blocks(user.id, date, db), ctx) : [],
      };
    };
    return apply ? this.prisma.$transaction((tx) => run(tx)) : run(this.prisma);
  }

  /** Preview or apply "I'm running late": push the rest of the day forward. */
  async reflow(user: AuthUser, date: string, dto: ReflowRequestDto): Promise<ReflowResultDto> {
    const ctx = this.context(user, date);
    if (ctx.isPast) {
      throw new DomainError('DAY_IN_PAST', 'Past days cannot be reflowed.', { today: ctx.today });
    }
    let from: number;
    if (dto.from !== undefined) from = parseTime(dto.from, 'from');
    else if (ctx.isToday) from = roundUpTo(ctx.nowMinute, 5);
    else {
      throw new DomainError('FROM_REQUIRED', 'Say what time to reflow from for a future day.');
    }
    if (ctx.isToday && from < ctx.nowMinute) {
      throw new DomainError('INVALID_TIME', 'Reflow today from now or later.', {
        now: formatTime(ctx.nowMinute),
      });
    }
    const apply = dto.apply ?? false;
    const run = async (db: Db): Promise<ReflowResultDto> => {
      if (apply) await lockDay(db, user.id, date);
      const blocks = await this.blocks(user.id, date, db);
      const live = blocks.filter((b) => b.status !== 'SKIPPED');
      const result = reflow({
        blocks: live.map((b) => ({
          id: b.id,
          start: b.startMinute,
          end: b.status === 'ACTIVE' && ctx.isToday ? Math.max(b.endMinute, from) : b.endMinute,
          movable: b.status === 'PLANNED' && b.kind !== 'EVENT' && !b.pinned,
        })),
        from,
        dayEnd: user.dayEndMinute,
        bufferMinutes: user.bufferMinutes,
      });
      const byId = new Map(blocks.map((b) => [b.id, b]));
      const title = (id: string) => {
        const b = byId.get(id)!;
        return b.title ?? b.task?.title ?? '';
      };
      if (apply) {
        for (const move of result.moves) {
          await db.block.update({
            where: { id: move.id },
            data: { startMinute: move.to.start, endMinute: move.to.end },
          });
        }
        if (result.bumped.length > 0) {
          await db.block.updateMany({
            where: { id: { in: result.bumped.map((b) => b.id) } },
            data: { status: 'SKIPPED' },
          });
        }
      }
      return {
        date,
        from: formatTime(from),
        applied: apply,
        moves: result.moves.map((m) => ({
          blockId: m.id,
          title: title(m.id),
          from: span(m.from.start, m.from.end),
          to: span(m.to.start, m.to.end),
        })),
        bumped: result.bumped.map((b) => ({
          blockId: b.id,
          title: title(b.id),
          start: formatTime(b.start),
          end: formatTime(b.end),
        })),
        unchanged: result.unchanged,
        blocks: apply ? this.toDtos(await this.blocks(user.id, date, db), ctx) : [],
      };
    };
    return apply ? this.prisma.$transaction((tx) => run(tx)) : run(this.prisma);
  }

  async review(user: AuthUser, date: string): Promise<DayReviewDto> {
    const ctx = this.context(user, date);
    const blocks = await this.blocks(user.id, date);
    // Tasks closed as DONE during this local day: a UTC window wide enough for any zone, then
    // filtered by the local date.
    const closed = (
      await this.prisma.task.findMany({
        where: {
          userId: user.id,
          status: 'DONE',
          closedAt: { gte: dateToDb(addDays(date, -1)), lt: dateToDb(addDays(date, 2)) },
        },
        include: { area: true, blocks: { where: { status: 'DONE' } } },
      })
    ).filter((t) => todayIn(user.timezone, t.closedAt!) === date);

    const areas = new Map<string, Area>();
    for (const b of blocks) if (b.task?.area) areas.set(b.task.area.id, b.task.area);
    for (const t of closed) if (t.area) areas.set(t.area.id, t.area);
    const ref = (id: string | null) => {
      const area = id ? areas.get(id) : undefined;
      return area ? toAreaRef(area) : null;
    };

    const review = reviewDay(
      blocks.map((b) => ({
        kind: b.kind,
        status: displayStatus(
          { kind: b.kind, status: b.status, day: date, end: b.endMinute },
          ctx.today,
          ctx.nowMinute,
        ),
        start: b.startMinute,
        end: b.endMinute,
        actualMinutes: b.actualMinutes,
        areaId: b.task?.areaId ?? null,
      })),
      closed.map((t) => ({
        taskId: t.id,
        title: t.title,
        areaId: t.areaId,
        estimateMinutes: t.estimateMinutes,
        actualMinutes: t.blocks.reduce((sum, b) => sum + (b.actualMinutes ?? 0), 0),
      })),
    );

    const openTasks = new Map(
      blocks
        .filter((b) => b.kind === 'TASK' && b.task?.status === 'OPEN')
        .map((b) => [b.task!.id, b.task!]),
    );
    const [calibrations, loads] = await Promise.all([
      this.workload.calibrations(user.id),
      this.workload.loads(user.id, [...openTasks.keys()], ctx.today),
    ]);
    const carryOver = [...openTasks.values()]
      .map((t) => ({
        taskId: t.id,
        title: t.title,
        neededMinutes: this.workload.need(t, loads.get(t.id)!, calibrations, user.minChunkMinutes)
          .neededMinutes,
      }))
      .filter((t) => t.neededMinutes > 0)
      .sort((a, b) => b.neededMinutes - a.neededMinutes);

    return {
      date,
      plannedFocusMinutes: review.plannedFocusMinutes,
      doneFocusMinutes: review.doneFocusMinutes,
      blocks: review.blocks,
      followThroughPercent: review.followThroughPercent,
      byArea: review.byArea.map((a) => ({ area: ref(a.areaId), minutes: a.minutes })),
      estimates: review.estimates.map((e) => ({
        taskId: e.taskId,
        title: e.title,
        area: ref(e.areaId),
        estimateMinutes: e.estimateMinutes,
        actualMinutes: e.actualMinutes,
        ratio: e.ratio,
        verdict: e.verdict,
      })),
      carryOver,
    };
  }
}
