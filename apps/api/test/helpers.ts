import '../src/config/load-env.js';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import type { Clock } from '../src/clock/clock.js';
import { type AppConfig, loadConfig } from '../src/config/config.js';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL!;

/** A clock the tests can set and move. Defaults to Wednesday 2027-03-10 08:00 UTC. */
export class TestClock implements Clock {
  current = new Date('2027-03-10T08:00:00.000Z');
  now(): Date {
    return new Date(this.current);
  }
  set(iso: string): void {
    this.current = new Date(iso);
  }
  advance(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

export const TODAY = '2027-03-10';
export const TOMORROW = '2027-03-11';
export const YESTERDAY = '2027-03-09';

export async function createTestApp(
  clock: TestClock,
  overrides: Partial<AppConfig> = {},
): Promise<INestApplication<App>> {
  const config = loadConfig({
    databaseUrl: TEST_DATABASE_URL,
    bcryptRounds: 4,
    authRateLimit: 10_000,
    corsOrigins: [],
    ...overrides,
  });
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config, clock)],
  }).compile();
  const app = configureApp(
    moduleRef.createNestApplication<INestApplication<App>>({ logger: false }),
    config,
  );
  await app.init();
  return app;
}

/** Empties every table except the migrations ledger. */
export async function resetDatabase(): Promise<void> {
  await sql('TRUNCATE users, sessions, areas, tasks, blocks RESTART IDENTITY CASCADE');
}

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
) {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end();
  }
}

let counter = 0;

export interface TestUser {
  token: string;
  id: string;
  email: string;
  get: (url: string) => request.Test;
  post: (url: string, body?: object) => request.Test;
  patch: (url: string, body?: object) => request.Test;
  del: (url: string) => request.Test;
}

export async function signUp(
  app: INestApplication<App>,
  settings: Record<string, unknown> = {},
  timezone = 'UTC',
): Promise<TestUser> {
  counter += 1;
  const email = `user${counter}-${Date.now()}@example.com`;
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ email, password: 'correct horse', displayName: `User ${counter}`, timezone })
    .expect(201);
  const token: string = res.body.token;
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const server = app.getHttpServer();
  const user: TestUser = {
    token,
    id: res.body.user.id,
    email,
    get: (url) => auth(request(server).get(url)),
    post: (url, body = {}) => auth(request(server).post(url)).send(body),
    patch: (url, body = {}) => auth(request(server).patch(url)).send(body),
    del: (url) => auth(request(server).delete(url)),
  };
  // Predictable planner settings unless a test asks otherwise: 09:00–17:00, no buffer.
  await user
    .patch('/api/auth/me', {
      dayStart: '09:00',
      dayEnd: '17:00',
      bufferMinutes: 0,
      minChunkMinutes: 25,
      maxBlockMinutes: 90,
      ...settings,
    })
    .expect(200);
  return user;
}

export async function createArea(user: TestUser, name = `Area ${counter++}`, color = 'blue') {
  return (await user.post('/api/areas', { name, color }).expect(201)).body as { id: string };
}

export async function createTask(user: TestUser, body: Record<string, unknown> = {}) {
  const res = await user
    .post('/api/tasks', { title: `Task ${counter++}`, estimateMinutes: 60, ...body })
    .expect(201);
  return res.body as { id: string; title: string; neededMinutes: number };
}

export async function createBlock(user: TestUser, body: Record<string, unknown>) {
  const res = await user.post('/api/blocks', { date: TODAY, ...body }).expect(201);
  return res.body as { id: string; status: string; start: string; end: string };
}

const slotCursor = new Map<string, number>();

/**
 * Records a finished task with the given logged minutes, for calibration: one 30-minute block per entry
 * on `date` (from midnight onwards), each finished with the given actual minutes, then the task completed.
 */
export async function finishedTask(
  user: TestUser,
  estimateMinutes: number,
  actuals: number[],
  extra: Record<string, unknown> = {},
  date = YESTERDAY,
) {
  const task = await createTask(user, { estimateMinutes, ...extra });
  const key = `${user.id}:${date}`;
  let start = slotCursor.get(key) ?? 0;
  for (const actual of actuals) {
    const hhmm = (m: number) =>
      `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const block = await createBlock(user, {
      date,
      kind: 'TASK',
      taskId: task.id,
      start: hhmm(start),
      end: hhmm(start + 30),
    });
    await user.post(`/api/blocks/${block.id}/finish`, { actualMinutes: actual }).expect(200);
    start += 30;
  }
  slotCursor.set(key, start);
  await user.post(`/api/tasks/${task.id}/complete`).expect(200);
  return task;
}
