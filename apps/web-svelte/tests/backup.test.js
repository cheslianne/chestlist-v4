import { fakeFetch } from './helpers/browser.js';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ rows: {}, broken: null, code: 'X' }));

vi.mock('../src/lib/supabase.js', () => {
  const query = (table) => {
    let range = [0, 999];
    let isOne = false;
    const q = new Proxy(
      {},
      {
        get: (_, name) => {
          if (name === 'then') {
            const rows = (db.rows[table] ?? []).slice(range[0], range[1] + 1);
            const error = table === db.broken ? { code: db.code } : null;
            return (done) => done({ data: isOne ? (rows[0] ?? null) : rows, error });
          }
          return (...args) => {
            if (name === 'range') range = args;
            if (name === 'maybeSingle') isOne = true;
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

const { TABLES, readBackup } = await import('../src/lib/settings/backup.js');

const SUPABASE = path.resolve(import.meta.dirname, '../../../supabase');
const sql = readdirSync(SUPABASE, { recursive: true })
  .filter((file) => file.endsWith('.sql'))
  .map((file) => readFileSync(path.join(SUPABASE, file), 'utf8'))
  .join('\n');

/** Tables read through the server, or as money, and the ones left out with the reason. */
const ELSEWHERE = {
  finances: [
    'profiles',
    'accounts',
    'transactions',
    'savings_goals',
    'goal_deposits',
    'debts',
    'debt_payments',
    'categories',
    'subcategories',
    'learned_category_rules',
  ],
  server: [
    'daily_checkins',
    'daily_movement',
    'fitness_activities',
    'fitness_settings',
    'cycle_logs',
    'cycle_settings',
    'achievements',
    'cravings',
    'future_letters',
    'reminder_settings',
  ],
  diary: ['diary_entries', 'notes_security', 'notes_unlock_sessions'],
  keysAndBookkeeping: [
    'app_secrets',
    'calendar_feeds',
    'health_integrations',
    'health_sync_tokens',
    'push_subscriptions',
    'reminder_log',
    'usage_counters',
  ],
  sameForEveryone: ['closet_items'],
};

describe('the data export', () => {
  beforeEach(() => {
    db.rows = {};
    db.broken = null;
    fakeFetch({ data: { checkins: [{ logDate: '2026-05-06' }], workouts: [] } });
  });

  it('accounts for every table in the database', () => {
    const created = new Set(
      [...sql.matchAll(/^\s*create table (?:if not exists )?(?:public\.)?(\w+)/gim)].map(
        ([, name]) => name
      )
    );
    const known = new Set([
      ...Object.values(TABLES).flatMap(Object.keys),
      ...Object.values(ELSEWHERE).flat(),
    ]);
    expect(created.size).toBeGreaterThan(50);
    expect([...created].filter((name) => !known.has(name))).toEqual([]);
    expect([...known].filter((name) => !created.has(name))).toEqual([]);
  });

  it('has every space, past the first 1,000 rows, without what was deleted', async () => {
    db.rows = {
      profiles: [{ id: 'u' }],
      tasks: [{ id: 'kept' }, { id: 'gone', deleted_at: '2026-01-01' }],
      habit_logs: Array.from({ length: 1500 }, (_, id) => ({ id })),
      books: [{ id: 'b', started_on: '2024-02-01' }],
      memory_photos: [{ id: 'p' }],
    };
    const backup = await readBackup('u');
    expect(backup.profile).toEqual({ id: 'u' });
    expect(backup.planner.tasks).toEqual([{ id: 'kept' }]);
    expect(backup.planner.habit_logs).toHaveLength(1500);
    expect(backup.library.books).toHaveLength(1);
    expect(backup.bookshelf.memory_photos).toHaveLength(1);
    expect(backup.checkins).toHaveLength(1);
    expect(backup.notIncluded).toContain('Diary entries');
  });

  it('fails as a whole when one part cannot be read', async () => {
    db.broken = 'daily_energy_logs';
    db.code = '42501';
    await expect(readBackup('u')).rejects.toThrow();
  });

  it('treats a table this database does not have as empty', async () => {
    db.broken = 'calm_reset_snapshots';
    db.code = 'PGRST205';
    expect((await readBackup('u')).companion.calm_reset_snapshots).toEqual([]);
  });
});
