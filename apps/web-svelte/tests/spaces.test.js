import { storage, fakeFetch } from './helpers/browser.js';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/supabase.js', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'fixture' } } }) },
  },
}));

const { dialArc, dialPoint, toMinute } = await import('../src/lib/energy/dial.js');
const { readStats } = await import('../src/lib/energy/stats.js');
const { countMoods, moodNotes, toggleMood } = await import('../src/lib/energy/moods.js');
const { isRealDate, stripes, trackerGroups, trackerSummary } =
  await import('../src/lib/energy/trackers.js');
const { ExportPasswordError, readHuaweiExport } =
  await import('../src/lib/energy/huawei-export.js');
const { monthCells } = await import('../src/lib/ui/month-cells.js');
const shelf = await import('../src/lib/achievements/shelf.js');
const { GENRE_OPTIONS, genrePaper } = await import('../src/lib/library/genres.js');
const { clothOf } = await import('../src/lib/library/covers.js');
const { PageCounter } = await import('../src/lib/library/page-counter.svelte.js');
const { parseModules, sortCourses, studyTime } = await import('../src/lib/learning/courses.js');
const bucket = await import('../src/lib/bucket/bucket.js');
const { deviceLabel, keyBytes } = await import('../src/lib/settings/push.js');
const { reminders } = await import('../src/lib/api/reminders.js');
const { achievementsApi } = await import('../src/lib/api/achievements.js');
const { SPACES } = await import('../src/lib/spaces.js');

const SRC = path.resolve(import.meta.dirname, '../src');
const filesIn = (dir, ending) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && ending.test(file.name))
    .map((file) => path.join(file.parentPath, file.name));
const textOf = (files) => files.map((file) => readFileSync(file, 'utf8')).join('\n');

beforeEach(() => storage.clear());
afterEach(() => vi.useRealTimers());

describe('Energy and Cycle', () => {
  it('puts midnight on top of the dial and draws past midnight', () => {
    expect(toMinute('06:30')).toBe(390);
    expect(dialPoint(0, 50)).toEqual({ x: 100, y: 50 });
    expect(dialPoint(720, 50)).toEqual({ x: 100, y: 150 });
    expect(dialArc(23 * 60, 7 * 60, 50)).toMatch(/A 50 50 0 0 1/);
    expect(dialArc(7 * 60, 23 * 60, 50)).toMatch(/A 50 50 0 1 1/);
  });

  it('counts goal days with the step goal it is given and leaves empty days empty', () => {
    const logs = [
      { logDate: '2027-01-01', steps: 6000 },
      { logDate: '2027-01-03', steps: 9000 },
    ];
    const week = { logs, endDate: '2027-01-03', length: 7, metric: 'steps' };
    const stats = readStats({ ...week, stepGoal: 6000 });
    expect(stats.days).toHaveLength(7);
    expect(stats.days[5]).toMatchObject({ date: '2027-01-02', value: null, share: 0 });
    expect(stats).toMatchObject({ logged: 2, average: 7500, best: 9000, onTarget: 2 });
    expect(readStats({ ...week, stepGoal: 8000 }).onTarget).toBe(1);
    expect(readStats({ ...week, logs: [], stepGoal: 8000 }).average).toBeNull();
  });

  it('holds three moods a day and counts them by month', () => {
    expect(toggleMood(['happy'], 'happy')).toEqual([]);
    expect(toggleMood(['happy', 'tired', 'sad'], 'bored')).toEqual(['happy', 'tired', 'sad']);
    const days = {
      '2027-01-01': ['happy', 'tired'],
      '2027-01-02': ['tired'],
      '2026-12-31': ['sad'],
    };
    expect(countMoods(days, '2027-01')).toEqual([
      { label: 'tired', count: 2 },
      { label: 'happy', count: 1 },
    ]);
  });

  it('lists mood notes newest first and skips days without one', () => {
    const log = (logDate, moodReflection) => ({ logDate, moodReflection, weather: 'Cloudy' });
    const days = moodNotes([
      log('2026-12-30', 'old'),
      log('2026-12-31', ' '),
      log('2027-01-02', 'new'),
    ]);
    expect(days.map(({ date }) => date)).toEqual(['2027-01-02', '2026-12-30']);
    expect(days[0]).toMatchObject({ sub: 'Cloudy', lines: [{ text: 'new' }] });
  });

  it('lists every tracker in one grouped list, with no empty group', () => {
    const groups = trackerGroups([{ id: 'h1', name: 'Read', emoji: '', color: '#123456' }]);
    expect(groups.every(({ trackers }) => trackers.length > 0)).toBe(true);
    const all = groups.flatMap(({ trackers }) => trackers);
    expect(new Set(all.map(({ key }) => key)).size).toBe(all.length);
    expect(all.some(({ key }) => key === 'habit:h1')).toBe(true);
    expect(trackerSummary(all[0], [])).toBeNull();
  });

  it('stripes a square and knows real dates', () => {
    expect(stripes([])).toBeUndefined();
    expect(stripes(['red', 'blue'])).toBe('linear-gradient(135deg, red 0% 50%, blue 50% 100%)');
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2027-02-29')).toBe(false);
  });

  it('starts the month grid on Monday', () => {
    const { before, dates } = monthCells('2027-02-10');
    expect(before).toBe(0);
    expect(dates).toHaveLength(28);
    expect(monthCells('2027-01-02').before).toBe(4);
  });

  it('reads a watch file on the device, or says nothing was found', async () => {
    const file = (text) => ({ name: 'data.json', type: '', text: async () => text });
    expect(await readHuaweiExport([file('{"older":"layout"}')])).toEqual({ older: 'layout' });
    await expect(readHuaweiExport([file('')])).rejects.toThrow(/No steps, sleep or workouts/);
    expect(new ExportPasswordError('x')).toBeInstanceOf(Error);
  });
});

