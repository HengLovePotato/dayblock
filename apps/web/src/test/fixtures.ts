import type { Block, Day, Task } from '../api/types';

export const deep = { id: 'area-deep', name: 'Deep work', color: 'violet' as const };

export function block(overrides: Partial<Block> = {}): Block {
  return {
    id: 'b1',
    date: '2027-03-10',
    start: '09:00',
    end: '10:00',
    durationMinutes: 60,
    kind: 'TASK',
    title: 'Write report',
    task: { id: 't1', title: 'Write report', status: 'OPEN', estimateMinutes: 60 },
    area: deep,
    pinned: false,
    status: 'PLANNED',
    displayStatus: 'PLANNED',
    source: 'MANUAL',
    startedAt: null,
    finishedAt: null,
    actualMinutes: null,
    actions: ['start', 'finish', 'skip'],
    ...overrides,
  };
}

export function day(overrides: Partial<Day> = {}): Day {
  return {
    date: '2027-03-10',
    today: '2027-03-10',
    isToday: true,
    isPast: false,
    now: '09:30',
    window: { start: '09:00', end: '17:00', minutes: 480 },
    blocks: [
      block(),
      block({
        id: 'e1',
        kind: 'EVENT',
        title: 'Stand-up',
        start: '10:00',
        end: '10:30',
        durationMinutes: 30,
        task: null,
        area: null,
        pinned: true,
        actions: ['skip'],
      }),
    ],
    freeGaps: [{ start: '10:30', end: '17:00', minutes: 390 }],
    summary: { plannedFocusMinutes: 60, doneFocusMinutes: 0, otherMinutes: 30, freeMinutes: 390 },
    activeBlockId: null,
    ...overrides,
  };
}

export function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Write report',
    notes: '',
    estimateMinutes: 60,
    priority: 'NORMAL',
    dueDate: null,
    status: 'OPEN',
    closedAt: null,
    area: deep,
    loggedMinutes: 0,
    scheduledMinutes: 0,
    forecastMinutes: 85,
    neededMinutes: 85,
    factor: { factor: 1.4, samples: 5, confident: true, source: 'AREA' },
    createdAt: '2027-03-01T00:00:00.000Z',
    updatedAt: '2027-03-01T00:00:00.000Z',
    ...overrides,
  };
}

export const user = {
  id: 'u1',
  email: 'maya@example.com',
  displayName: 'Maya',
  timezone: 'UTC',
  dayStart: '09:00',
  dayEnd: '17:00',
  bufferMinutes: 5,
  minChunkMinutes: 25,
  maxBlockMinutes: 90,
  createdAt: '2027-01-01T00:00:00.000Z',
};
