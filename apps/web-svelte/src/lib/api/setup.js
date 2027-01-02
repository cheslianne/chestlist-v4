import { getManilaDateString } from '@chestlist/domain/dates';
import { noonOn } from '../finance/ledger.js';
import { normalizeTheme } from '../themes.js';
import { supabase } from '../supabase.js';
import { READ, insertRow, run } from './tables.js';

/**
 * The first time an account opens, its profile, savings jar and first account are made from what was
 * typed at sign-up. Every step checks first, so a stop halfway is finished on the next open.
 */

const pendingKey = (userId) => `chestlist_prov_pending_${userId}`;

const isPending = (userId) => window.localStorage.getItem(pendingKey(userId)) === '1';
const setPending = (userId, pending) => {
  if (pending) window.localStorage.setItem(pendingKey(userId), '1');
  else window.localStorage.removeItem(pendingKey(userId));
};

const ACCOUNT_TYPES = ['bank', 'ewallet', 'digital_bank', 'cash_stash'];

/** Sign-up pages have written types as "E-wallet" and as "ewallet". */
export function accountType(value) {
  const key = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (key === 'e_wallet') return 'ewallet';
  if (key === 'cash') return 'cash_stash';
  return ACCOUNT_TYPES.includes(key) ? key : 'bank';
}

export function newProfile(user) {
  const meta = user.user_metadata ?? {};
  return {
    id: user.id,
    email: user.email ?? '',
    display_name:
      meta.display_name || meta.full_name || user.email?.split('@')[0] || 'Chestlist User',
    theme: normalizeTheme(meta.theme),
    spending_style: meta.spending_style || 'I plan ahead',
    song_language: 'mixed',
    timezone: 'Asia/Manila',
    weekly_budget_centavos: 0,
    category_limits: {},
    song_feedback: [],
    recorded_reference_numbers: [],
  };
}

const sameName = (a, b) => String(a).trim().toLowerCase() === b.trim().toLowerCase();

/** The accounts a new person still needs: the savings jar, then the one named at sign-up. */
export function missingAccounts(user, existing, today) {
  const meta = user.user_metadata ?? {};
  const base = {
    user_id: user.id,
    last4: null,
    is_archived: false,
    text_color: '#3A2E33',
    balance_confirmed_at: noonOn(today),
    last_confirmed_date: today,
  };
  const wanted = [];

  const jarName = String(meta.alkansya_name ?? '').trim() || 'My Alkansya';
  const hasJar = existing.some(
    (a) => a.nickname === 'Alkansya' || (a.type === 'cash_stash' && sameName(a.name, jarName))
  );
  if (!hasJar) {
    wanted.push({
      ...base,
      name: jarName,
      nickname: 'Alkansya',
      type: 'cash_stash',
      opening_balance_centavos: 0,
      card_color: '#FFD9E1',
      icon: 'piggy',
    });
  }

  const first = meta.first_account;
  const firstName = String(first?.name ?? '').trim();
  const type = accountType(first?.type ?? 'ewallet');
  if (firstName && !existing.some((a) => a.type === type && sameName(a.name, firstName))) {
    const opening = Number(first.startingBalanceCentavos);
    wanted.push({
      ...base,
      name: firstName,
      nickname: null,
      type,
      opening_balance_centavos: Number.isSafeInteger(opening) && opening > 0 ? opening : 0,
      card_color: '#D9EDD8',
      icon: 'wallet',
    });
  }
  return wanted.map((account, at) => ({ ...account, sort_order: existing.length + at }));
}

async function prepare(user) {
  let profile = await READ.profile(user.id);
  if (!profile) {
    setPending(user.id, true);
    await run(
      supabase
        .from('profiles')
        .upsert(newProfile(user), { onConflict: 'id', ignoreDuplicates: true })
    );
    profile = await READ.profile(user.id);
  }

  const accounts = await run(
    supabase.from('accounts').select('id,name,nickname,type').eq('user_id', user.id)
  );
  if (isPending(user.id) || accounts.length === 0) {
    setPending(user.id, true);
    for (const account of missingAccounts(user, accounts, getManilaDateString())) {
      await insertRow('accounts', { id: crypto.randomUUID(), ...account });
    }
    setPending(user.id, false);
  }
  return profile;
}

const running = new Map();

/** Returns the profile. Two calls at once share one run, so nothing is made twice. */
export function prepareAccount(user) {
  if (!running.has(user.id)) {
    running.set(
      user.id,
      prepare(user).finally(() => running.delete(user.id))
    );
  }
  return running.get(user.id);
}
