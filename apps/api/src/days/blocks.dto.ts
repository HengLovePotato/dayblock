import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { AreaRefDto } from '../areas/areas.dto.js';
import { DATE_MESSAGE, DATE_PATTERN, TIME_MESSAGE, TIME_PATTERN, Trim } from '../common/dto.js';

export enum BlockKindDto {
  TASK = 'TASK',
  EVENT = 'EVENT',
  BREAK = 'BREAK',
}

export class CreateBlockDto {
  /** Local date, YYYY-MM-DD. */
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  date: string;

  /** Local start time, HH:MM. */
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  start: string;

  /** Local end time, HH:MM (24:00 allowed). At least 5 minutes after the start. */
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  end: string;

  @IsEnum(BlockKindDto)
  kind: BlockKindDto;

  /** Required for TASK blocks; must be an open task of yours. */
  @ValidateIf((o: CreateBlockDto) => o.kind === BlockKindDto.TASK || o.taskId !== undefined)
  @IsUUID('all', { message: 'Pick a task for a task block.' })
  taskId?: string;

  /** Required for EVENT and BREAK blocks. */
  @ValidateIf((o: CreateBlockDto) => o.kind !== BlockKindDto.TASK || o.title !== undefined)
  @Trim()
  @IsString({ message: 'Give the block a title.' })
  @Length(1, 120, { message: 'Titles are 1–120 characters.' })
  title?: string;

  /** Pinned blocks are never moved by reflow. Events are always pinned. */
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class UpdateBlockDto {
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  date?: string;

  @IsOptional()
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  start?: string;

  @IsOptional()
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  end?: string;

  /** Events and breaks only; task blocks show their task's title. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 120, { message: 'Titles are 1–120 characters.' })
  title?: string;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class FinishBlockDto {
  /** Minutes actually worked. Defaults to the timer (running blocks) or the planned length. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  actualMinutes?: number;

  /** Also mark the task done (its later planned blocks are removed). */
  @IsOptional()
  @IsBoolean()
  taskDone?: boolean;
}

export class BlockTaskDto {
  id: string;
  title: string;
  status: string;
  estimateMinutes: number;
}

export class BlockDto {
  id: string;
  date: string;
  start: string;
  end: string;
  durationMinutes: number;
  kind: BlockKindDto;
  /** The block's own title, or its task's title. */
  title: string;
  task: BlockTaskDto | null;
  area: AreaRefDto | null;
  pinned: boolean;
  /** Stored status. */
  status: 'PLANNED' | 'ACTIVE' | 'DONE' | 'SKIPPED';
  /** Status for display: PLANNED blocks whose time has passed are MISSED. */
  displayStatus: 'PLANNED' | 'ACTIVE' | 'DONE' | 'SKIPPED' | 'MISSED';
  /** MANUAL or AUTO (placed by "Plan my day"). */
  source: 'MANUAL' | 'AUTO';
  startedAt: string | null;
  finishedAt: string | null;
  actualMinutes: number | null;
  /** Actions allowed right now: start, finish, stop, reopen, skip, restore. */
  actions: string[];
}
