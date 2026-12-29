/**
 * Seeds two demo accounts with data relative to today, so the app always looks lived-in:
 *
 *   maya@dayblock.app / dayblock-demo   two weeks of history in five areas, calibrated estimates
 *                                       (deep work runs long, admin runs short), today's plan with
 *                                       meetings and open afternoon time, tomorrow's events.
 *   sam@dayblock.app  / dayblock-demo   a new user: areas and a few tasks, no history yet.
 *
 * Only these two accounts are replaced; other users are untouched. Deterministic for a given date.
 *   tsx src/database/seed.ts   (or node dist/database/seed.js in the Docker image)
 */
import '../config/load-env.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { addDays, dateToDb, parseTime, todayIn, weekdayOf } from '../domain/time.js';

export const DEMO_PASSWORD = 'dayblock-demo';
export const DEMO_EMAILS = ['maya@dayblock.app', 'sam@dayblock.app'];

type AreaKey = 'deep' | 'admin' | 'learning' | 'health' | 'home';

const AREAS: Record<AreaKey, { name: string; color: string }> = {
  deep: { name: 'Deep work', color: 'violet' },
  admin: { name: 'Admin', color: 'slate' },
  learning: { name: 'Learning', color: 'teal' },
  health: { name: 'Health', color: 'green' },
  home: { name: 'Home', color: 'amber' },
};

/** Finished tasks: [area, title, estimate, actual minutes per block]. */
const FINISHED: Array<[AreaKey, string, number, number[]]> = [
  ['deep', 'Draft Q1 roadmap', 90, [90, 40]],
  ['admin', 'Submit conference travel form', 30, [25]],
  ['learning', 'Read TypeScript 6 release notes', 45, [50]],
  ['deep', 'Refactor notification service', 120, [90, 75]],
  ['admin', 'Clear support inbox', 45, [40]],
  ['deep', 'Write blog post on caching', 60, [85]],
  ['learning', 'Course: SQL window functions', 60, [75]],
  ['admin', 'Plan next sprint', 60, [55]],
  ['health', 'Physio exercises', 30, [30]],
  ['deep', 'Design onboarding flow', 90, [90, 35]],
  ['admin', 'Update team wiki', 30, [30]],
  ['learning', "Read 'Shape Up' chapters 3–4", 40, [45]],
  ['deep', 'Review architecture RFC', 45, [60]],
];

/** Local start minute of the work slots used on past weekdays. */
const SLOTS = [parseTime('09:50'), parseTime('13:30'), parseTime('16:00')];

export async function seed(prisma: PrismaClient, now = new Date()): Promise<void> {
  await prisma.user.deleteMany({ where: { email: { in: DEMO_EMAILS } } });
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  await seedMaya(prisma, passwordHash, now);
  await seedSam(prisma, passwordHash, now);
}

