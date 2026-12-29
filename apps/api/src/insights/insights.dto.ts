import { IsOptional, Matches } from 'class-validator';
import { AreaRefDto } from '../areas/areas.dto.js';
import { DATE_MESSAGE, DATE_PATTERN } from '../common/dto.js';

export class CalibrationSampleDto {
  taskId: string;
  title: string;
  estimateMinutes: number;
  actualMinutes: number;
  ratio: number;
  closedAt: string;
}

export class CalibrationRowDto {
  /** Multiply estimates by this; 1 until there are 3 samples. */
  factor: number;
  samples: number;
  confident: boolean;
  /** Newest first, at most 10. */
  recent: CalibrationSampleDto[];
}

export class AreaCalibrationDto extends CalibrationRowDto {
  area: AreaRefDto;
  /** What the planner uses for this area: its own factor, the overall one or 1. */
  effectiveFactor: number;
  source: 'AREA' | 'OVERALL' | 'DEFAULT';
}

export class CalibrationReportDto {
  overall: CalibrationRowDto;
  areas: AreaCalibrationDto[];
  /** Tasks without an area use the overall factor once it is confident. */
  minimumSamples: number;
}

export class WeekQueryDto {
  /** Any date in the week (Monday–Sunday). Defaults to today. */
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  date?: string;
}

export class AreaMinutesDto {
  /** Null for tasks without an area. */
  areaId: string | null;
  minutes: number;
}

export class WeekDayDto {
  date: string;
  plannedFocusMinutes: number;
  doneFocusMinutes: number;
  byArea: AreaMinutesDto[];
}

export class WeekDto {
  start: string;
  end: string;
  days: WeekDayDto[];
  areas: AreaRefDto[];
  totals: { plannedFocusMinutes: number; doneFocusMinutes: number; tasksCompleted: number };
  previousWeek: { doneFocusMinutes: number };
}
