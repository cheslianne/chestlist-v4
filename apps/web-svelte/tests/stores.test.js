import { storage, fakeFetch } from './helpers/browser.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rows: {}, inserted: [] }));

vi.mock('../src/lib/supabase.js', () => {
  /** A query that answers with the rows of its table, whatever it is asked. */
  const query = (table) => {
    let answer = { data: db.rows[table] ?? [], error: null };
    const q = new Proxy(
      {},
      {
        get: (_, name) => {
          if (name === 'then') return (done) => done(answer);
          return (value) => {
            if (name === 'insert' || name === 'upsert') {
              db.inserted.push({ table, ...value });
              db.rows[table] = [...(db.rows[table] ?? []), value];
              answer = { data: value, error: null };
            }
            if (name === 'maybeSingle') {
              answer = { data: db.rows[table]?.[0] ?? null, error: null };
            }
            return q;
          };
        },
      }
    );
    return q;
  };
  return {
    supabase: {
      from: query,
      auth: { getSession: async () => ({ data: { session: { access_token: 'fixture' } } }) },
    },
  };
});

const { Resource, clearResources } = await import('../src/lib/stores/resource.svelte.js');
const { api, saveMoney } = await import('../src/lib/api/client.js');
const { fetchCheckin, saveCheckin, sendWaitingCheckins } =
  await import('../src/lib/api/checkins.js');
const { accountType, missingAccounts, newProfile, prepareAccount } =
  await import('../src/lib/api/setup.js');
const { money } = await import('../src/lib/stores/money.svelte.js');
const { clock } = await import('../src/lib/stores/clock.svelte.js');
const { focusTimer } = await import('../src/lib/stores/focus-timer.svelte.js');
const { arrangeTasks, plannerDay, saveDayNotes } =
  await import('../src/lib/stores/planner.svelte.js');

const OFFLINE = new TypeError('Failed to fetch');
const user = {
  id: 'u1',
  email: 'fixture@example.com',
  user_metadata: {
    display_name: 'Mika',
    theme: 'Sage',
    alkansya_name: 'Rainy days',
    first_account: { name: 'GCash', type: 'E-wallet', startingBalanceCentavos: 150_050 },
  },
};

