import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { AreaRefDto } from '../areas/areas.dto.js';
import { DATE_MESSAGE, DATE_PATTERN, Trim } from '../common/dto.js';
import type { FactorSource } from '../insights/workload.service.js';

export enum TaskPriorityDto {
  HIGH = 'HIGH',
  NORMAL = 'NORMAL',
  LOW = 'LOW',
}

export enum TaskStatusDto {
  OPEN = 'OPEN',
  DONE = 'DONE',
  DROPPED = 'DROPPED',
}

export class CreateTaskDto {
  @Trim()
  @IsString()
  @Length(1, 120, { message: 'Titles are 1–120 characters.' })
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Your guess in minutes (5–600). */
  @IsInt({ message: 'Estimate whole minutes.' })
  @Min(5, { message: 'Estimate at least 5 minutes.' })
  @Max(600, { message: 'Split work longer than 10 hours into smaller tasks.' })
  estimateMinutes: number;

  @IsOptional()
  @IsEnum(TaskPriorityDto)
  priority?: TaskPriorityDto;

  /** YYYY-MM-DD, or null for no due date. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  dueDate?: string | null;

  /** One of your active areas, or null. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('all', { message: 'Pick an area from your list.' })
  areaId?: string | null;
}

export class UpdateTaskDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 120, { message: 'Titles are 1–120 characters.' })
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsInt({ message: 'Estimate whole minutes.' })
  @Min(5, { message: 'Estimate at least 5 minutes.' })
  @Max(600, { message: 'Split work longer than 10 hours into smaller tasks.' })
  estimateMinutes?: number;

  @IsOptional()
  @IsEnum(TaskPriorityDto)
  priority?: TaskPriorityDto;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  dueDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('all', { message: 'Pick an area from your list.' })
  areaId?: string | null;
}

export class ListTasksQueryDto {
  /** OPEN (default), DONE, DROPPED or ALL. */
  @IsOptional()
  @IsIn(['OPEN', 'DONE', 'DROPPED', 'ALL'])
  status?: 'OPEN' | 'DONE' | 'DROPPED' | 'ALL';

  @IsOptional()
  @IsUUID('all')
  areaId?: string;

  /** Case-insensitive search in titles. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class FactorDto {
  factor: number;
  samples: number;
  confident: boolean;
  /** AREA: learned for the task's area. OVERALL: learned across areas. DEFAULT: not enough data yet. */
  source: FactorSource;
}

export class TaskBlockDto {
  id: string;
  date: string;
  start: string;
  end: string;
  status: string;
  actualMinutes: number | null;
}

export class TaskDto {
  id: string;
  title: string;
  notes: string;
  estimateMinutes: number;
  priority: TaskPriorityDto;
  dueDate: string | null;
  status: TaskStatusDto;
  closedAt: string | null;
  area: AreaRefDto | null;
  /** Minutes worked so far (finished blocks). */
  loggedMinutes: number;
  /** Minutes on the plan from today onwards. */
  scheduledMinutes: number;
  /** The estimate scaled by the learned factor. */
  forecastMinutes: number;
  /** Minutes "Plan my day" would still place; 0 for closed tasks. */
  neededMinutes: number;
  factor: FactorDto;
  createdAt: string;
  updatedAt: string;
}

export class TaskDetailDto extends TaskDto {
  blocks: TaskBlockDto[];
}
