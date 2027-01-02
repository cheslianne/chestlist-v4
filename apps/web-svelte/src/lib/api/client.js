import { OFFLINE, UserSafeError } from '../errors.js';
import { supabase } from '../supabase.js';

/** An answer from the server that says what went wrong in words the person can read. */
export class ApiError extends UserSafeError {
  constructor(message, { status, code, data = null } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data; // such as how long a PIN is locked
  }
}

export const UNCONFIRMED =
  'The connection dropped before Chestlist heard back. Refresh to see if it was saved before you try again.';
const NOT_DEPLOYED = 'Chestlist is being updated. Please try again in a few minutes.';
const SIGNED_OUT = 'Please log in to continue.';

export async function accessToken() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ApiError(SIGNED_OUT, { status: 401 });
  return data.session.access_token;
}

async function send(path, { method = 'GET', body, key, signal }) {
  const response = await fetch(path, {
    method,
    signal,
    credentials: 'include',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(key && { 'Idempotency-Key': key }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  if (response.ok && answer) return answer;
  const { code, message } = typeof answer?.error === 'object' ? (answer.error ?? {}) : {};
  if (response.status === 501) {
    throw new ApiError(message ?? NOT_DEPLOYED, { status: 501, code });
  }
  throw new ApiError(message || 'Chestlist could not do that right now. Please try again.', {
    status: response.status,
    code,
    data: answer?.data,
  });
}

/** Calls `/api/v1` and returns the `data` of its `{ data, error }` answer. */
export async function api(path, options = {}) {
  try {
    return (await send(`/api/v1${path}`, options)).data;
  } catch (error) {
    if (error instanceof TypeError) throw new ApiError(OFFLINE, { code: 'OFFLINE' });
    throw error;
  }
}

/** Calls an older `/api` route that answers without the envelope. */
export const rawApi = (path, options) => send(`/api${path}`, options);

/**
 * Saves money. With `key` the server answers a repeat with the first result, so one lost answer is
 * asked for again. Without it nothing is repeated, because the first try may have gone through.
 */
export async function saveMoney(path, { method = 'POST', body, key } = {}) {
  const attempt = () => send(`/api/v1/finances${path}`, { method, body, key });
  try {
    return (await attempt()).data;
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  try {
    if (key) return (await attempt()).data;
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  throw new ApiError(UNCONFIRMED, { code: 'OFFLINE' });
}
