import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app';
import { loadServerConfig } from '../../apps/api/src/config';
import { InMemoryCheckinStore } from '../../apps/api/src/services/checkinStore';
import { InMemoryLifeStore } from '../../apps/api/src/services/lifeStore';

const as = (t = 'a') => ({ Authorization: `Bearer ${t}` });

function setup() {
  const key = crypto.randomBytes(32).toString('hex');
  const lifeStore = new InMemoryLifeStore(key);
  const checkinStore = new InMemoryCheckinStore();
  const { app } = createApp({
    config: loadServerConfig({ NODE_ENV: 'test', DIARY_ENCRYPTION_KEY: key }),
    lifeStore,
    checkinStore,
    enableRateLimits: false,
    verifyToken: async (t) => ({ id: `user-${t}`, email: `${t}@x.y` }),
  });
  return { app, lifeStore, checkinStore };
}

afterEach(() => vi.useRealTimers());

describe('Integration: data export', () => {
  it('needs a login', async () => {
    expect((await request(setup().app).get('/api/v1/export')).status).toBe(401);
  });

  it('returns every year of check-ins, and only the caller’s own', async () => {
    const { app, checkinStore } = setup();
    await checkinStore.upsertCheckin('user-a', '2024-03-02', { positive: 'Rest day' });
    await checkinStore.upsertCheckin('user-a', '2026-05-06', { positive: 'Passed the exam' });
    await checkinStore.upsertCheckin('user-b', '2026-05-06', { positive: 'Someone else' });
    const res = await request(app).get('/api/v1/export').set(as());
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data.checkins.map((c: { positive: string }) => c.positive)).toEqual([
      'Rest day',
      'Passed the exam',
    ]);
  });

  it('keeps a sealed letter sealed and never mentions the diary', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T09:00:00+08:00'));
    const { app } = setup();
    await request(app).put('/api/v1/letters/2027').set(as()).send({ body: 'Dear me, keep going.' });
    const sealed = await request(app).get('/api/v1/export').set(as());
    expect(sealed.body.data.letters).toMatchObject([{ year: 2027, body: null, isSealed: true }]);
    expect(Object.keys(sealed.body.data).join()).not.toMatch(/diary|notes|token/i);
    vi.setSystemTime(new Date('2027-12-02T09:00:00+08:00'));
    const open = await request(app).get('/api/v1/export').set(as());
    expect(open.body.data.letters[0].body).toBe('Dear me, keep going.');
  });

  it('sends nothing when one part cannot be read', async () => {
    const { app, lifeStore } = setup();
    vi.spyOn(lifeStore, 'listMovementDays').mockRejectedValue(new Error('down'));
    const res = await request(app).get('/api/v1/export').set(as());
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ data: null, error: { code: 'EXPORT_ERROR' } });
  });
});
