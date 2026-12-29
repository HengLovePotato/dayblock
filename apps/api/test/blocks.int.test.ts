import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createBlock,
  createTask,
  createTestApp,
  resetDatabase,
  signUp,
  sql,
  TestClock,
  TODAY,
  TOMORROW,
  YESTERDAY,
  type TestUser,
} from './helpers.js';

describe('blocks', () => {
  let app: INestApplication<App>;
  const clock = new TestClock();
  let user: TestUser;
  let taskId: string;

  beforeAll(async () => {
    app = await createTestApp(clock);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    clock.set(`${TODAY}T10:00:00Z`);
    await resetDatabase();
    user = await signUp(app);
    taskId = (await createTask(user, { title: 'Write report', estimateMinutes: 90 })).id;
  });

  describe('placing blocks', () => {
    it('creates task, event and break blocks', async () => {
      const task = await createBlock(user, { kind: 'TASK', taskId, start: '09:00', end: '10:30' });
      expect(task).toMatchObject({
        kind: 'TASK',
        title: 'Write report',
        start: '09:00',
        end: '10:30',
        durationMinutes: 90,
        status: 'PLANNED',
        displayStatus: 'PLANNED',
        source: 'MANUAL',
        pinned: false,
      });
      const event = await createBlock(user, {
        kind: 'EVENT',
        title: 'Stand-up',
        start: '10:30',
        end: '10:45',
      });
      expect(event).toMatchObject({ pinned: true, actions: ['skip'] });
      const lunch = await createBlock(user, {
        kind: 'BREAK',
        title: 'Lunch',
        start: '12:00',
        end: '13:00',
        pinned: true,
      });
      expect(lunch).toMatchObject({ kind: 'BREAK', pinned: true });
    });

    it('refuses overlaps and names the block in the way', async () => {
      const event = await createBlock(user, {
        kind: 'EVENT',
        title: 'Client call',
        start: '11:00',
        end: '12:00',
      });
      const res = await user
        .post('/api/blocks', { date: TODAY, kind: 'TASK', taskId, start: '11:30', end: '12:30' })
        .expect(409);
      expect(res.body.error).toMatchObject({
        code: 'OVERLAP',
        message: 'That overlaps "Client call" (11:00–12:00).',
        details: { blockId: event.id, start: '11:00', end: '12:00' },
      });
      // Touching is fine, and other days are independent.
      await createBlock(user, { kind: 'TASK', taskId, start: '12:00', end: '12:30' });
      await createBlock(user, {
        kind: 'TASK',
        taskId,
        start: '11:30',
        end: '12:30',
        date: TOMORROW,
      });
    });

    it('lets skipped blocks be overlapped', async () => {
      const block = await createBlock(user, { kind: 'TASK', taskId, start: '13:00', end: '14:00' });
      await user.post(`/api/blocks/${block.id}/skip`).expect(200);
      await createBlock(user, { kind: 'EVENT', title: 'Dentist', start: '13:30', end: '14:30' });
      const restore = await user.post(`/api/blocks/${block.id}/restore`).expect(409);
      expect(restore.body.error.code).toBe('OVERLAP');
    });

    it('validates times, kinds and titles', async () => {
      const base = { date: TODAY, kind: 'EVENT', title: 'X' };
      const bad = [
        { ...base, start: '9:00', end: '10:00' },
        { ...base, start: '10:00', end: '24:30' },
        { ...base, date: '2027-3-10', start: '10:00', end: '11:00' },
        { ...base, kind: 'MEETING', start: '10:00', end: '11:00' },
        { date: TODAY, kind: 'EVENT', start: '10:00', end: '11:00' },
        { date: TODAY, kind: 'TASK', start: '10:00', end: '11:00' },
      ];
      for (const body of bad) await user.post('/api/blocks', body).expect(422);
      const range = await user
        .post('/api/blocks', { ...base, start: '10:00', end: '10:03' })
        .expect(422);
      expect(range.body.error.code).toBe('INVALID_TIME_RANGE');
      const titled = await user
        .post('/api/blocks', {
          date: TODAY,
          kind: 'TASK',
          taskId,
          title: 'X',
          start: '10:00',
          end: '11:00',
        })
        .expect(422);
      expect(titled.body.error.details.fields[0].field).toBe('title');
      // 24:00 is a valid end of day.
      await createBlock(user, { kind: 'BREAK', title: 'Sleep', start: '23:00', end: '24:00' });
    });

    it('refuses task blocks for closed or foreign tasks', async () => {
      await user.post(`/api/tasks/${taskId}/drop`).expect(200);
      const closed = await user
        .post('/api/blocks', { date: TODAY, kind: 'TASK', taskId, start: '10:00', end: '11:00' })
        .expect(409);
      expect(closed.body.error.code).toBe('TASK_CLOSED');
      const other = await signUp(app);
      const theirs = await createTask(other);
      await user
        .post('/api/blocks', {
          date: TODAY,
          kind: 'TASK',
          taskId: theirs.id,
          start: '10:00',
          end: '11:00',
        })
        .expect(404);
    });

    it('moves and resizes blocks, checking for overlaps', async () => {
      const a = await createBlock(user, { kind: 'TASK', taskId, start: '09:00', end: '10:00' });
      await createBlock(user, { kind: 'EVENT', title: 'Call', start: '11:00', end: '11:30' });
      const moved = await user
        .patch(`/api/blocks/${a.id}`, { start: '13:00', end: '14:30' })
        .expect(200);
      expect(moved.body).toMatchObject({ start: '13:00', end: '14:30', durationMinutes: 90 });
      const clash = await user.patch(`/api/blocks/${a.id}`, { start: '10:45' }).expect(409);
      expect(clash.body.error.code).toBe('OVERLAP');
      const nextDay = await user
        .patch(`/api/blocks/${a.id}`, { date: TOMORROW, pinned: true })
        .expect(200);
      expect(nextDay.body).toMatchObject({ date: TOMORROW, pinned: true });
      const renamed = await user.patch(`/api/blocks/${a.id}`, { title: 'Nope' }).expect(422);
      expect(renamed.body.error.code).toBe('VALIDATION_FAILED');
    });

    it("hides other users' blocks", async () => {
      const block = await createBlock(user, { kind: 'TASK', taskId, start: '09:00', end: '10:00' });
      const other = await signUp(app);
      await other.patch(`/api/blocks/${block.id}`, { start: '08:00' }).expect(404);
      await other.post(`/api/blocks/${block.id}/start`).expect(404);
      await other.del(`/api/blocks/${block.id}`).expect(404);
      // Their own day can use the same time.
      const theirTask = await createTask(other);
      await createBlock(other, {
        kind: 'TASK',
        taskId: theirTask.id,
        start: '09:00',
        end: '10:00',
      });
    });

    it('lets only one of several simultaneous bookings of a slot win', async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          user.post('/api/blocks', {
            date: TODAY,
            kind: 'EVENT',
            title: `Call ${i}`,
            start: `14:${String(i * 5).padStart(2, '0')}`,
            end: '15:30',
          }),
        ),
      );
      const statuses = results.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 201)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(7);
      const rows = await sql(`SELECT id FROM blocks WHERE user_id = $1 AND kind = 'EVENT'`, [
        user.id,
      ]);
      expect(rows).toHaveLength(1);
    });
  });

  describe('timer', () => {
    it('starts, runs and finishes with the elapsed minutes', async () => {
      const block = await createBlock(user, { kind: 'TASK', taskId, start: '10:00', end: '11:00' });
      expect(block).toMatchObject({ actions: ['start', 'finish', 'skip'] });
      const started = await user.post(`/api/blocks/${block.id}/start`).expect(200);
      expect(started.body).toMatchObject({
        status: 'ACTIVE',
        startedAt: `${TODAY}T10:00:00.000Z`,
        actions: ['finish', 'stop'],
      });
      expect((await user.get(`/api/days/${TODAY}`).expect(200)).body.activeBlockId).toBe(block.id);

      clock.advance(72);
      const finished = await user.post(`/api/blocks/${block.id}/finish`).expect(200);
      expect(finished.body).toMatchObject({
        status: 'DONE',
        actualMinutes: 72,
        finishedAt: `${TODAY}T11:12:00.000Z`,
        actions: ['reopen'],
      });
      const task = await user.get(`/api/tasks/${taskId}`).expect(200);
      expect(task.body).toMatchObject({ loggedMinutes: 72, status: 'OPEN' });
    });

    it('allows one running block at a time', async () => {
      const other = await createTask(user);
      const a = await createBlock(user, { kind: 'TASK', taskId, start: '10:00', end: '11:00' });
      const b = await createBlock(user, {
        kind: 'TASK',
        taskId: other.id,
        start: '11:00',
        end: '12:00',
      });
      await user.post(`/api/blocks/${a.id}/start`).expect(200);
      const res = await user.post(`/api/blocks/${b.id}/start`).expect(409);
      expect(res.body.error).toMatchObject({ code: 'ALREADY_ACTIVE', details: { blockId: a.id } });
      await user.post(`/api/blocks/${a.id}/stop`).expect(200);
      await user.post(`/api/blocks/${b.id}/start`).expect(200);
    });

    it('starts only one block when two starts race', async () => {
      const other = await createTask(user);
      const a = await createBlock(user, { kind: 'TASK', taskId, start: '10:00', end: '11:00' });
      const b = await createBlock(user, {
        kind: 'TASK',
        taskId: other.id,
        start: '11:00',
        end: '12:00',
      });
      const results = await Promise.all([
        user.post(`/api/blocks/${a.id}/start`),
        user.post(`/api/blocks/${b.id}/start`),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await sql(`SELECT id FROM blocks WHERE status = 'ACTIVE'`)).toHaveLength(1);
    });

    it("only starts today's blocks of open tasks", async () => {
      const tomorrow = await createBlock(user, {
        kind: 'TASK',
        taskId,
        start: '10:00',
        end: '11:00',
        date: TOMORROW,
      });
      const res = await user.post(`/api/blocks/${tomorrow.id}/start`).expect(409);
      expect(res.body.error.code).toBe('NOT_TODAY');
      expect(tomorrow).toMatchObject({ actions: ['skip'] });
      const event = await createBlock(user, {
        kind: 'EVENT',
        title: 'Call',
        start: '15:00',
        end: '16:00',
      });
      const ev = await user.post(`/api/blocks/${event.id}/start`).expect(409);
      expect(ev.body.error.code).toBe('INVALID_TRANSITION');
    });

    it('logs a planned block afterwards with its planned length or a given time', async () => {
      const past = await createBlock(user, {
        kind: 'TASK',
        taskId,
        start: '13:00',
        end: '13:45',
        date: YESTERDAY,
      });
      expect(past).toMatchObject({ displayStatus: 'MISSED' });
      const logged = await user.post(`/api/blocks/${past.id}/finish`).expect(200);
      expect(logged.body).toMatchObject({ status: 'DONE', actualMinutes: 45, startedAt: null });

      const another = await createBlock(user, {
        kind: 'TASK',
        taskId,
        start: '08:00',
        end: '09:00',
      });
      const custom = await user
        .post(`/api/blocks/${another.id}/finish`, { actualMinutes: 50 })
        .expect(200);
      expect(custom.body.actualMinutes).toBe(50);

      const future = await createBlock(user, {
        kind: 'TASK',
        taskId,
        start: '08:00',
        end: '09:00',
        date: TOMORROW,
      });
      const res = await user.post(`/api/blocks/${future.id}/finish`).expect(409);
      expect(res.body.error.code).toBe('NOT_TODAY');
    });

    it('finishing with taskDone completes the task and clears its later blocks', async () => {
      const now = await createBlock(user, { kind: 'TASK', taskId, start: '10:00', end: '11:00' });
      await createBlock(user, { kind: 'TASK', taskId, start: '14:00', end: '15:00' });
      await createBlock(user, {
        kind: 'TASK',
        taskId,
        start: '09:00',
        end: '10:00',
        date: TOMORROW,
      });
      await user.post(`/api/blocks/${now.id}/start`).expect(200);
      clock.advance(40);
      await user.post(`/api/blocks/${now.id}/finish`, { taskDone: true }).expect(200);
      const task = await user.get(`/api/tasks/${taskId}`).expect(200);
      expect(task.body).toMatchObject({ status: 'DONE', loggedMinutes: 40 });
      expect(task.body.blocks).toHaveLength(1);
    });

    it('reopens a finished block, removing its logged time', async () => {
      const block = await createBlock(user, { kind: 'TASK', taskId, start: '08:00', end: '09:00' });
      await user.post(`/api/blocks/${block.id}/finish`).expect(200);
      const reopened = await user.post(`/api/blocks/${block.id}/reopen`).expect(200);
      expect(reopened.body).toMatchObject({
        status: 'PLANNED',
        actualMinutes: null,
        finishedAt: null,
      });
      expect((await user.get(`/api/tasks/${taskId}`).expect(200)).body.loggedMinutes).toBe(0);
      await user.post(`/api/blocks/${block.id}/reopen`).expect(409);
    });

    it('keeps finished and running blocks in place', async () => {
      const block = await createBlock(user, { kind: 'TASK', taskId, start: '10:00', end: '11:00' });
      await user.post(`/api/blocks/${block.id}/start`).expect(200);
      const move = await user.patch(`/api/blocks/${block.id}`, { start: '10:30' }).expect(409);
      expect(move.body.error.code).toBe('INVALID_TRANSITION');
      // Extending a running block is fine.
      await user.patch(`/api/blocks/${block.id}`, { end: '11:30' }).expect(200);
      await user.del(`/api/blocks/${block.id}`).expect(409);
      await user.post(`/api/blocks/${block.id}/finish`).expect(200);
      await user.patch(`/api/blocks/${block.id}`, { end: '12:00' }).expect(409);
      const del = await user.del(`/api/blocks/${block.id}`).expect(409);
      expect(del.body.error.code).toBe('INVALID_TRANSITION');
    });

    it('deletes planned and skipped blocks', async () => {
      const block = await createBlock(user, {
        kind: 'BREAK',
        title: 'Walk',
        start: '15:00',
        end: '15:20',
      });
      await user.post(`/api/blocks/${block.id}/skip`).expect(200);
      await user.del(`/api/blocks/${block.id}`).expect(204);
      await user.del(`/api/blocks/${block.id}`).expect(404);
    });
  });
});
