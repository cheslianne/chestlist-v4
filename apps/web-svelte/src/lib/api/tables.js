import { GENERIC_ERROR, OFFLINE, UserSafeError } from '../errors.js';
import { supabase } from '../supabase.js';

/** The person's own rows, read straight from Supabase. Row level security keeps them private. */

const PAGE = 1000;

function unwrap({ data, error }) {
  if (!error) return data;
  console.error('[Chestlist][tables]', error.code || error.message);
  const isOffline = /failed to fetch|networkerror|load failed/i.test(error.message ?? '');
  throw Object.assign(new UserSafeError(isOffline ? OFFLINE : GENERIC_ERROR), {
    code: error.code,
  });
}

/** Runs one query and returns its rows, or throws an error that is safe to show. */
export const run = async (query) => unwrap(await query);

/** Supabase stops at 1,000 rows without a word, which would drop old spending from the balances. */
export async function readAll(page) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const next = unwrap(await page(from, from + PAGE - 1));
    rows.push(...next);
    if (next.length < PAGE) return rows;
  }
}

const everyRow = (table, userId) =>
  readAll((from, to) =>
    supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
  );

/** Every row of a table, for the export. `order` has to name each row once. */
export const everyRowBy = (table, userId, order) =>
  readAll((from, to) =>
    order
      .reduce(
        (query, column) => query.order(column),
        supabase.from(table).select('*').eq('user_id', userId)
      )
      .range(from, to)
  );

const ownAndBuiltIn = (table, userId) =>
  run(
    supabase
      .from(table)
      .select('*')
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order('sort_order', { ascending: true })
  );

export const READ = {
  profile: (userId) => run(supabase.from('profiles').select('*').eq('id', userId).maybeSingle()),
  accounts: (userId) =>
    run(
      supabase
        .from('accounts')
        .select('*')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true })
    ),
  transactions: (userId) =>
    readAll((from, to) =>
      supabase
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    ),
  goals: (userId) => everyRow('savings_goals', userId),
  deposits: (userId) => everyRow('goal_deposits', userId),
  debts: (userId) => everyRow('debts', userId),
  payments: (userId) => everyRow('debt_payments', userId),
  categories: (userId) => ownAndBuiltIn('categories', userId),
  subcategories: (userId) => ownAndBuiltIn('subcategories', userId),
  rules: (userId) => run(supabase.from('learned_category_rules').select('*').eq('user_id', userId)),
};

export const insertRow = (table, row) => run(supabase.from(table).insert(row).select().single());

export const upsertRows = (table, rows) =>
  run(supabase.from(table).upsert(rows, { onConflict: 'id' }));

export const updateRow = (table, userId, id, fields) =>
  run(supabase.from(table).update(fields).eq('id', id).eq('user_id', userId));

export const updateRows = (table, userId, ids, fields) =>
  run(supabase.from(table).update(fields).in('id', ids).eq('user_id', userId));

export const deleteRow = (table, userId, id) =>
  run(supabase.from(table).delete().eq('id', id).eq('user_id', userId));

export const updateProfile = (userId, fields) =>
  run(supabase.from('profiles').update(fields).eq('id', userId));
