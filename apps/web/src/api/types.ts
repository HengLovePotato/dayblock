/** Mirrors the API's DTOs (see docs/openapi.yaml). */

export type AreaColor =
  'slate' | 'blue' | 'teal' | 'green' | 'amber' | 'orange' | 'rose' | 'violet';
export type Priority = 'HIGH' | 'NORMAL' | 'LOW';
export type TaskStatus = 'OPEN' | 'DONE' | 'DROPPED';
export type BlockKind = 'TASK' | 'EVENT' | 'BREAK';
export type BlockStatus = 'PLANNED' | 'ACTIVE' | 'DONE' | 'SKIPPED';
export type DisplayStatus = BlockStatus | 'MISSED';
export type BlockAction = 'start' | 'finish' | 'stop' | 'reopen' | 'skip' | 'restore';

export interface User {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  dayStart: string;
  dayEnd: string;
  bufferMinutes: number;
  minChunkMinutes: number;
  maxBlockMinutes: number;
  createdAt: string;
}

export interface AreaRef {
  id: string;
  name: string;
  color: AreaColor;
}

export interface Area extends AreaRef {
  archived: boolean;
  openTasks: number;
  createdAt: string;
}

export interface Factor {
  factor: number;
  samples: number;
  confident: boolean;
  source: 'AREA' | 'OVERALL' | 'DEFAULT';
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  estimateMinutes: number;
  priority: Priority;
  dueDate: string | null;
  status: TaskStatus;
  closedAt: string | null;
  area: AreaRef | null;
  loggedMinutes: number;
  scheduledMinutes: number;
  forecastMinutes: number;
  neededMinutes: number;
  factor: Factor;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetail extends Task {
  blocks: Array<{
    id: string;
    date: string;
    start: string;
    end: string;
    status: BlockStatus;
    actualMinutes: number | null;
  }>;
}

export interface TaskInput {
  title: string;
  notes?: string;
  estimateMinutes: number;
  priority?: Priority;
  dueDate?: string | null;
  areaId?: string | null;
}

export interface Block {
  id: string;
  date: string;
  start: string;
  end: string;
  durationMinutes: number;
  kind: BlockKind;
  title: string;
  task: { id: string; title: string; status: TaskStatus; estimateMinutes: number } | null;
  area: AreaRef | null;
  pinned: boolean;
  status: BlockStatus;
  displayStatus: DisplayStatus;
  source: 'MANUAL' | 'AUTO';
  startedAt: string | null;
  finishedAt: string | null;
  actualMinutes: number | null;
  actions: BlockAction[];
}

export interface BlockInput {
  date: string;
  start: string;
  end: string;
  kind: BlockKind;
  taskId?: string;
  title?: string;
  pinned?: boolean;
}

export interface Span {
  start: string;
  end: string;
  minutes: number;
}

export interface Day {
  date: string;
  today: string;
  isToday: boolean;
  isPast: boolean;
  now: string | null;
  window: Span;
  blocks: Block[];
  freeGaps: Span[];
  summary: {
    plannedFocusMinutes: number;
    doneFocusMinutes: number;
    otherMinutes: number;
    freeMinutes: number;
  };
  activeBlockId: string | null;
}

export interface PlanResult {
  date: string;
  applied: boolean;
  window: Span;
  proposals: Array<{
    taskId: string;
    title: string;
    area: AreaRef | null;
    start: string;
    end: string;
    minutes: number;
  }>;
  unplaced: Array<{
    taskId: string;
    title: string;
    neededMinutes: number;
    placedMinutes: number;
    reason: 'NO_ROOM' | 'PARTLY_PLACED';
  }>;
  freeMinutesBefore: number;
  freeMinutesAfter: number;
  blocks: Block[];
}

export interface ReflowResult {
  date: string;
  from: string;
  applied: boolean;
  moves: Array<{ blockId: string; title: string; from: Span; to: Span }>;
  bumped: Array<{ blockId: string; title: string; start: string; end: string }>;
  unchanged: number;
  blocks: Block[];
}

export interface DayReview {
  date: string;
  plannedFocusMinutes: number;
  doneFocusMinutes: number;
  blocks: { total: number; done: number; skipped: number; missed: number; open: number };
  followThroughPercent: number | null;
  byArea: Array<{ area: AreaRef | null; minutes: number }>;
  estimates: Array<{
    taskId: string;
    title: string;
    area: AreaRef | null;
    estimateMinutes: number;
    actualMinutes: number;
    ratio: number;
    verdict: 'UNDER' | 'ON' | 'OVER';
  }>;
  carryOver: Array<{ taskId: string; title: string; neededMinutes: number }>;
}

export interface Week {
  start: string;
  end: string;
  days: Array<{
    date: string;
    plannedFocusMinutes: number;
    doneFocusMinutes: number;
    byArea: Array<{ areaId: string | null; minutes: number }>;
  }>;
  areas: AreaRef[];
  totals: { plannedFocusMinutes: number; doneFocusMinutes: number; tasksCompleted: number };
  previousWeek: { doneFocusMinutes: number };
}

export interface CalibrationSample {
  taskId: string;
  title: string;
  estimateMinutes: number;
  actualMinutes: number;
  ratio: number;
  closedAt: string;
}

export interface CalibrationRow {
  factor: number;
  samples: number;
  confident: boolean;
  recent: CalibrationSample[];
}

export interface CalibrationReport {
  overall: CalibrationRow;
  areas: Array<
    CalibrationRow & {
      area: AreaRef;
      effectiveFactor: number;
      source: 'AREA' | 'OVERALL' | 'DEFAULT';
    }
  >;
  minimumSamples: number;
}