async function seedMaya(prisma: PrismaClient, passwordHash: string, now: Date) {
  const zone = 'Asia/Kuala_Lumpur';
  const today = todayIn(zone, now);
  const user = await prisma.user.create({
    data: {
      email: 'maya@dayblock.app',
      passwordHash,
      displayName: 'Maya Chen',
      timezone: zone,
      dayStartMinute: parseTime('09:00'),
      dayEndMinute: parseTime('17:30'),
      bufferMinutes: 5,
      minChunkMinutes: 25,
      maxBlockMinutes: 90,
    },
  });
  const areas = {} as Record<AreaKey, string>;
  for (const [key, area] of Object.entries(AREAS) as Array<[AreaKey, (typeof AREAS)[AreaKey]]>) {
    areas[key] = (await prisma.area.create({ data: { userId: user.id, ...area } })).id;
  }
  const at = (date: string, minute: number) =>
    DateTime.fromISO(date, { zone }).plus({ minutes: minute }).toJSDate();

  // Past weekdays, oldest first, for the last two weeks.
  const pastDays: string[] = [];
  for (let offset = -14; offset <= -1; offset += 1) {
    const day = addDays(today, offset);
    if (weekdayOf(day) <= 5) pastDays.push(day);
  }

  const event = (day: string, start: string, end: string, title: string) =>
    prisma.block.create({
      data: {
        userId: user.id,
        day: dateToDb(day),
        startMinute: parseTime(start),
        endMinute: parseTime(end),
        kind: 'EVENT',
        title,
        pinned: true,
      },
    });

  for (const day of pastDays) await event(day, '09:30', '09:45', 'Team stand-up');

  // Lay finished work across the past weekdays, newest first, three slots a day. The last weekday
  // is left for its own blocks below.
  const workDays = pastDays.slice(0, -1).reverse();
  let slot = 0;
  for (const [area, title, estimate, actuals] of FINISHED) {
    const task = await prisma.task.create({
      data: {
        userId: user.id,
        areaId: areas[area],
        title,
        estimateMinutes: estimate,
        priority: 'NORMAL',
        createdAt: at(pastDays[0]!, parseTime('08:00')),
      },
    });
    let finishedAt = new Date(0);
    for (const actual of actuals) {
      const day = workDays[Math.floor(slot / SLOTS.length) % workDays.length]!;
      const start = SLOTS[slot % SLOTS.length]!;
      const planned = Math.min(90, Math.ceil(estimate / actuals.length / 5) * 5);
      finishedAt = at(day, start + actual);
      await prisma.block.create({
        data: {
          userId: user.id,
          day: dateToDb(day),
          startMinute: start,
          endMinute: start + planned,
          kind: 'TASK',
          taskId: task.id,
          status: 'DONE',
          source: slot % 2 === 0 ? 'AUTO' : 'MANUAL',
          startedAt: at(day, start),
          finishedAt,
          actualMinutes: actual,
        },
      });
      slot += 1;
    }
    await prisma.task.update({
      where: { id: task.id },
      data: { status: 'DONE', closedAt: finishedAt },
    });
  }

  // Open tasks.
  const open = async (
    area: AreaKey | null,
    title: string,
    estimateMinutes: number,
    extra: { priority?: 'HIGH' | 'NORMAL' | 'LOW'; due?: number; notes?: string } = {},
  ) =>
    prisma.task.create({
      data: {
        userId: user.id,
        areaId: area ? areas[area] : null,
        title,
        estimateMinutes,
        priority: extra.priority ?? 'NORMAL',
        dueDate: extra.due === undefined ? null : dateToDb(addDays(today, extra.due)),
        notes: extra.notes ?? '',
        createdAt: at(addDays(today, -3), parseTime('08:30')),
      },
    });
  const investor = await open('deep', 'Prepare investor update', 120, {
    priority: 'HIGH',
    due: 1,
    notes: 'Metrics slide, hiring plan, asks. Send to Priya for review first.',
  });
  const flaky = await open('deep', 'Fix flaky checkout test', 45);
  const emails = await open('admin', 'Reply to partner emails', 30, { due: 0 });
  await open('learning', 'Learn: PostgreSQL exclusion constraints', 60);
  const physio = await open('health', 'Physio exercises', 30, {
    notes: 'Shoulder routine, 3 sets.',
  });
  await open('home', 'Plan weekend trip to Melaka', 45, { priority: 'LOW' });
  await open('admin', 'Renew passport application', 40, { priority: 'HIGH', due: 5 });
  await open('deep', 'Write API docs for webhooks', 90, { due: 7 });
  await open(null, 'Sketch ideas for side project', 60, { priority: 'LOW' });

  // Yesterday (or the last weekday): progress on the investor update, a skipped and a missed block.
  const lastDay = pastDays[pastDays.length - 1]!;
  const block = (
    day: string,
    start: string,
    end: string,
    taskId: string,
    data: Record<string, unknown> = {},
  ) =>
    prisma.block.create({
      data: {
        userId: user.id,
        day: dateToDb(day),
        startMinute: parseTime(start),
        endMinute: parseTime(end),
        kind: 'TASK',
        taskId,
        ...data,
      },
    });
  await block(lastDay, '11:30', '12:30', investor.id, {
    status: 'DONE',
    source: 'AUTO',
    startedAt: at(lastDay, parseTime('11:35')),
    finishedAt: at(lastDay, parseTime('12:40')),
    actualMinutes: 65,
  });
  await block(lastDay, '14:45', '15:15', physio.id, { status: 'SKIPPED' });
  await block(lastDay, '17:00', '17:30', flaky.id); // never started: shows as missed

  // Today: meetings, lunch and a morning plan; the afternoon is left for "Plan my day".
  await event(today, '09:30', '09:45', 'Team stand-up');
  await event(today, '15:00', '15:30', '1:1 with Priya');
  await prisma.block.create({
    data: {
      userId: user.id,
      day: dateToDb(today),
      startMinute: parseTime('12:30'),
      endMinute: parseTime('13:15'),
      kind: 'BREAK',
      title: 'Lunch',
      pinned: true,
    },
  });
  await block(today, '09:00', '09:25', emails.id);
  await block(today, '09:50', '11:20', investor.id, { source: 'AUTO' });
  await block(today, '11:25', '12:25', flaky.id, { source: 'AUTO' });

  // Tomorrow.
  const tomorrow = addDays(today, 1);
  await event(tomorrow, '09:30', '09:45', 'Team stand-up');
  await event(tomorrow, '16:00', '17:00', 'Dentist');
}

async function seedSam(prisma: PrismaClient, passwordHash: string, now: Date) {
  const zone = 'Europe/London';
  const today = todayIn(zone, now);
  const user = await prisma.user.create({
    data: {
      email: 'sam@dayblock.app',
      passwordHash,
      displayName: 'Sam Okafor',
      timezone: zone,
      dayStartMinute: parseTime('08:30'),
      dayEndMinute: parseTime('16:30'),
      bufferMinutes: 10,
      minChunkMinutes: 30,
      maxBlockMinutes: 60,
    },
  });
  const study = await prisma.area.create({
    data: { userId: user.id, name: 'Study', color: 'blue' },
  });
  const fitness = await prisma.area.create({
    data: { userId: user.id, name: 'Fitness', color: 'rose' },
  });
  const tasks: Array<[string, string, number, number | null]> = [
    [study.id, 'Statistics problem set 4', 120, 2],
    [study.id, 'Revise lecture notes: regression', 60, null],
    [fitness.id, '5 km run', 40, null],
    [study.id, 'Group project: write methods section', 90, 4],
  ];
  for (const [areaId, title, estimateMinutes, due] of tasks) {
    await prisma.task.create({
      data: {
        userId: user.id,
        areaId,
        title,
        estimateMinutes,
        dueDate: due === null ? null : dateToDb(addDays(today, due)),
      },
    });
  }
  await prisma.block.create({
    data: {
      userId: user.id,
      day: dateToDb(today),
      startMinute: parseTime('11:00'),
      endMinute: parseTime('12:00'),
      kind: 'EVENT',
      title: 'Lecture: Econometrics',
      pinned: true,
    },
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env first.');
    process.exit(1);
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  seed(prisma)
    .then(() => console.info(`Seeded ${DEMO_EMAILS.join(' and ')} (password: ${DEMO_PASSWORD}).`))
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
