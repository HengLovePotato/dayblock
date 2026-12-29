import { Injectable } from '@nestjs/common';
import {
  type Calibration,
  type CalibrationSample,
  calibrate,
  forecastMinutes,
  neededMinutes,
} from '../domain/calibration.js';
import { dateToDb } from '../domain/time.js';
import { PrismaService, type Db } from '../prisma/prisma.service.js';

export type FactorSource = 'AREA' | 'OVERALL' | 'DEFAULT';

export interface FactorInfo extends Calibration {
  source: FactorSource;
}

export interface CompletedSample extends CalibrationSample {
  taskId: string;
  title: string;
  areaId: string | null;
  closedAt: Date;
}

export interface Calibrations {
  overall: Calibration;
  byArea: Map<string, Calibration>;
  samples: CompletedSample[];
  /** The area's own factor once it is confident, else the overall one, else 1. */
  factorFor(areaId: string | null): FactorInfo;
}

export interface TaskLoad {
  loggedMinutes: number;
  scheduledMinutes: number;
}

export interface TaskNeed extends TaskLoad {
  factor: FactorInfo;
  forecastMinutes: number;
  neededMinutes: number;
}

/** How long work takes and how much of each task is still to be planned. */
@Injectable()
export class WorkloadService {
  constructor(private readonly prisma: PrismaService) {}

  /** Calibration samples: DONE tasks with logged time, newest first. */
  async samples(userId: string, db: Db = this.prisma): Promise<CompletedSample[]> {
    const tasks = await db.task.findMany({
      where: { userId, status: 'DONE', blocks: { some: { status: 'DONE' } } },
      orderBy: [{ closedAt: 'desc' }, { id: 'asc' }],
      take: 300,
      select: {
        id: true,
        title: true,
        areaId: true,
        estimateMinutes: true,
        closedAt: true,
        blocks: { where: { status: 'DONE' }, select: { actualMinutes: true } },
      },
    });
    return tasks.map((t) => ({
      taskId: t.id,
      title: t.title,
      areaId: t.areaId,
      estimateMinutes: t.estimateMinutes,
      actualMinutes: t.blocks.reduce((sum, b) => sum + (b.actualMinutes ?? 0), 0),
      closedAt: t.closedAt!,
    }));
  }

  async calibrations(userId: string, db: Db = this.prisma): Promise<Calibrations> {
    const samples = await this.samples(userId, db);
    const overall = calibrate(samples);
    const grouped = new Map<string, CompletedSample[]>();
    for (const s of samples) {
      if (!s.areaId) continue;
      grouped.set(s.areaId, [...(grouped.get(s.areaId) ?? []), s]);
    }
    const byArea = new Map([...grouped].map(([areaId, list]) => [areaId, calibrate(list)]));
    return {
      overall,
      byArea,
      samples,
      factorFor(areaId) {
        const own = areaId ? byArea.get(areaId) : undefined;
        if (own?.confident) return { ...own, source: 'AREA' };
        if (overall.confident) return { ...overall, source: 'OVERALL' };
        return {
          factor: 1,
          samples: own?.samples ?? overall.samples,
          confident: false,
          source: 'DEFAULT',
        };
      },
    };
  }

  /** Logged minutes (DONE blocks) and minutes still on the plan from `today` on, per task. */
  async loads(
    userId: string,
    taskIds: string[],
    today: string,
    db: Db = this.prisma,
  ): Promise<Map<string, TaskLoad>> {
    const result = new Map<string, TaskLoad>(
      taskIds.map((id) => [id, { loggedMinutes: 0, scheduledMinutes: 0 }]),
    );
    if (taskIds.length === 0) return result;
    const blocks = await db.block.findMany({
      where: {
        userId,
        taskId: { in: taskIds },
        OR: [
          { status: 'DONE' },
          { status: { in: ['PLANNED', 'ACTIVE'] }, day: { gte: dateToDb(today) } },
        ],
      },
      select: {
        taskId: true,
        status: true,
        startMinute: true,
        endMinute: true,
        actualMinutes: true,
      },
    });
    for (const b of blocks) {
      const load = result.get(b.taskId!)!;
      if (b.status === 'DONE') load.loggedMinutes += b.actualMinutes ?? 0;
      else load.scheduledMinutes += b.endMinute - b.startMinute;
    }
    return result;
  }

  need(
    task: { estimateMinutes: number; areaId: string | null; status: string },
    load: TaskLoad,
    calibrations: Calibrations,
    minChunkMinutes: number,
  ): TaskNeed {
    const factor = calibrations.factorFor(task.areaId);
    return {
      ...load,
      factor,
      forecastMinutes: forecastMinutes(task.estimateMinutes, factor.factor),
      neededMinutes:
        task.status === 'OPEN'
          ? neededMinutes({
              estimateMinutes: task.estimateMinutes,
              factor: factor.factor,
              loggedMinutes: load.loggedMinutes,
              scheduledMinutes: load.scheduledMinutes,
              minChunkMinutes,
            })
          : 0,
    };
  }
}
