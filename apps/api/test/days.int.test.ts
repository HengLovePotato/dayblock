import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createArea,
  createBlock,
  createTask,
  createTestApp,
  finishedTask,
  resetDatabase,
  signUp,
  sql,
  TestClock,
  TODAY,
  TOMORROW,
  YESTERDAY,
  type TestUser,
} from './helpers.js';

type Proposal = { taskId: string; start: string; end: string; minutes: number; title: string };

describe('days: view, plan, reflow and review', () => {
  let app: INestApplication<App>;
  const clock = new TestClock();
  let user: TestUser;

  beforeAll(async () => {
    app = await createTestApp(clock);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    clock.set(`${TODAY}T07:00:00Z`); // before the 09:00–17:00 working day (UTC user)
    await resetDatabase();
    user = await signUp(app);
  });

  describe('GET /days/:date', () => {
    it('shows blocks, free gaps and totals, flagging missed blocks', async () => {
      const task = await createTask(user, { estimateMinutes: 60 });
      await createBlock(user, { kind: 'TASK', taskId: task.id, start: '09:00', end: '10:00' });
      await createBlock(user, { kind: 'EVENT', title: 'Call', start: '13:00', end: '14:00' });
      clock.set(`${TODAY}T11:02:00Z`);
      const res = await user.get(`/api/days/${TODAY}`).expect(200);
      expect(res.body).toMatchObject({
        date: TODAY,
        today: TODAY,
        isToday: true,
        isPast: false,
        now: '11:02',
        window: { start: '09:00', end: '17:00', minutes: 480 },
        summary: {
          plannedFocusMinutes: 60,
          doneFocusMinutes: 0,
          otherMinutes: 60,
          freeMinutes: 295,
        },
        activeBlockId: null,
      });
      expect(res.body.blocks.map((b: { displayStatus: string }) => b.displayStatus)).toEqual([
        'MISSED',
        'PLANNED',
      ]);
      expect(res.body.freeGaps).toEqual([
        { start: '11:05', end: '13:00', minutes: 115 },
        { start: '14:00', end: '17:00', minutes: 180 },
      ]);
    });

    it('works in the user time zone and rejects bad dates', async () => {
      await user.patch('/api/auth/me', { timezone: 'Pacific/Auckland' }).expect(200);
      const res = await user.get(`/api/days/${TODAY}`).expect(200);
      expect(res.body).toMatchObject({ today: TODAY, now: '20:00' });
      clock.set(`${TODAY}T12:00:00Z`); // already 01:00 tomorrow in Auckland
      const later = await user.get(`/api/days/${TODAY}`).expect(200);
      expect(later.body).toMatchObject({ today: TOMORROW, isPast: true, freeGaps: [] });
      const bad = await user.get('/api/days/2027-02-30').expect(422);
      expect(bad.body.error.code).toBe('INVALID_DATE');
    });
  });

  describe('Plan my day', () => {
    it('previews without writing, then applies the same plan', async () => {
      await createBlock(user, { kind: 'EVENT', title: 'Stand-up', start: '09:30', end: '09:45' });
      const high = await createTask(user, {
        title: 'Urgent',
        estimateMinutes: 45,
        priority: 'HIGH',
      });
      const soon = await createTask(user, {
        title: 'Due soon',
        estimateMinutes: 30,
        dueDate: TOMORROW,
      });
      const later = await createTask(user, {
        title: 'Someday',
        estimateMinutes: 30,
        priority: 'LOW',
      });

      const preview = await user.post(`/api/days/${TODAY}/plan`, {}).expect(200);
      expect(preview.body.applied).toBe(false);
      expect(preview.body.proposals.map((p: Proposal) => [p.title, p.start, p.end])).toEqual([
        ['Due soon', '09:00', '09:30'],
        ['Urgent', '09:45', '10:30'],
        ['Someday', '10:30', '11:00'],
      ]);
      expect(preview.body.blocks).toEqual([]);
      expect(await sql(`SELECT id FROM blocks WHERE kind = 'TASK'`)).toHaveLength(0);

      const applied = await user.post(`/api/days/${TODAY}/plan`, { apply: true }).expect(200);
      expect(applied.body.proposals).toEqual(preview.body.proposals);
      expect(
        applied.body.blocks.filter((b: { source: string }) => b.source === 'AUTO'),
      ).toHaveLength(3);
      const tasks = (await user.get('/api/tasks').expect(200)).body as Array<{
        id: string;
        neededMinutes: number;
      }>;
      expect(tasks.every((t) => t.neededMinutes === 0)).toBe(true);
      expect([high.id, soon.id, later.id].sort()).toEqual(tasks.map((t) => t.id).sort());

      // Planning again finds nothing left to place.
      const again = await user.post(`/api/days/${TODAY}/plan`, { apply: true }).expect(200);
      expect(again.body.proposals).toEqual([]);
    });

    it('plans today from now, rounded up, with the buffer', async () => {
      await user.patch('/api/auth/me', { bufferMinutes: 10 }).expect(200);
      await createTask(user, { estimateMinutes: 30 });
      await createBlock(user, { kind: 'EVENT', title: 'Call', start: '13:00', end: '13:30' });
      clock.set(`${TODAY}T12:21:00Z`);
      const res = await user.post(`/api/days/${TODAY}/plan`, {}).expect(200);
      expect(res.body.window).toMatchObject({ start: '12:25' });
      // 12:25–12:50 is 25 minutes before the 10-minute buffer: too short for 30, so after the call.
      expect(res.body.proposals[0]).toMatchObject({ start: '13:40', end: '14:10' });
    });

    it('splits long work, reports what does not fit and can plan selected tasks only', async () => {
      await user.patch('/api/auth/me', { dayStart: '09:00', dayEnd: '12:00' }).expect(200);
      const big = await createTask(user, { title: 'Big', estimateMinutes: 150, priority: 'HIGH' });
      const other = await createTask(user, { title: 'Other', estimateMinutes: 60 });
      const res = await user.post(`/api/days/${TOMORROW}/plan`, {}).expect(200);
      expect(res.body.proposals.map((p: Proposal) => [p.title, p.start, p.end])).toEqual([
        ['Big', '09:00', '10:30'],
        ['Big', '10:30', '11:30'],
        ['Other', '11:30', '12:00'],
      ]);
      expect(res.body.unplaced).toEqual([
        {
          taskId: other.id,
          title: 'Other',
          neededMinutes: 60,
          placedMinutes: 30,
          reason: 'PARTLY_PLACED',
        },
      ]);

      const whole = await user
        .post(`/api/days/${TOMORROW}/plan`, { allowSplit: false, taskIds: [other.id] })
        .expect(200);
      expect(whole.body.proposals.map((p: Proposal) => [p.title, p.start, p.end])).toEqual([
        ['Other', '09:00', '10:00'],
      ]);
      expect(whole.body.proposals.some((p: Proposal) => p.taskId === big.id)).toBe(false);
    });

    it('uses learned estimates', async () => {
      for (const actual of [90, 90, 90]) await finishedTask(user, 60, [actual]);
      await createTask(user, { title: 'New work', estimateMinutes: 60 });
      const res = await user.post(`/api/days/${TOMORROW}/plan`, {}).expect(200);
      expect(res.body.proposals).toEqual([
        expect.objectContaining({ title: 'New work', start: '09:00', end: '10:30', minutes: 90 }),
      ]);
    });

    it('refuses past days', async () => {
      const res = await user.post(`/api/days/${YESTERDAY}/plan`, {}).expect(422);
      expect(res.body.error.code).toBe('DAY_IN_PAST');
    });

    it('does not double-book when two plans are applied at once', async () => {
      for (let i = 0; i < 4; i += 1) await createTask(user, { estimateMinutes: 45 });
      const results = await Promise.all([
        user.post(`/api/days/${TODAY}/plan`, { apply: true }),
        user.post(`/api/days/${TODAY}/plan`, { apply: true }),
      ]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      const placed = results.map((r) => r.body.proposals.length).sort();
      expect(placed).toEqual([0, 4]);
      expect(await sql(`SELECT id FROM blocks WHERE source = 'AUTO'`)).toHaveLength(4);
    });
  });

  describe('reflow', () => {
    async function morning() {
      const a = await createTask(user, { title: 'A' });
      const b = await createTask(user, { title: 'B' });
      const c = await createTask(user, { title: 'C' });
      return {
        a: await createBlock(user, { kind: 'TASK', taskId: a.id, start: '09:00', end: '10:00' }),
        call: await createBlock(user, {
          kind: 'EVENT',
          title: 'Call',
          start: '11:00',
          end: '11:30',
        }),
        b: await createBlock(user, { kind: 'TASK', taskId: b.id, start: '11:30', end: '12:30' }),
        lunch: await createBlock(user, {
          kind: 'BREAK',
          title: 'Lunch',
          start: '12:30',
          end: '13:00',
          pinned: true,
        }),
        c: await createBlock(user, { kind: 'TASK', taskId: c.id, start: '15:00', end: '16:30' }),
      };
    }

    it('pushes missed work forward around events and pinned blocks', async () => {
      const blocks = await morning();
      clock.set(`${TODAY}T10:12:00Z`);
      const preview = await user.post(`/api/days/${TODAY}/reflow`, {}).expect(200);
      expect(preview.body).toMatchObject({ from: '10:15', applied: false, unchanged: 1 });
      expect(
        preview.body.moves.map((m: { title: string; to: { start: string } }) => [
          m.title,
          m.to.start,
        ]),
      ).toEqual([
        ['A', '11:30'], // after the call, ending exactly when lunch starts
        ['B', '13:00'], // after the pinned lunch
      ]);
      const applied = await user.post(`/api/days/${TODAY}/reflow`, { apply: true }).expect(200);
      const byId = new Map(
        applied.body.blocks.map((b: { id: string; start: string }) => [b.id, b.start]),
      );
      expect(byId.get(blocks.a.id)).toBe('11:30');
      expect(byId.get(blocks.b.id)).toBe('13:00');
      expect(byId.get(blocks.call.id)).toBe('11:00');
      expect(byId.get(blocks.lunch.id)).toBe('12:30');
      expect(byId.get(blocks.c.id)).toBe('15:00');
    });

    it('bumps blocks that no longer fit and marks them skipped', async () => {
      const blocks = await morning();
      clock.set(`${TODAY}T14:12:00Z`);
      const res = await user.post(`/api/days/${TODAY}/reflow`, { apply: true }).expect(200);
      // From 14:15: A → 14:15, B → 15:15, C (90 min) no longer fits before 17:00.
      expect(
        res.body.moves.map((m: { title: string; to: { start: string } }) => [m.title, m.to.start]),
      ).toEqual([
        ['A', '14:15'],
        ['B', '15:15'],
      ]);
      expect(res.body.bumped).toEqual([
        { blockId: blocks.c.id, title: 'C', start: '15:00', end: '16:30' },
      ]);
      const day = await user.get(`/api/days/${TODAY}`).expect(200);
      const c = day.body.blocks.find((b: { id: string }) => b.id === blocks.c.id);
      expect(c.status).toBe('SKIPPED');
    });

    it('treats a running block as an anchor stretched to now', async () => {
      const task = await createTask(user);
      const next = await createTask(user, { title: 'Next' });
      const running = await createBlock(user, {
        kind: 'TASK',
        taskId: task.id,
        start: '09:00',
        end: '10:00',
      });
      await createBlock(user, { kind: 'TASK', taskId: next.id, start: '10:00', end: '11:00' });
      clock.set(`${TODAY}T09:00:00Z`);
      await user.post(`/api/blocks/${running.id}/start`).expect(200);
      clock.set(`${TODAY}T10:20:00Z`);
      const res = await user.post(`/api/days/${TODAY}/reflow`, {}).expect(200);
      expect(res.body.moves).toEqual([
        expect.objectContaining({
          title: 'Next',
          to: { start: '10:20', end: '11:20', minutes: 60 },
        }),
      ]);
    });

    it('needs a start time for future days and refuses past days or past times', async () => {
      const future = await user.post(`/api/days/${TOMORROW}/reflow`, {}).expect(422);
      expect(future.body.error.code).toBe('FROM_REQUIRED');
      await user.post(`/api/days/${TOMORROW}/reflow`, { from: '10:00' }).expect(200);
      const past = await user.post(`/api/days/${YESTERDAY}/reflow`, { from: '10:00' }).expect(422);
      expect(past.body.error.code).toBe('DAY_IN_PAST');
      const early = await user.post(`/api/days/${TODAY}/reflow`, { from: '06:00' }).expect(422);
      expect(early.body.error.code).toBe('INVALID_TIME');
    });
  });

  describe('review and insights', () => {
    it('reviews a day: follow-through, areas, estimates and carry-over', async () => {
      const deep = await createArea(user, 'Deep', 'violet');
      clock.set(`${YESTERDAY}T08:00:00Z`);
      const report = await createTask(user, {
        title: 'Report',
        estimateMinutes: 60,
        areaId: deep.id,
      });
      const slides = await createTask(user, {
        title: 'Slides',
        estimateMinutes: 120,
        areaId: deep.id,
      });
      const email = await createTask(user, { title: 'Email', estimateMinutes: 30 });
      const r = await createBlock(user, {
        kind: 'TASK',
        taskId: report.id,
        start: '09:00',
        end: '10:00',
        date: YESTERDAY,
      });
      const s = await createBlock(user, {
        kind: 'TASK',
        taskId: slides.id,
        start: '10:00',
        end: '11:00',
        date: YESTERDAY,
      });
      const e = await createBlock(user, {
        kind: 'TASK',
        taskId: email.id,
        start: '11:00',
        end: '11:30',
        date: YESTERDAY,
      });
      await createBlock(user, {
        kind: 'TASK',
        taskId: slides.id,
        start: '15:00',
        end: '16:00',
        date: YESTERDAY,
      });
      clock.set(`${YESTERDAY}T12:00:00Z`);
      await user
        .post(`/api/blocks/${r.id}/finish`, { actualMinutes: 80, taskDone: true })
        .expect(200);
      await user.post(`/api/blocks/${s.id}/finish`, { actualMinutes: 60 }).expect(200);
      await user.post(`/api/blocks/${e.id}/skip`).expect(200);

      clock.set(`${TODAY}T08:00:00Z`);
      const res = await user.get(`/api/days/${YESTERDAY}/review`).expect(200);
      expect(res.body).toMatchObject({
        date: YESTERDAY,
        plannedFocusMinutes: 180,
        doneFocusMinutes: 140,
        blocks: { total: 4, done: 2, skipped: 1, missed: 1, open: 0 },
        followThroughPercent: 50,
        byArea: [{ area: { name: 'Deep' }, minutes: 140 }],
        estimates: [
          { title: 'Report', estimateMinutes: 60, actualMinutes: 80, ratio: 1.33, verdict: 'OVER' },
        ],
      });
      expect(res.body.carryOver).toEqual([
        { taskId: slides.id, title: 'Slides', neededMinutes: 60 },
        { taskId: email.id, title: 'Email', neededMinutes: 30 },
      ]);
    });

    it('summarises a week by area and compares with last week', async () => {
      const deep = await createArea(user, 'Deep');
      await finishedTask(user, 60, [50], { areaId: deep.id }, '2027-03-08');
      await finishedTask(user, 30, [35], {}, '2027-03-09');
      await finishedTask(user, 30, [20], {}, '2027-03-02');
      const res = await user.get(`/api/insights/week?date=${TODAY}`).expect(200);
      expect(res.body).toMatchObject({
        start: '2027-03-08',
        end: '2027-03-14',
        totals: { plannedFocusMinutes: 60, doneFocusMinutes: 85 },
        previousWeek: { doneFocusMinutes: 20 },
      });
      expect(res.body.days).toHaveLength(7);
      expect(res.body.days[0]).toMatchObject({
        date: '2027-03-08',
        doneFocusMinutes: 50,
        byArea: [{ areaId: deep.id, minutes: 50 }],
      });
      expect(res.body.areas).toEqual([expect.objectContaining({ name: 'Deep' })]);
      // finishedTask completes tasks at the test clock's "now" (today), so 3 count this week.
      expect(res.body.totals.tasksCompleted).toBe(3);
    });

    it('reports calibration per area with recent samples', async () => {
      const deep = await createArea(user, 'Deep');
      await createArea(user, 'Empty');
      for (const actual of [80, 90, 75])
        await finishedTask(user, 60, [actual], { areaId: deep.id });
      const res = await user.get('/api/insights/calibration').expect(200);
      expect(res.body.overall).toMatchObject({ factor: 1.33, samples: 3, confident: true });
      expect(res.body.minimumSamples).toBe(3);
      const [deepRow, emptyRow] = res.body.areas;
      expect(deepRow).toMatchObject({
        area: { name: 'Deep' },
        factor: 1.33,
        samples: 3,
        source: 'AREA',
        effectiveFactor: 1.33,
      });
      expect(deepRow.recent).toHaveLength(3);
      expect(emptyRow).toMatchObject({ samples: 0, source: 'OVERALL', effectiveFactor: 1.33 });
    });
  });
});
