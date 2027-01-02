import { storage, fakeFetch } from './helpers/browser.js';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/supabase.js', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'fixture' } } }) },
  },
}));
Object.assign(window, { addEventListener: () => {}, removeEventListener: () => {} });

const { EMOTION_KEYS } = await import('@chestlist/domain/checkins');
const moods = await import('../src/lib/diary/moods.js');
const { draftFrom, findEntries, isUnsaved, newDraft, toEntry } =
  await import('../src/lib/diary/draft.js');
const { IDLE_MS, RENEW_MS, sessionStep } = await import('../src/lib/diary/session.js');
const readings = await import('../src/lib/diary/read-mood.js');
const { diary } = await import('../src/lib/stores/diary.svelte.js');
const { clearResources } = await import('../src/lib/stores/resource.svelte.js');
const clip = await import('../src/lib/songs/clip.js');
const languages = await import('../src/lib/songs/languages.js');
const { instantSongs, ratedSongs } = await import('../src/lib/songs/songs.js');

const ENTRY = { id: 'e1', date: '2027-01-01', content: 'Masaya ako', mood: 'Happy', createdAt: 1 };
const settle = () => vi.waitFor(() => expect(diary.entries).not.toBeNull());

beforeEach(() => storage.clear());
afterEach(() => {
  diary.clear();
  vi.useRealTimers();
});

describe('diary moods', () => {
  it('gives all ten moods a check-in sticker', () => {
    expect(moods.DIARY_MOODS).toHaveLength(10);
    for (const sticker of Object.values(moods.DIARY_MOOD_STICKERS)) {
      expect(EMOTION_KEYS).toContain(sticker);
    }
  });

  it('estimates in English and Tagalog on the device', () => {
    expect(moods.estimateMood('Masaya ako, so happy')).toBe('Happy');
    expect(moods.estimateMood('pagod na pagod')).toBe('Tired');
    expect(moods.estimateMood('I went to the store')).toBe('Calm');
    expect(moods.countWords('  one  two ')).toBe(2);
  });
});

describe('a diary page', () => {
  it('starts from the check-in mood and knows when something would be lost', () => {
    const draft = newDraft('2027-01-02', 'tired');
    expect(draft).toMatchObject({ mood: 'Tired', moodSource: 'auto', isNew: true });
    expect(isUnsaved(draft, undefined)).toBe(false);
    expect(isUnsaved({ ...draft, content: 'Hi' }, undefined)).toBe(true);
    expect(isUnsaved(draftFrom(ENTRY), ENTRY)).toBe(false);
    expect(isUnsaved({ ...draftFrom(ENTRY), mood: 'Sad' }, ENTRY)).toBe(true);
  });

  it('keeps a mood reading only while the words are the same', () => {
    const reading = { hash: moods.hashText('same words'), energy: 'low', themes: [] };
    const draft = { ...newDraft('2027-01-02'), content: 'same words', reading };
    expect(toEntry(draft, undefined, 5)).toMatchObject({ aiEnergy: 'low', createdAt: 5 });
    expect(toEntry({ ...draft, content: 'other' }, ENTRY, 5)).toMatchObject({ createdAt: 1 });
    expect(toEntry({ ...draft, content: 'other' }, ENTRY, 5).aiEnergy).toBeUndefined();
  });

  it('finds entries by words and mood', () => {
    expect(findEntries([ENTRY], { text: 'MASAYA' })).toHaveLength(1);
    expect(findEntries([ENTRY], { mood: 'Sad' })).toHaveLength(0);
  });
});

describe('reading a mood', () => {
  it('sends nothing for a very short entry', async () => {
    const calls = fakeFetch({ mood: 'Happy' });
    await expect(readings.readMood('Hi there', { userId: 'u' })).rejects.toThrow(/simple estimate/);
    expect(calls).toHaveLength(0);
  });

  it('accepts only the ten moods and stops at the daily limit', async () => {
    fakeFetch({ mood: 'happy', language: 'tl', energy: 'wild', summary: ' Good day ' });
    const text = 'Masaya ako ngayon';
    expect(await readings.readMood(text, { userId: 'u' })).toMatchObject({
      mood: 'Happy',
      language: 'Tagalog',
      energy: 'medium',
      summary: 'Good day',
    });
    fakeFetch({ mood: 'Furious' });
    await expect(readings.readMood(text, { userId: 'u' })).rejects.toThrow(/simple estimate/);
    for (const key of storage.keys()) storage.set(key, String(readings.DAILY_LIMIT));
    await expect(readings.readMood(text, { userId: 'u' })).rejects.toThrow(/limit/);
  });

  it('can be turned off', () => {
    expect(readings.readsOnSave('u')).toBe(true);
    readings.setReadsOnSave('u', false);
    expect(readings.readsOnSave('u')).toBe(false);
    expect(readings.readsOnSave('someone-else')).toBe(true);
  });
});

