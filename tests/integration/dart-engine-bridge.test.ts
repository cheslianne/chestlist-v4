import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app';
import { loadServerConfig } from '../../apps/api/src/config';
import { DartEngineClient } from '../../apps/api/src/services/dartEngineClient';
import { InMemoryPursuitsStore } from '../../apps/api/src/services/pursuitsStore';

const AUTH_HEADER = { Authorization: 'Bearer token-a' };

function makeMockDartFetch(options: { healthy?: boolean } = {}): typeof fetch {
  const healthy = options.healthy ?? true;
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsed = new URL(url);

    if (parsed.pathname === '/health') {
      if (!healthy) return new Response('unavailable', { status: 503 });
      return new Response(
        JSON.stringify({
          data: {
            ok: true,
            runtime: 'dart-aot',
            service: 'chestlist-dart-engine',
            version: '4.0.0',
            hardcoverConfigured: true,
          },
          error: null,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    const token =
      init?.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
        ? (init.headers as Record<string, string>)['x-internal-token']
        : null;
    if (token !== 'secret-loopback-token') {
      return new Response(
        JSON.stringify({ data: null, error: { code: 'INTERNAL_UNAUTHORIZED', message: 'Denied' } }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/v1/library/search') {
      return new Response(
        JSON.stringify({
          data: {
            results: [
              {
                key: 'hc:42',
                title: 'Worthless',
                author: 'Jonaxx',
                year: 2016,
                totalPages: 380,
                coverId: null,
                workKey: null,
                hardcoverId: 42,
                coverUrl: 'https://assets.hardcover.app/books/42.jpg',
                genres: ['Romance'],
                isFilipino: true,
              },
            ],
          },
          error: null,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    if (parsed.pathname === '/v1/analytics/year-summary') {
      return new Response(
        JSON.stringify({
          data: {
            year: 2026,
            daysCheckedIn: 12,
            totalTasksDone: 45,
            totalHabitTicks: 80,
            totalWaterGlasses: 96,
            averageWaterPerLoggedDay: 8.0,
            totalSteps: 84000,
            bestStepDay: '2026-12-28',
            bestStepCount: 11200,
            totalSpentCentavos: 245050,
            totalSpentFormatted: '₱2,450.50',
            totalSavedCentavos: 900000,
            totalSavedFormatted: '₱9,000',
            topMoods: [{ mood: 'calm', count: 7 }],
            monthGoalBoxes: [{ month: 12, done: 3, total: 4, ratio: 0.75 }],
          },
          error: null,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

describe('Integration: Hono <-> Dart 3 AOT Engine Bridge (ADR-071)', () => {
  it('reports hono+dart-aot readiness and delegates library search & year analytics with X-Internal-Token', async () => {
    const dartClient = new DartEngineClient({
      baseUrl: 'http://127.0.0.1:4001',
      internalSecret: 'secret-loopback-token',
      fetchImpl: makeMockDartFetch({ healthy: true }),
    });

    const { app } = createApp({
      config: loadServerConfig({
        NODE_ENV: 'test',
        APP_URL: 'http://localhost:3000',
        DIARY_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
      }),
      pursuitsStore: new InMemoryPursuitsStore(),
      dartEngineClient: dartClient,
      enableRateLimits: false,
      verifyToken: async (token) => (token === 'token-a' ? { id: 'user-a', email: 'a@example.com' } : null),
    });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.runtime).toBe('hono+dart-aot');
    expect(health.body.dartEngineConfigured).toBe(true);

    const ready = await request(app).get('/api/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.checks.dartEngine).toBe('ok');

    const books = await request(app).get('/api/v1/library/search?q=Worthless').set(AUTH_HEADER);
    expect(books.status).toBe(200);
    expect(books.body.data.results[0].author).toBe('Jonaxx');
    expect(books.body.data.results[0].filipino).toBe(true);
    expect(books.body.data.results[0].genres).toContain('romance');

    const unauthAnalytics = await request(app).post('/api/v1/analytics/year-summary').send({ year: 2026, days: [] });
    expect(unauthAnalytics.status).toBe(401);

    const analytics = await request(app)
      .post('/api/v1/analytics/year-summary')
      .set(AUTH_HEADER)
      .send({ year: 2026, days: [] });
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totalSpentFormatted).toBe('₱2,450.50');
    expect(analytics.body.data.totalSavedFormatted).toBe('₱9,000');
  });

  it('degrades /api/health/ready to 503 when configured Dart engine is unreachable', async () => {
    const dartClient = new DartEngineClient({
      baseUrl: 'http://127.0.0.1:4001',
      internalSecret: 'secret-loopback-token',
      fetchImpl: makeMockDartFetch({ healthy: false }),
    });

    const { app } = createApp({
      config: loadServerConfig({
        NODE_ENV: 'test',
        APP_URL: 'http://localhost:3000',
        DIARY_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
      }),
      dartEngineClient: dartClient,
      enableRateLimits: false,
      verifyToken: async () => null,
    });

    const ready = await request(app).get('/api/health/ready');
    expect(ready.status).toBe(503);
    expect(ready.body.status).toBe('degraded');
    expect(ready.body.checks.dartEngine).toBe('unreachable');
  });
});