beforeEach(() => {
  storage.clear();
  db.rows = {};
  db.inserted = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('a resource', () => {
  it('drops a late answer for an older key', async () => {
    const answers = {};
    const resource = new Resource((key) => new Promise((done) => (answers[key] = done)));
    const first = resource.load('old');
    const second = resource.load('new');
    answers.new('new data');
    answers.old('old data');
    await Promise.all([first, second]);
    expect(resource.data).toBe('new data');
  });

  it('keeps what is on screen when a refresh fails, and forgets it on logout', async () => {
    const read = vi.fn().mockResolvedValueOnce('kept').mockRejectedValueOnce(new Error('no'));
    const resource = new Resource(read);
    await resource.load();
    await resource.refresh();
    expect(resource.data).toBe('kept');
    expect(resource.error).toBeTruthy();
    clearResources();
    expect([resource.data, resource.key]).toEqual([null, null]);
  });
});

describe('the API client', () => {
  it('sends the login and opens the envelope', async () => {
    const calls = fakeFetch({ data: { ok: true }, error: null });
    expect(await api('/planner/tasks')).toEqual({ ok: true });
    expect(calls[0].path).toBe('/api/v1/planner/tasks');
    expect(calls[0].headers.Authorization).toBe('Bearer fixture');
  });

  it("shows the server's own words", async () => {
    fakeFetch({ status: 422, body: { error: { code: 'NOPE', message: 'Pick a later date.' } } });
    await expect(api('/x')).rejects.toMatchObject({
      message: 'Pick a later date.',
      code: 'NOPE',
      status: 422,
    });
  });

  it('repeats a lost money request only when it has a key', async () => {
    const withKey = fakeFetch(OFFLINE, { data: 'saved' });
    expect(await saveMoney('/x', { body: {}, key: 'k1' })).toBe('saved');
    expect(withKey.map((call) => call.headers['Idempotency-Key'])).toEqual(['k1', 'k1']);
    const without = fakeFetch(OFFLINE);
    await expect(saveMoney('/x', { body: {} })).rejects.toMatchObject({ code: 'OFFLINE' });
    expect(without).toHaveLength(1);
  });
});

describe('a new account', () => {
  it('gets its profile, savings jar and first account, once', async () => {
    await Promise.all([prepareAccount(user), prepareAccount(user)]);
    await prepareAccount(user);
    const made = db.inserted.filter((row) => row.table === 'accounts');
    expect(db.inserted.filter((row) => row.table === 'profiles')).toHaveLength(1);
    expect(made.map((a) => [a.name, a.type, a.opening_balance_centavos])).toEqual([
      ['Rainy days', 'cash_stash', 0],
      ['GCash', 'ewallet', 150_050],
    ]);
  });

  it('finishes a setup that stopped halfway', () => {
    const jar = { name: 'Rainy days', nickname: 'Alkansya', type: 'cash_stash' };
    expect(missingAccounts(user, [jar], '2027-01-06').map((a) => a.name)).toEqual(['GCash']);
  });

  it('never trusts a balance that is not whole centavos', () => {
    for (const bad of [10.5, -1, 'lots', undefined]) {
      const meta = { first_account: { name: 'X', startingBalanceCentavos: bad } };
      const [, first] = missingAccounts({ id: 'u', user_metadata: meta }, [], '2027-01-06');
      expect(first.opening_balance_centavos, String(bad)).toBe(0);
    }
  });

  it('works without any sign-up details', () => {
    const bare = { id: 'u', email: 'mika@example.com' };
    expect(newProfile(bare)).toMatchObject({ display_name: 'mika', weekly_budget_centavos: 0 });
    expect(missingAccounts(bare, [], '2027-01-06').map((a) => a.name)).toEqual(['My Alkansya']);
    expect(['E-wallet', 'Cash', 'nope'].map(accountType)).toEqual([
      'ewallet',
      'cash_stash',
      'bank',
    ]);
  });
});

describe('the money store', () => {
  const expense = (id, amount, date) => ({
    id,
    type: 'expense',
    amount_centavos: amount,
    description: id,
    category: 'food',
    occurred_at: `${date}T12:00:00+08:00`,
  });

  it('counts this week in whole centavos and drops everything on logout', async () => {
    db.rows = {
      transactions: [
        expense('a', 10, clock.today),
        expense('b', 20, clock.today),
        expense('c', 99_999, '2020-01-01'),
      ],
    };
    await money.open('u1', { weekly_budget_centavos: 100_000, category_limits: { food: 5000 } });
    expect(money.status).toBe('ready');
    expect(money.week).toMatchObject({ spentCentavos: 30, leftCentavos: 99_970 });
    expect(money.limits).toEqual({ food: 5000 });
    money.close();
    expect([money.expenses, money.weeklyBudgetCentavos, money.status]).toEqual([[], 0, 'idle']);
  });

  it('refuses an amount that is not whole centavos', async () => {
    await money.open('u1', {});
    const [category] = money.categories;
    await expect(
      money.addExpense({ title: 'x', amountCentavos: 10.5, category, date: clock.today })
    ).rejects.toThrow('greater than ₱0');
    expect(db.inserted).toEqual([]);
  });
});

describe('check-ins without a connection', () => {
  const save = (n) => ({ date: '2027-01-06', part: 'edit', highlight: `note ${n}` });

  it('wait on this device and are sent in order', async () => {
    fakeFetch(OFFLINE);
    expect(await saveCheckin(save(1))).toMatchObject({ queued: true });
    await saveCheckin(save(2));
    expect((await fetchCheckin('2027-01-06')).offline).toBe(true);
    expect(await sendWaitingCheckins()).toBe(0);

    const calls = fakeFetch({ data: {} });
    expect(await sendWaitingCheckins()).toBe(2);
    expect(calls.map((call) => call.body.highlight)).toEqual(['note 1', 'note 2']);
    expect(await sendWaitingCheckins()).toBe(0);
  });

  it('drop only what the server calls invalid', async () => {
    fakeFetch(OFFLINE);
    await saveCheckin(save(1));
    fakeFetch({ status: 500, body: {} });
    await sendWaitingCheckins();
    const calls = fakeFetch({ status: 400, body: {} });
    expect(await sendWaitingCheckins()).toBe(0);
    await sendWaitingCheckins();
    expect(calls).toHaveLength(1);
  });
});

it('the focus timer counts from the clock, even in a tab that slept', () => {
  vi.useFakeTimers({ now: new Date('2027-01-06T01:00:00Z') });
  focusTimer.reset(25);
  focusTimer.start();
  vi.setSystemTime(new Date('2027-01-06T01:10:00Z'));
  focusTimer.pause();
  expect(focusTimer.elapsed).toBe(600);
  focusTimer.start();
  vi.advanceTimersByTime(20 * 60_000);
  expect([focusTimer.isDone, focusTimer.isRunning, focusTimer.elapsed]).toEqual([
    true,
    false,
    1500,
  ]);
  vi.useRealTimers();
});

it('arranging tasks saves one move after another and reads the list once', async () => {
  fakeFetch({ data: { tasks: [{ id: 't', title: 'Read', sortOrder: 0 }] } });
  await plannerDay.load('2027-01-06');
  const calls = fakeFetch({ data: { tasks: [] } });
  const first = arrangeTasks([{ id: 't', sortOrder: 1 }]);
  const last = arrangeTasks([{ id: 't', sortOrder: 2 }]);
  expect(plannerDay.data.tasks[0].sortOrder).toBe(2);
  await Promise.all([first, last]);
  expect(calls.map((call) => call.body?.sortOrder)).toEqual([1, 2, undefined]);
});

describe('notes and end of day', () => {
  const empty = { dailyNotes: '', eodWin: '', eodGratitude: '', eodTomorrowPlan: '' };
  const later = '2099-01-01';
  beforeEach(() => plannerDay.clear());

  it('sends only what changed and lists the first thing on the next day', async () => {
    const calls = fakeFetch({ data: {} });
    const next = { ...empty, eodTomorrowPlan: 'Tidy up bed' };
    expect(await saveDayNotes(later, empty, next)).toContain('Tidy up bed');
    expect(calls.map(({ method, body }) => [method, body])).toEqual([
      ['PUT', { eodTomorrowPlan: 'Tidy up bed' }],
      [
        'POST',
        {
          title: 'Tidy up bed',
          priority: 'high',
          scheduledDate: '2099-01-02',
          dueDate: '2099-01-02',
        },
      ],
    ]);
  });

  it('makes no task for other notes or for a day that has passed', async () => {
    const calls = fakeFetch({ data: {} });
    await saveDayNotes(later, empty, { ...empty, eodWin: 'Walked' });
    await saveDayNotes('2020-01-01', empty, { ...empty, eodTomorrowPlan: 'Tidy up bed' });
    expect(calls.map(({ method }) => method)).toEqual(['PUT', 'PUT']);
  });

  it('keeps the saved notes when the task cannot be added', async () => {
    fakeFetch({ data: {} }, { status: 500, body: {} });
    const message = await saveDayNotes(later, empty, { ...empty, eodTomorrowPlan: 'Tidy up bed' });
    expect(message).toContain('was not added');
  });
});
