import { OFFLINE, GENERIC_ERROR, UserSafeError } from './errors.js';
import { isCurrentPassword, isSupabaseConfigured, setKeepSignedIn, supabase } from './supabase.js';

const NOT_CONFIGURED = 'Accounts are not connected on this copy of Chestlist yet.';

const PROVIDERS = ['google', 'apple'];

/** Providers must be turned on in Supabase first, so only the listed ones get a button. */
export const parseProviders = (raw) =>
  (raw ?? '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter((p) => PROVIDERS.includes(p));

export const OAUTH_PROVIDERS = parseProviders(import.meta.env.VITE_ENABLED_OAUTH_PROVIDERS);

/** New accounts are closed unless this is "true" (ADR-067). Supabase enforces it; this hides the pages. */
export const SIGNUPS_OPEN = import.meta.env.VITE_SIGNUPS_OPEN === 'true';

function requireClient() {
  if (!isSupabaseConfigured) throw new UserSafeError(NOT_CONFIGURED);
  return supabase.auth;
}

const isOffline = (error) => error?.name === 'AuthRetryableFetchError';

function fail(where, error) {
  if (isOffline(error)) throw new UserSafeError(OFFLINE);
  console.error(`[Chestlist][${where}]`, error?.code ?? error?.name);
  throw new UserSafeError(GENERIC_ERROR);
}

const MAX_TRIES = 5;
const LOCK_MS = 60_000;
let failedTries = 0;
let lockedUntil = 0;

/** Seconds left before another login is allowed, or 0. */
export const lockoutSeconds = () => Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));

export async function logIn({ email, password, keepSignedIn }) {
  const auth = requireClient();
  if (lockoutSeconds() > 0) {
    throw new UserSafeError(`Too many failed attempts. Try again in ${lockoutSeconds()}s.`);
  }
  setKeepSignedIn(keepSignedIn);
  const { error } = await auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (!error) {
    failedTries = 0;
    return;
  }
  if (error.code === 'email_not_confirmed') {
    throw new UserSafeError(
      'Please confirm your email with the link in your inbox before logging in.'
    );
  }
  if (error.code !== 'invalid_credentials') fail('logIn', error);
  failedTries += 1;
  if (failedTries >= MAX_TRIES) {
    failedTries = 0;
    lockedUntil = Date.now() + LOCK_MS;
    throw new UserSafeError('Too many failed attempts. Locked for 60 seconds.');
  }
  throw new UserSafeError('Email or password is incorrect. Try again.');
}

export async function continueWith(provider, { keepSignedIn = false } = {}) {
  const auth = requireClient();
  setKeepSignedIn(keepSignedIn);
  const { error } = await auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin },
  });
  if (error) fail('continueWith', error);
}

export async function sendPasswordReset(email) {
  const auth = requireClient();
  const { error } = await auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: window.location.origin,
  });
  if (error) fail('sendPasswordReset', error);
}

/** Saves a new password from an emailed link, then logs out every other device. */
export async function saveNewPassword(password) {
  const auth = requireClient();
  const { error } = await auth.updateUser({ password });
  if (error?.code === 'same_password') {
    throw new UserSafeError('That is already your password. Please choose a different one.');
  }
  if (error?.code === 'weak_password') {
    throw new UserSafeError('That password is too easy to guess. Please choose a longer one.');
  }
  if (error?.name === 'AuthSessionMissingError') {
    throw new UserSafeError('This link has expired. Ask for a new one from the login page.');
  }
  if (error) fail('saveNewPassword', error);
  // The password is saved either way, so a problem here must not look like a failure.
  await auth.signOut({ scope: 'others' }).catch(() => undefined);
}

/** Changes the password of a signed-in person, after checking the one they have now. */
export async function changePassword(current, next) {
  const { data } = await requireClient().getUser();
  const isRight = data.user?.email ? await isCurrentPassword(data.user.email, current) : null;
  if (isRight === null) {
    throw new UserSafeError('Could not check your current password. Please try again in a minute.');
  }
  if (!isRight) throw new UserSafeError('Your current password is not correct.');
  await saveNewPassword(next);
}

/**
 * Creates the account. The jar, first account and theme travel as sign-up details; the profile and
 * accounts are made from them the first time the account opens, as in the React app.
 */
export async function signUp({
  name,
  email,
  password,
  theme,
  spendingStyle,
  jarName,
  firstAccount,
}) {
  const auth = requireClient();
  const { data, error } = await auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: {
        display_name: name.trim(),
        theme,
        spending_style: spendingStyle,
        alkansya_name: jarName.trim() || 'My Alkansya',
        first_account: firstAccount,
      },
    },
  });
  if (error?.code === 'user_already_exists' || error?.code === 'email_exists') {
    throw new UserSafeError('That email is already in use.');
  }
  if (error?.code === 'signup_disabled') {
    throw new UserSafeError('New accounts are closed for now.');
  }
  if (error) fail('signUp', error);
  // With email confirmation on, Supabase answers a known email with an empty identity list.
  if (data.user?.identities?.length === 0) throw new UserSafeError('That email is already in use.');
  return { needsConfirmation: !data.session };
}

/** What logging out removes from this browser (ADR-067). Same list as the React app. */
const PRIVATE_KEYS =
  /^chestlist_(fb_|last_account_|ai_reads_|checkin_offline_|instant_songs_|spotify_(session|pkce|handoff|taste)_)/;

export async function logOut() {
  const auth = requireClient();
  const { data } = await auth.getSession();
  if (data.session) {
    // Lock the diary on the server too, so its cookie does not outlive the login.
    await fetch('/api/v1/notes/lock', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Authorization: `Bearer ${data.session.access_token}` },
      signal: AbortSignal.timeout(4000),
    }).catch(() => undefined);
  }
  const { error } = await auth.signOut();
  // Supabase keeps the login on this device when it cannot reach the server, so end it here as well.
  if (error) await auth.signOut({ scope: 'local' });
  for (const key of Object.keys(window.localStorage)) {
    if (PRIVATE_KEYS.test(key)) window.localStorage.removeItem(key);
  }
}
