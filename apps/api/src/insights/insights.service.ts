import { Inject, Injectable } from '@nestjs/common';
import { toAreaRef } from '../areas/areas.service.js';
import type { AuthUser } from '../common/current-user.js';
import { CLOCK, type Clock } from '../clock/clock.js';
import { CALIBRATION_MIN_SAMPLES, CALIBRATION_WINDOW, ratioOf } from '../domain/calibration.js';
import { addDays, assertDate, dateFromDb, dateToDb, mondayOf, todayIn } from '../domain/time.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CalibrationReportDto, CalibrationSampleDto, WeekDto } from './insights.dto.js';
import { type CompletedSample, WorkloadService } from './workload.service.js';

const toSample = (s: CompletedSample): CalibrationSampleDto => ({
  taskId: s.taskId,
  title: s.title,
  estimateMinutes: s.estimateMinutes,
  actualMinutes: s.actualMinutes,
  ratio: Math.round(ratioOf(s) * 100) / 100,
  closedAt: s.closedAt.toISOString(),
});

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workload: WorkloadService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async calibration(user: AuthUser): Promise<CalibrationReportDto> {
    const [calibrations, areas] = await Promise.all([
      this.workload.calibrations(user.id),
      this.prisma.area.findMany({ where: { userId: user.id }, orderBy: { name: 'asc' } }),
    ]);
    const recent = (areaId?: string) =>
      calibrations.samples
        .filter((s) => areaId === undefined || s.areaId === areaId)
        .slice(0, CALIBRATION_WINDOW)
        .map(toSample);
    return {
      overall: { ...calibrations.overall, recent: recent() },
      areas: areas
        .filter((a) => a.archivedAt === null || calibrations.byArea.has(a.id))
        .map((area) => {
          const own = calibrations.byArea.get(area.id) ?? {
            factor: 1,
            samples: 0,
            confident: false,
          };
          const effective = calibrations.factorFor(area.id);
          return {
            area: toAreaRef(area),
            ...own,
            recent: recent(area.id),
            effectiveFactor: effective.factor,
            source: effective.source,
          };
        }),
      minimumSamples: CALIBRATION_MIN_SAMPLES,
    };
  }

  async week(user: AuthUser, date?: string): Promise<WeekDto> {
    const anchor = date ? assertDate(date) : todayIn(user.timezone, this.clock.now());
    const start = mondayOf(anchor);
    const end = addDays(start, 6);
    const prevStart = addDays(start, -7);
    const blocks = await this.prisma.block.findMany({
      where: {
        userId: user.id,
        kind: 'TASK',
        day: { gte: dateToDb(prevStart), lte: dateToDb(end) },
        status: { not: 'SKIPPED' },
      },
      include: { task: { include: { area: true } } },
    });
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const areaRefs = new Map<string, ReturnType<typeof toAreaRef>>();
    let previous = 0;
    const perDay = new Map(
      days.map((d) => [
        d,
        {
          date: d,
          plannedFocusMinutes: 0,
          doneFocusMinutes: 0,
          area: new Map<string | null, number>(),
        },
      ]),
    );
    for (const b of blocks) {
      const day = dateFromDb(b.day);
      if (day < start) {
        previous += b.actualMinutes ?? 0;
        continue;
      }
      const entry = perDay.get(day)!;
      entry.plannedFocusMinutes += b.endMinute - b.startMinute;
      if (b.status === 'DONE') {
        entry.doneFocusMinutes += b.actualMinutes ?? 0;
        const areaId = b.task?.areaId ?? null;
        entry.area.set(areaId, (entry.area.get(areaId) ?? 0) + (b.actualMinutes ?? 0));
        if (b.task?.area) areaRefs.set(b.task.area.id, toAreaRef(b.task.area));
      }
    }
    // Tasks completed during the week, by local date.
    const completed = await this.prisma.task.findMany({
      where: {
        userId: user.id,
        status: 'DONE',
        closedAt: { gte: dateToDb(addDays(start, -1)), lt: dateToDb(addDays(end, 2)) },
      },
      select: { closedAt: true },
    });
    const tasksCompleted = completed.filter((t) => {
      const local = todayIn(user.timezone, t.closedAt!);
      return local >= start && local <= end;
    }).length;

    const out = [...perDay.values()].map((d) => ({
      date: d.date,
      plannedFocusMinutes: d.plannedFocusMinutes,
      doneFocusMinutes: d.doneFocusMinutes,
      byArea: [...d.area.entries()]
        .map(([areaId, minutes]) => ({ areaId, minutes }))
        .sort((a, b) => b.minutes - a.minutes),
    }));
    return {
      start,
      end,
      days: out,
      areas: [...areaRefs.values()].sort((a, b) => a.name.localeCompare(b.name)),
      totals: {
        plannedFocusMinutes: out.reduce((s, d) => s + d.plannedFocusMinutes, 0),
        doneFocusMinutes: out.reduce((s, d) => s + d.doneFocusMinutes, 0),
        tasksCompleted,
      },
      previousWeek: { doneFocusMinutes: previous },
    };
  }
}
