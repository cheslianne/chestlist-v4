import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export const isSupabaseConfigured =
  /^https?:\/\//.test(url) && URL.canParse(url) && anonKey !== '' && !/^your[-_]/i.test(anonKey);

/** What an emailed link says in the address. Supabase clears it, so it is read before the client starts. */
export function readAuthLink(href) {
  if (!URL.canParse(href)) return null;
  const hash = new URLSearchParams(new URL(href).hash.slice(1));
  if (hash.get('error_code') === 'otp_expired') return 'expired';
  return hash.get('type') === 'recovery' ? 'recovery' : null;
}

export const openedAuthLink = readAuthLink(window.location.href);

const KEEP_KEY = 'chestlist_keep_signed_in';

/** "Keep me signed in" off means the login ends with the tab. Call before signing in. */
export function setKeepSignedIn(keep) {
  try {
    window.localStorage.setItem(KEEP_KEY, String(keep));
  } catch {
    // Storage is blocked, so nothing can be kept either way.
  }
}

export const authStorage = {
  getItem: (key) => window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key),
  setItem: (key, value) => {
    const keep = window.localStorage.getItem(KEEP_KEY) === 'true';
    (keep ? window.localStorage : window.sessionStorage).setItem(key, value);
    (keep ? window.sessionStorage : window.localStorage).removeItem(key);
  },
  removeItem: (key) => {
    window.sessionStorage.removeItem(key);
    window.localStorage.removeItem(key);
  },
};

/** Checks a password without touching the current login. Null means it could not be checked. */
export async function isCurrentPassword(email, password) {
  const check = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      storageKey: 'chestlist-password-check',
    },
  });
  const { error } = await check.auth.signInWithPassword({ email, password });
  if (error) return error.code === 'invalid_credentials' ? false : null;
  await check.auth.signOut({ scope: 'local' }).catch(() => undefined);
  return true;
}

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, { auth: { storage: authStorage } })
  : null;
