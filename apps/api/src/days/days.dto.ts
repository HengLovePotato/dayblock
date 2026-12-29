import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsUUID, Matches } from 'class-validator';
import { AreaRefDto } from '../areas/areas.dto.js';
import { TIME_MESSAGE, TIME_PATTERN } from '../common/dto.js';
import { BlockDto } from './blocks.dto.js';

export class SpanDto {
  start: string;
  end: string;
  minutes: number;
}

export class DaySummaryDto {
  /** Minutes of task blocks that are not skipped. */
  plannedFocusMinutes: number;
  /** Minutes logged on finished task blocks. */
  doneFocusMinutes: number;
  /** Minutes of events and breaks that are not skipped. */
  otherMinutes: number;
  /** Free minutes left in the working window (from now, for today). */
  freeMinutes: number;
}

export class DayDto {
  date: string;
  /** Today's date in your time zone. */
  today: string;
  isToday: boolean;
  isPast: boolean;
  /** Current local time ("HH:MM") when this is today, else null. */
  now: string | null;
  window: SpanDto;
  blocks: BlockDto[];
  /** Free time in the working window, from now for today. */
  freeGaps: SpanDto[];
  summary: DaySummaryDto;
  /** Your running block on any day, if one exists. */
  activeBlockId: string | null;
}

export class PlanRequestDto {
  /** false (default): preview only. true: create the proposed blocks. */
  @IsOptional()
  @IsBoolean()
  apply?: boolean;

  /** Plan only these tasks (default: every open task that still needs time). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  taskIds?: string[];

  /** Allow long tasks to be split across gaps (default true). */
  @IsOptional()
  @IsBoolean()
  allowSplit?: boolean;
}

export class ProposalDto {
  taskId: string;
  title: string;
  area: AreaRefDto | null;
  start: string;
  end: string;
  minutes: number;
}

export class UnplacedDto {
  taskId: string;
  title: string;
  neededMinutes: number;
  placedMinutes: number;
  reason: 'NO_ROOM' | 'PARTLY_PLACED';
}

export class PlanResultDto {
  date: string;
  applied: boolean;
  window: SpanDto;
  proposals: ProposalDto[];
  unplaced: UnplacedDto[];
  freeMinutesBefore: number;
  freeMinutesAfter: number;
  /** The day's blocks after applying (empty for a preview). */
  blocks: BlockDto[];
}

export class ReflowRequestDto {
  /** false (default): preview only. true: move the blocks. */
  @IsOptional()
  @IsBoolean()
  apply?: boolean;

  /** Reflow from this local time. Defaults to now (rounded up to 5 minutes) for today. */
  @IsOptional()
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  from?: string;
}

export class ReflowMoveDto {
  blockId: string;
  title: string;
  from: SpanDto;
  to: SpanDto;
}

export class ReflowBumpDto {
  blockId: string;
  title: string;
  start: string;
  end: string;
}

export class ReflowResultDto {
  date: string;
  from: string;
  applied: boolean;
  moves: ReflowMoveDto[];
  /** Blocks that no longer fit the working day; applying marks them skipped. */
  bumped: ReflowBumpDto[];
  unchanged: number;
  blocks: BlockDto[];
}

export class ReviewEstimateDto {
  taskId: string;
  title: string;
  area: AreaRefDto | null;
  estimateMinutes: number;
  actualMinutes: number;
  ratio: number;
  verdict: 'UNDER' | 'ON' | 'OVER';
}

export class ReviewAreaDto {
  area: AreaRefDto | null;
  minutes: number;
}

export class ReviewCarryOverDto {
  taskId: string;
  title: string;
  neededMinutes: number;
}

export class DayReviewDto {
  date: string;
  plannedFocusMinutes: number;
  doneFocusMinutes: number;
  blocks: { total: number; done: number; skipped: number; missed: number; open: number };
  followThroughPercent: number | null;
  byArea: ReviewAreaDto[];
  estimates: ReviewEstimateDto[];
  /** Open tasks that had blocks this day and still need time. */
  carryOver: ReviewCarryOverDto[];
}
