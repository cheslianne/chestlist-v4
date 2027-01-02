import { afterEach, describe, expect, it, vi } from 'vitest';
import { DIARY_IDLE_MS, DIARY_RENEW_MS, diarySessionStep } from '@/lib/diarySession';
import { DiaryLockedError, fetchServerDiaryEntries } from '@/services/notes';

const reply = (status: number, body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status }))
  );

afterEach(() => vi.unstubAllGlobals());

describe('reading diary entries', () => {
  it('says the Diary is locked instead of showing an empty one', async () => {
    reply(423, { data: null, error: { code: 'NOTES_LOCKED', message: 'locked' } });
    await expect(fetchServerDiaryEntries()).rejects.toBeInstanceOf(DiaryLockedError);
  });

  it('reports a failed load as a failure, not as a lock', async () => {
    reply(500, { data: null, error: { code: 'INTERNAL_ERROR', message: 'oops' } });
    const err = await fetchServerDiaryEntries().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(DiaryLockedError);
  });
});

describe('diarySessionStep', () => {
  const t = 1_000_000_000;

  it('locks after 10 idle minutes', () => {
    const at = { lastActivity: t, lastRenewal: t };
    expect(diarySessionStep({ ...at, now: t + DIARY_IDLE_MS })).toBe('wait');
    expect(diarySessionStep({ ...at, now: t + DIARY_IDLE_MS + 1 })).toBe('lock');
  });

  it('renews only after new activity, and not on every tap', () => {
    expect(
      diarySessionStep({ now: t + DIARY_RENEW_MS, lastActivity: t + 1000, lastRenewal: t })
    ).toBe('renew');
    expect(
      diarySessionStep({ now: t + DIARY_RENEW_MS - 1, lastActivity: t + 1000, lastRenewal: t })
    ).toBe('wait');
    expect(diarySessionStep({ now: t + DIARY_RENEW_MS, lastActivity: t, lastRenewal: t })).toBe(
      'wait'
    );
  });
});