describe('the diary lock', () => {
  it('locks when idle and renews while someone writes', () => {
    const now = 10 * IDLE_MS;
    const step = (idle, renewed) =>
      sessionStep({ now, lastActivity: now - idle, lastRenewal: now - renewed });
    expect(step(IDLE_MS + 1, 0)).toBe('lock');
    expect(step(10, RENEW_MS)).toBe('renew');
    expect(step(RENEW_MS + 10, RENEW_MS)).toBe('wait');
  });

  it('never shows a locked diary as empty', async () => {
    fakeFetch({ data: { isConfigured: true, isUnlocked: false } });
    await diary.check();
    expect(diary.status).toBe('locked');
    expect(diary.entries).toBeNull();
  });

  it('asks for a first PIN when there is none', async () => {
    fakeFetch({ data: { isConfigured: false, isUnlocked: false } });
    await diary.check();
    expect(diary.status).toBe('setup');
  });

  it('opens with the entries and forgets them when it locks', async () => {
    fakeFetch({ data: { isConfigured: true, isUnlocked: true } }, { data: { entries: [ENTRY] } });
    await diary.check();
    await settle();
    expect(diary.entries[0].content).toBe('Masaya ako');
    diary.lock();
    expect(diary.status).toBe('locked');
    expect(diary.entries).toBeNull();
  });

  it('closes when the server says the PIN ran out, and keeps the page being written', async () => {
    fakeFetch(
      { data: { isConfigured: true, isUnlocked: true } },
      { data: { entries: [ENTRY] } },
      { status: 423, body: { error: { code: 'NOTES_LOCKED' } } }
    );
    await diary.check();
    await settle();
    diary.openEntry(ENTRY);
    await diary.load();
    expect(diary.status).toBe('locked');
    expect(diary.entries).toBeNull();
    expect(diary.draft.content).toBe('Masaya ako');
  });

  it('says the entries are safe when they cannot load', async () => {
    fakeFetch({ data: { isConfigured: true, isUnlocked: true } }, { status: 500, body: {} });
    await diary.check();
    await vi.waitFor(() => expect(diary.problem).toMatch(/still saved/));
    expect(diary.entries).toBeNull();
  });

  it('tells how long to wait after too many wrong PINs', async () => {
    fakeFetch({
      status: 429,
      body: { error: { message: 'Wait' }, data: { isLocked: true, remainingLockoutSeconds: 60 } },
    });
    expect(await diary.unlock('0000')).toBeTruthy();
    expect(diary.lockedUntil).toBeGreaterThan(Date.now());
    expect(diary.status).not.toBe('open');
  });

  it('leaves nothing behind after logging out', async () => {
    fakeFetch({ data: { isConfigured: true, isUnlocked: true } }, { data: { entries: [ENTRY] } });
    await diary.check();
    await settle();
    diary.openEntry(ENTRY);
    clearResources();
    expect([diary.entries, diary.draft, diary.status]).toEqual([null, null, 'loading']);
  });

  it('is read only by the Keepsakes pages and its settings', () => {
    const src = path.resolve(import.meta.dirname, '../src');
    const readers = readdirSync(src, { recursive: true, withFileTypes: true })
      .filter((file) => /\.(svelte|js)$/.test(file.name))
      .map((file) => path.join(file.parentPath, file.name))
      .filter((file) => /stores\/diary\.svelte\.js|api\/diary\.js/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(src, file).replaceAll('\\', '/'))
      .filter((file) => !/^(lib\/diary\/|lib\/stores\/diary|views\/KeepsakesView)/.test(file));
    expect(readers).toEqual([]);
  });
});

describe('diary songs', () => {
  it('keeps a clip inside the song', () => {
    const song = { clipSource: 'preview', clipStartSec: 25, clipEndSec: 40 };
    expect(clip.clipWindow(song, 30, false)).toEqual({ start: 15, end: 30 });
    expect(clip.clipWindow({}, 30, false)).toEqual({ start: 0, end: 30 });
    expect(clip.clipWindow(song, 200, true)).toEqual({ start: 0, end: 15 });
    expect(clip.moveClip(28, 10, 30)).toBe(20);
    expect(clip.moveClip(-4, 10, 30)).toBe(0);
    expect(clip.clockText(75)).toBe('1:15');
  });

  it('draws the same waveform for the same song', () => {
    expect(clip.waveform('Tadhana')).toEqual(clip.waveform('Tadhana'));
    expect(clip.waveform('Tadhana')).not.toEqual(clip.waveform('Ere'));
  });

  it('maps the language both ways and reads the older value', () => {
    for (const { value, stored } of languages.SONG_LANGUAGES) {
      expect(languages.fromStored(stored)).toBe(value);
      expect(languages.toStored(value)).toBe(stored);
    }
    expect(languages.fromStored('mixed')).toBe('All');
  });

  it('lists each rated song once and never offers a disliked one', () => {
    const like = { action: 'liked', title: 'Ere', artist: 'JK' };
    expect(ratedSongs([like, like], ['liked'], 5)).toHaveLength(1);
    const ask = { mood: 'Happy', content: 'masaya', language: 'All' };
    const [first] = instantSongs({ ...ask, feedback: [] });
    const feedback = [{ action: 'disliked', title: first.title, artist: first.artist }];
    const titles = instantSongs({ ...ask, feedback }).map(({ title }) => title);
    expect(titles).not.toContain(first.title);
  });
});
