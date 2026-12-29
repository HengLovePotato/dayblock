import { Inject, Injectable } from '@nestjs/common';
import { toAreaRef } from '../areas/areas.service.js';
import { notFound } from '../common/api-error.js';
import type { AuthUser } from '../common/current-user.js';
import { CLOCK, type Clock } from '../clock/clock.js';
import { DomainError } from '../domain/errors.js';
import { assertDate, dateFromDb, dateToDb, formatTime, todayIn } from '../domain/time.js';
import type { Area, Prisma, Task } from '../generated/prisma/client.js';
import { type Calibrations, type TaskLoad, WorkloadService } from '../insights/workload.service.js';
import { PrismaService, type Db } from '../prisma/prisma.service.js';
import type {
  CreateTaskDto,
  ListTasksQueryDto,
  TaskDetailDto,
  TaskDto,
  TaskPriorityDto,
  TaskStatusDto,
  UpdateTaskDto,
} from './tasks.dto.js';

type TaskWithArea = Task & { area: Area | null };

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workload: WorkloadService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private today(user: AuthUser): string {
    return todayIn(user.timezone, this.clock.now());
  }

  async list(user: AuthUser, query: ListTasksQueryDto): Promise<TaskDto[]> {
    const status = query.status ?? 'OPEN';
    const tasks = await this.prisma.task.findMany({
      where: {
        userId: user.id,
        ...(status === 'ALL' ? {} : { status }),
        ...(query.areaId ? { areaId: query.areaId } : {}),
        ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
      },
      include: { area: true },
      orderBy:
        status === 'OPEN'
          ? [{ dueDate: { sort: 'asc', nulls: 'last' } }, { priority: 'asc' }, { createdAt: 'asc' }]
          : [{ closedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
      take: query.limit ?? 200,
    });
    return this.decorate(user, tasks);
  }

  async get(user: AuthUser, id: string): Promise<TaskDetailDto> {
    const task = await this.find(user.id, id);
    const [dto] = await this.decorate(user, [task]);
    const blocks = await this.prisma.block.findMany({
      where: { taskId: task.id },
      orderBy: [{ day: 'desc' }, { startMinute: 'desc' }],
    });
    return {
      ...dto!,
      blocks: blocks.map((b) => ({
        id: b.id,
        date: dateFromDb(b.day),
        start: formatTime(b.startMinute),
        end: formatTime(b.endMinute),
        status: b.status,
        actualMinutes: b.actualMinutes,
      })),
    };
  }

  async create(user: AuthUser, dto: CreateTaskDto): Promise<TaskDetailDto> {
    if (dto.dueDate) assertDate(dto.dueDate);
    if (dto.areaId) await this.assertAreaUsable(user.id, dto.areaId);
    const task = await this.prisma.task.create({
      data: {
        userId: user.id,
        title: dto.title,
        notes: dto.notes ?? '',
        estimateMinutes: dto.estimateMinutes,
        priority: dto.priority ?? 'NORMAL',
        dueDate: dto.dueDate ? dateToDb(dto.dueDate) : null,
        areaId: dto.areaId ?? null,
      },
    });
    return this.get(user, task.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateTaskDto): Promise<TaskDetailDto> {
    const task = await this.find(user.id, id);
    if (dto.dueDate) assertDate(dto.dueDate);
    if (dto.areaId && dto.areaId !== task.areaId) await this.assertAreaUsable(user.id, dto.areaId);
    const data: Prisma.TaskUncheckedUpdateInput = {
      title: dto.title,
      notes: dto.notes,
      estimateMinutes: dto.estimateMinutes,
      priority: dto.priority,
    };
    if (dto.dueDate !== undefined) data.dueDate = dto.dueDate ? dateToDb(dto.dueDate) : null;
    if (dto.areaId !== undefined) data.areaId = dto.areaId;
    await this.prisma.task.update({ where: { id: task.id }, data });
    return this.get(user, task.id);
  }

  /** Deletes a task that has no logged work. Tasks with history should be dropped instead. */
  async remove(user: AuthUser, id: string): Promise<void> {
    const task = await this.find(user.id, id);
    const logged = await this.prisma.block.count({ where: { taskId: task.id, status: 'DONE' } });
    if (logged > 0) {
      throw new DomainError(
        'TASK_HAS_HISTORY',
        'This task has logged time, so it is kept for your estimates. Drop it instead.',
        { loggedBlocks: logged },
      );
    }
    const active = await this.prisma.block.count({ where: { taskId: task.id, status: 'ACTIVE' } });
    if (active > 0) {
      throw new DomainError('TASK_HAS_ACTIVE_BLOCK', 'Stop the running block first.');
    }
    await this.prisma.task.delete({ where: { id: task.id } });
  }

  /** Closes a task as DONE or DROPPED and clears its planned blocks from today on. */
  async close(user: AuthUser, id: string, status: 'DONE' | 'DROPPED'): Promise<TaskDetailDto> {
    await this.prisma.$transaction((tx) => this.closeTask(tx, user, id, status));
    return this.get(user, id);
  }

  /** Shared with BlocksService: finishing a block can also finish its task. */
  async closeTask(
    tx: Db,
    user: AuthUser,
    id: string,
    status: 'DONE' | 'DROPPED',
    keepBlockId?: string,
  ): Promise<void> {
    const task = await this.find(user.id, id, tx);
    if (task.status !== 'OPEN') {
      throw new DomainError('TASK_CLOSED', `This task is already ${task.status.toLowerCase()}.`);
    }
    const active = await tx.block.findFirst({
      where: {
        taskId: task.id,
        status: 'ACTIVE',
        ...(keepBlockId ? { id: { not: keepBlockId } } : {}),
      },
    });
    if (active) {
      throw new DomainError('TASK_HAS_ACTIVE_BLOCK', 'Finish or stop the running block first.', {
        blockId: active.id,
      });
    }
    await tx.block.deleteMany({
      where: {
        taskId: task.id,
        status: 'PLANNED',
        day: { gte: dateToDb(this.today(user)) },
        ...(keepBlockId ? { id: { not: keepBlockId } } : {}),
      },
    });
    await tx.task.update({ where: { id: task.id }, data: { status, closedAt: this.clock.now() } });
  }

  async reopen(user: AuthUser, id: string): Promise<TaskDetailDto> {
    const task = await this.find(user.id, id);
    if (task.status === 'OPEN') {
      throw new DomainError('INVALID_TRANSITION', 'This task is already open.');
    }
    await this.prisma.task.update({
      where: { id: task.id },
      data: { status: 'OPEN', closedAt: null },
    });
    return this.get(user, task.id);
  }

  async find(userId: string, id: string, db: Db = this.prisma): Promise<TaskWithArea> {
    const task = await db.task.findFirst({ where: { id, userId }, include: { area: true } });
    if (!task) throw notFound('Task');
    return task;
  }

  /** Adds logged/scheduled/forecast/needed minutes to tasks. */
  async decorate(
    user: AuthUser,
    tasks: TaskWithArea[],
    context?: { calibrations: Calibrations; loads: Map<string, TaskLoad> },
  ): Promise<TaskDto[]> {
    const calibrations = context?.calibrations ?? (await this.workload.calibrations(user.id));
    const loads =
      context?.loads ??
      (await this.workload.loads(
        user.id,
        tasks.map((t) => t.id),
        this.today(user),
      ));
    return tasks.map((task) => {
      const need = this.workload.need(
        task,
        loads.get(task.id) ?? { loggedMinutes: 0, scheduledMinutes: 0 },
        calibrations,
        user.minChunkMinutes,
      );
      return {
        id: task.id,
        title: task.title,
        notes: task.notes,
        estimateMinutes: task.estimateMinutes,
        priority: task.priority as TaskPriorityDto,
        dueDate: task.dueDate ? dateFromDb(task.dueDate) : null,
        status: task.status as TaskStatusDto,
        closedAt: task.closedAt?.toISOString() ?? null,
        area: task.area ? toAreaRef(task.area) : null,
        loggedMinutes: need.loggedMinutes,
        scheduledMinutes: need.scheduledMinutes,
        forecastMinutes: need.forecastMinutes,
        neededMinutes: need.neededMinutes,
        factor: {
          factor: need.factor.factor,
          samples: need.factor.samples,
          confident: need.factor.confident,
          source: need.factor.source,
        },
        createdAt: task.createdAt.toISOString(),
        updatedAt: task.updatedAt.toISOString(),
      };
    });
  }

  private async assertAreaUsable(userId: string, areaId: string): Promise<void> {
    const area = await this.prisma.area.findFirst({ where: { id: areaId, userId } });
    if (!area) throw notFound('Area');
    if (area.archivedAt) {
      throw new DomainError('AREA_ARCHIVED', `"${area.name}" is archived. Unarchive it first.`);
    }
  }
}
