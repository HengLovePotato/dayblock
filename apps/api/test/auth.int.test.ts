import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, resetDatabase, signUp, TestClock } from './helpers.js';

describe('auth and settings', () => {
  let app: INestApplication<App>;
  const clock = new TestClock();

  beforeAll(async () => {
    app = await createTestApp(clock);
  });
  afterAll(() => app.close());
  beforeEach(() => resetDatabase());

  const register = (body: Record<string, unknown>) =>
    request(app.getHttpServer()).post('/api/auth/register').send(body);

  it('registers, sets an httpOnly cookie and returns default planner settings', async () => {
    const res = await register({
      email: '  Maya@Example.COM ',
      password: 'correct horse',
      displayName: 'Maya',
      timezone: 'Asia/Kuala_Lumpur',
    }).expect(201);
    expect(res.body.user).toMatchObject({
      email: 'maya@example.com',
      timezone: 'Asia/Kuala_Lumpur',
      dayStart: '09:00',
      dayEnd: '17:30',
      bufferMinutes: 5,
      minChunkMinutes: 25,
      maxBlockMinutes: 90,
    });
    expect(res.body.token).toEqual(expect.any(String));
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/dayblock_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it('rejects duplicate emails, weak passwords, bad zones and unknown fields', async () => {
    const body = { email: 'a@example.com', password: 'correct horse', displayName: 'A' };
    await register(body).expect(201);
    const dup = await register({ ...body, email: 'A@example.com' }).expect(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');
    const weak = await register({ ...body, email: 'b@example.com', password: 'short' }).expect(422);
    expect(weak.body.error.details.fields[0].field).toBe('password');
    const zone = await register({ ...body, email: 'c@example.com', timezone: 'Mars/Base' });
    expect(zone.status).toBe(422);
    const extra = await register({ ...body, email: 'd@example.com', isAdmin: true }).expect(422);
    expect(extra.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('logs in with the cookie or a bearer token, and logs out', async () => {
    await register({ email: 'e@example.com', password: 'correct horse', displayName: 'E' });
    const agent = request.agent(app.getHttpServer());
    const bad = await agent
      .post('/api/auth/login')
      .send({ email: 'e@example.com', password: 'wrong password' })
      .expect(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    const unknown = await agent
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever1' })
      .expect(401);
    expect(unknown.body.error.message).toBe(bad.body.error.message);

    const login = await agent
      .post('/api/auth/login')
      .send({ email: 'e@example.com', password: 'correct horse' })
      .expect(200);
    await agent.get('/api/auth/me').expect(200);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);

    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(401);
  });

  it('reports the session without a 401 when signed out', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/session').expect(200);
    expect(res.body).toEqual({ user: null });
    const user = await signUp(app);
    const signedIn = await user.get('/api/auth/session').expect(200);
    expect(signedIn.body.user.id).toBe(user.id);
  });

  it('protects every other route', async () => {
    for (const url of ['/api/tasks', '/api/areas', '/api/days/2027-03-10', '/api/insights/week']) {
      const res = await request(app.getHttpServer()).get(url).expect(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });

  it('updates working hours and planner settings with cross-field checks', async () => {
    const user = await signUp(app);
    const ok = await user
      .patch('/api/auth/me', {
        dayStart: '08:30',
        dayEnd: '18:00',
        bufferMinutes: 10,
        minChunkMinutes: 30,
        maxBlockMinutes: 60,
        timezone: 'Europe/Berlin',
        displayName: '  Renamed ',
      })
      .expect(200);
    expect(ok.body).toMatchObject({
      dayStart: '08:30',
      dayEnd: '18:00',
      bufferMinutes: 10,
      minChunkMinutes: 30,
      maxBlockMinutes: 60,
      timezone: 'Europe/Berlin',
      displayName: 'Renamed',
    });

    const short = await user.patch('/api/auth/me', { dayEnd: '09:00' }).expect(422);
    expect(short.body.error.code).toBe('INVALID_SETTINGS');
    const chunk = await user
      .patch('/api/auth/me', { minChunkMinutes: 60, maxBlockMinutes: 45 })
      .expect(422);
    expect(chunk.body.error.code).toBe('INVALID_SETTINGS');
    await user.patch('/api/auth/me', { dayStart: '9:00' }).expect(422);
    await user.patch('/api/auth/me', { bufferMinutes: 45 }).expect(422);
    await user.patch('/api/auth/me', { timezone: 'Nowhere/Town' }).expect(422);
  });
});