describe('Achievements', () => {
  it('has one shelf per year, newest first', () => {
    const items = ['2025-03-01', '2026-11-02', '2026-01-09'].map((achievedOn) => ({ achievedOn }));
    const years = shelf.byYear(items);
    expect(years.map(({ year }) => year)).toEqual(['2026', '2025']);
    expect(years[0].items[0].achievedOn).toBe('2026-11-02');
  });

  it('reads them from the server', async () => {
    const calls = fakeFetch({ data: { achievements: [] } });
    await achievementsApi.all();
    expect(calls[0].path).toBe('/api/v1/achievements');
  });
});

describe('Library', () => {
  it('gives every genre a paper color that exists', () => {
    const css = textOf(filesIn(path.resolve(SRC, '../../../packages/design-system'), /\.css$/));
    for (const { value } of GENRE_OPTIONS) {
      const token = /--[\w-]+/.exec(genrePaper(value))[0];
      expect(css + textOf(filesIn(SRC, /\.css$/))).toContain(`${token}:`);
    }
  });

  it('dresses the same title in the same cloth', () => {
    expect(clothOf('Dekada 70')).toBe(clothOf('Dekada 70'));
  });

  it('saves once after a run of taps, and goes back when saving fails', async () => {
    vi.useFakeTimers();
    const save = vi.fn(async () => true);
    const counter = new PageCounter({ page: 10, total: 12, save });
    counter.step(1);
    counter.step(5);
    expect(counter.page).toBe(12);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save.mock.calls).toEqual([[12]]);
    save.mockResolvedValue(false);
    counter.set(3);
    await counter.flush();
    expect(counter.page).toBe(12);
  });
});

describe('Learning and Bucket list', () => {
  it('reads lessons from pasted lines', () => {
    expect(parseModules('1. Setup\n\n- Loops \n3) Lists')).toEqual(['Setup', 'Loops', 'Lists']);
    expect(parseModules('a\nb\nc', 2)).toHaveLength(2);
    expect([0, 45, 60, 95].map(studyTime)).toEqual(['0m', '45m', '1h', '1h 35m']);
  });

  it('sorts courses both ways without changing the list', () => {
    const courses = [
      { title: 'B', minutesLogged: 5 },
      { title: 'A', minutesLogged: 9 },
    ];
    const names = (isDown, key) => sortCourses(courses, { key, isDown }).map((c) => c.title);
    expect(names(false, 'title')).toEqual(['A', 'B']);
    expect(names(true, 'time')).toEqual(['A', 'B']);
    expect(courses[0].title).toBe('B');
  });

  it('shows how full the savings jar is, in whole centavos', () => {
    const goals = [{ id: 'g', title: 'Trip', savedCentavos: 250_00, targetCentavos: 900_00 }];
    const wish = { savingsGoalId: 'g', costCentavos: 1000_00 };
    expect(bucket.jarProgress(wish, goals)).toMatchObject({ saved: 250_00, percent: 25 });
    expect(bucket.jarProgress({ ...wish, costCentavos: 100_00 }, goals).percent).toBe(100);
    expect(bucket.jarProgress({ savingsGoalId: null }, goals)).toBeNull();
  });

  it('puts wishes without a year last', () => {
    const wishes = [
      { title: 'A' },
      { title: 'B', targetYear: 2029 },
      { title: 'C', targetYear: 2027 },
    ];
    expect(bucket.byYear(wishes).map(({ title }) => title)).toEqual(['C', 'B', 'A']);
  });
});

describe('Reminders', () => {
  it('names the device without anything private', () => {
    const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36';
    expect(deviceLabel(android)).toBe('Pixel 9');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toBe('iPhone or iPad');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0)')).toBe('This browser');
  });

  it('turns the server key into bytes', () => {
    expect([...keyBytes('-_8')]).toEqual([251, 255]);
  });

  it('saves the settings and returns what the server kept', async () => {
    const calls = fakeFetch({ data: { settings: { water: false } } });
    expect(await reminders.save({ water: false })).toEqual({ water: false });
    expect(calls[0]).toMatchObject({ path: '/api/v1/reminders/settings', method: 'PUT' });
  });
});

describe('the whole app', () => {
  it('has a real page for every space and no placeholder', () => {
    const app = readFileSync(path.join(SRC, 'App.svelte'), 'utf8');
    for (const { id } of SPACES) expect(app).toMatch(new RegExp(`['"]?${id}['"]?:`));
    expect(SPACES).toHaveLength(8);
    expect(app).not.toContain('SpaceView');
    expect(filesIn(SRC, /^SpaceView/)).toEqual([]);
  });

  it('has no TypeScript', () => {
    expect(filesIn(path.resolve(SRC, '..', 'tests'), /\.tsx?$/)).toEqual([]);
    expect(filesIn(SRC, /\.tsx?$/)).toEqual([]);
    expect(textOf(filesIn(SRC, /\.svelte$/))).not.toMatch(/<script[^>]*lang=/);
  });

  it('only uses color and shape tokens that are defined', () => {
    const own = textOf(filesIn(SRC, /\.(css|svelte|js)$/));
    const shared = textOf(
      filesIn(path.resolve(SRC, '../../../packages/design-system'), /\.css$/).filter(
        (file) => !file.includes('node_modules')
      )
    );
    const defined = new Set(
      [...`${own}\n${shared}`.matchAll(/(--[\w-]+)['"]?\s*[:=]/g)].map(([, name]) => name)
    );
    const used = new Set([...own.matchAll(/var\((--[\w-]+)\s*\)/g)].map(([, name]) => name));
    expect([...used].filter((name) => !defined.has(name))).toEqual([]);
  });
});
