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
  TestClock,
  TODAY,
  TOMORROW,
  type TestUser,
} from './helpers.js';

describe('areas and tasks', () => {
  let app: INestApplication<App>;
  const clock = new TestClock();
  let user: TestUser;

  beforeAll(async () => {
    app = await createTestApp(clock);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    clock.set('2027-03-10T08:00:00Z');
    await resetDatabase();
    user = await signUp(app);
  });

  describe('areas', () => {
    it('creates, lists, renames and recolours areas', async () => {
      const area = await createArea(user, 'Deep work', 'violet');
      await createTask(user, { areaId: area.id });
      const list = await user.get('/api/areas').expect(200);
      expect(list.body).toEqual([
        expect.objectContaining({
          name: 'Deep work',
          color: 'violet',
          openTasks: 1,
          archived: false,
        }),
      ]);
      const renamed = await user
        .patch(`/api/areas/${area.id}`, { name: 'Focus', color: 'teal' })
        .expect(200);
      expect(renamed.body).toMatchObject({ name: 'Focus', color: 'teal' });
    });

    it('keeps names unique per user, ignoring case', async () => {
      await createArea(user, 'Admin');
      const dup = await user.post('/api/areas', { name: 'ADMIN' }).expect(409);
      expect(dup.body.error.code).toBe('DUPLICATE');
      const other = await signUp(app);
      await other.post('/api/areas', { name: 'admin' }).expect(201);
    });

    it('validates colours against the palette', async () => {
      const res = await user.post('/api/areas', { name: 'X', color: 'chartreuse' }).expect(422);
      expect(res.body.error.details.fields[0].field).toBe('color');
    });

    it('archives areas so they cannot take new tasks', async () => {
      const area = await createArea(user, 'Old project');
      await user.patch(`/api/areas/${area.id}`, { archived: true }).expect(200);
      expect((await user.get('/api/areas').expect(200)).body).toEqual([]);
      expect((await user.get('/api/areas?includeArchived=true').expect(200)).body[0].archived).toBe(
        true,
      );
      const res = await user
        .post('/api/tasks', { title: 'New', estimateMinutes: 30, areaId: area.id })
        .expect(409);
      expect(res.body.error.code).toBe('AREA_ARCHIVED');
    });

    it('deletes an area but keeps its tasks', async () => {
      const area = await createArea(user);
      const task = await createTask(user, { areaId: area.id });
      await user.del(`/api/areas/${area.id}`).expect(204);
      const after = await user.get(`/api/tasks/${task.id}`).expect(200);
      expect(after.body.area).toBeNull();
    });

    it("hides other users' areas", async () => {
      const area = await createArea(user);
      const other = await signUp(app);
      await other.patch(`/api/areas/${area.id}`, { name: 'Mine' }).expect(404);
      await other.del(`/api/areas/${area.id}`).expect(404);
      await other
        .post('/api/tasks', { title: 'T', estimateMinutes: 30, areaId: area.id })
        .expect(404);
    });
  });

  describe('tasks', () => {
    it('creates a task with forecast and needed minutes', async () => {
      const res = await user
        .post('/api/tasks', {
          title: '  Write report ',
          estimateMinutes: 90,
          priority: 'HIGH',
          dueDate: TOMORROW,
          notes: 'Outline first.',
        })
        .expect(201);
      expect(res.body).toMatchObject({
        title: 'Write report',
        estimateMinutes: 90,
        priority: 'HIGH',
        dueDate: TOMORROW,
        status: 'OPEN',
        loggedMinutes: 0,
        scheduledMinutes: 0,
        forecastMinutes: 90,
        neededMinutes: 90,
        factor: { factor: 1, confident: false, source: 'DEFAULT' },
        blocks: [],
      });
    });

    it('validates input', async () => {
      const cases: Array<[Record<string, unknown>, string]> = [
        [{ title: '', estimateMinutes: 30 }, 'title'],
        [{ title: 'x', estimateMinutes: 3 }, 'estimateMinutes'],
        [{ title: 'x', estimateMinutes: 601 }, 'estimateMinutes'],
        [{ title: 'x', estimateMinutes: 30.5 }, 'estimateMinutes'],
        [{ title: 'x', estimateMinutes: 30, priority: 'URGENT' }, 'priority'],
        [{ title: 'x', estimateMinutes: 30, dueDate: '10/03/2027' }, 'dueDate'],
        [{ title: 'x', estimateMinutes: 30, areaId: 'nope' }, 'areaId'],
      ];
      for (const [body, field] of cases) {
        const res = await user.post('/api/tasks', body).expect(422);
        expect(res.body.error.details.fields[0].field).toBe(field);
      }
      const impossible = await user
        .post('/api/tasks', { title: 'x', estimateMinutes: 30, dueDate: '2027-02-30' })
        .expect(422);
      expect(impossible.body.error.code).toBe('INVALID_DATE');
    });

    it('updates fields and clears the due date and area with null', async () => {
      const area = await createArea(user);
      const task = await createTask(user, { areaId: area.id, dueDate: TOMORROW });
      const res = await user
        .patch(`/api/tasks/${task.id}`, { estimateMinutes: 45, dueDate: null, areaId: null })
        .expect(200);
      expect(res.body).toMatchObject({ estimateMinutes: 45, dueDate: null, area: null });
    });

    it('lists open tasks by default and filters by status, area and search', async () => {
      const area = await createArea(user);
      await createTask(user, { title: 'Alpha report', areaId: area.id });
      await createTask(user, { title: 'Beta' });
      const done = await createTask(user, { title: 'Gamma report' });
      await user.post(`/api/tasks/${done.id}/complete`).expect(200);

      const open = await user.get('/api/tasks').expect(200);
      expect(open.body.map((t: { title: string }) => t.title).sort()).toEqual([
        'Alpha report',
        'Beta',
      ]);
      expect((await user.get('/api/tasks?status=DONE').expect(200)).body).toHaveLength(1);
      expect((await user.get('/api/tasks?status=ALL').expect(200)).body).toHaveLength(3);
      expect((await user.get(`/api/tasks?areaId=${area.id}`).expect(200)).body).toHaveLength(1);
      expect((await user.get('/api/tasks?status=ALL&q=REPORT').expect(200)).body).toHaveLength(2);
      await user.get('/api/tasks?status=SOON').expect(422);
    });

    it('subtracts scheduled and logged time from what is still needed', async () => {
      const task = await createTask(user, { estimateMinutes: 120 });
      const block = await createBlock(user, {
        kind: 'TASK',
        taskId: task.id,
        start: '09:00',
        end: '10:00',
      });
      let res = await user.get(`/api/tasks/${task.id}`).expect(200);
      expect(res.body).toMatchObject({ scheduledMinutes: 60, neededMinutes: 60 });
      expect(res.body.blocks).toHaveLength(1);

      await user.post(`/api/blocks/${block.id}/finish`, { actualMinutes: 70 }).expect(200);
      res = await user.get(`/api/tasks/${task.id}`).expect(200);
      expect(res.body).toMatchObject({ loggedMinutes: 70, scheduledMinutes: 0, neededMinutes: 50 });
    });

    it('completes a task, clears its future plan and can reopen it', async () => {
      const task = await createTask(user);
      await createBlock(user, { kind: 'TASK', taskId: task.id, start: '13:00', end: '14:00' });
      await createBlock(user, {
        kind: 'TASK',
        taskId: task.id,
        start: '09:00',
        end: '10:00',
        date: TOMORROW,
      });
      const done = await user.post(`/api/tasks/${task.id}/complete`).expect(200);
      expect(done.body).toMatchObject({ status: 'DONE', neededMinutes: 0, blocks: [] });
      expect(done.body.closedAt).toBe('2027-03-10T08:00:00.000Z');

      const again = await user.post(`/api/tasks/${task.id}/drop`).expect(409);
      expect(again.body.error.code).toBe('TASK_CLOSED');

      const reopened = await user.post(`/api/tasks/${task.id}/reopen`).expect(200);
      expect(reopened.body).toMatchObject({ status: 'OPEN', closedAt: null, neededMinutes: 60 });
      await user.post(`/api/tasks/${task.id}/reopen`).expect(409);
    });

    it('refuses to close a task while one of its blocks is running', async () => {
      const task = await createTask(user);
      const block = await createBlock(user, {
        kind: 'TASK',
        taskId: task.id,
        start: '08:00',
        end: '09:00',
      });
      await user.post(`/api/blocks/${block.id}/start`).expect(200);
      const res = await user.post(`/api/tasks/${task.id}/drop`).expect(409);
      expect(res.body.error.code).toBe('TASK_HAS_ACTIVE_BLOCK');
      const del = await user.del(`/api/tasks/${task.id}`).expect(409);
      expect(del.body.error.code).toBe('TASK_HAS_ACTIVE_BLOCK');
    });

    it('deletes tasks without history but keeps tasks with logged time', async () => {
      const fresh = await createTask(user);
      await createBlock(user, { kind: 'TASK', taskId: fresh.id, start: '13:00', end: '14:00' });
      await user.del(`/api/tasks/${fresh.id}`).expect(204);
      await user.get(`/api/tasks/${fresh.id}`).expect(404);

      const worked = await finishedTask(user, 30, [30]);
      const res = await user.del(`/api/tasks/${worked.id}`).expect(409);
      expect(res.body.error.code).toBe('TASK_HAS_HISTORY');
    });

    it("treats other users' and malformed ids as not found", async () => {
      const task = await createTask(user);
      const other = await signUp(app);
      await other.get(`/api/tasks/${task.id}`).expect(404);
      await other.patch(`/api/tasks/${task.id}`, { title: 'Mine' }).expect(404);
      await other.post(`/api/tasks/${task.id}/complete`).expect(404);
      await other.del(`/api/tasks/${task.id}`).expect(404);
      await user.get('/api/tasks/not-a-uuid').expect(404);
      expect((await other.get('/api/tasks').expect(200)).body).toEqual([]);
    });

    it('applies the learned factor of the area, then the overall one', async () => {
      const deep = await createArea(user, 'Deep');
      const admin = await createArea(user, 'Admin');
      for (const actual of [90, 80, 75])
        await finishedTask(user, 60, [actual], { areaId: deep.id });
      await finishedTask(user, 60, [30], { areaId: admin.id });

      const deepTask = await createTask(user, { areaId: deep.id, estimateMinutes: 60 });
      const adminTask = await createTask(user, { areaId: admin.id, estimateMinutes: 60 });
      const loose = await createTask(user, { estimateMinutes: 60 });

      const byId = new Map(
        (await user.get('/api/tasks').expect(200)).body.map((t: { id: string }) => [t.id, t]),
      );
      // Deep: ratios 1.5, 1.33, 1.25 → median 1.33 → 80 minutes.
      expect(byId.get(deepTask.id)).toMatchObject({
        forecastMinutes: 80,
        factor: { factor: 1.33, source: 'AREA', confident: true, samples: 3 },
      });
      // Admin has one sample: overall median of 1.5, 1.33, 1.25, 0.5 → 1.29 → 80 minutes.
      expect(byId.get(adminTask.id)).toMatchObject({
        forecastMinutes: 80,
        factor: { factor: 1.29, source: 'OVERALL' },
      });
      expect(byId.get(loose.id)).toMatchObject({ factor: { source: 'OVERALL' } });
    });

    it('keeps closed dates on the day they happened', async () => {
      const task = await createTask(user);
      clock.set(`${TODAY}T23:59:00Z`);
      const res = await user.post(`/api/tasks/${task.id}/complete`).expect(200);
      expect(res.body.closedAt).toBe(`${TODAY}T23:59:00.000Z`);
    });
  });
});
