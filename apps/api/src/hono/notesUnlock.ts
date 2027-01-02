import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { NotesSecurityStore } from '../services/notesStore.ts';
import { NOTES_UNLOCK_TTL_MS, hashUnlockToken } from '../services/pin.ts';
import type { HonoAuthEnv } from './middleware.ts';

export const NOTES_UNLOCK_COOKIE_NAME = 'chestlist_notes_unlock';

/** Sent again on every use, so the browser keeps the cookie as long as the server session. */
export function setUnlockCookie(c: Context, rawToken: string, isProd: boolean): void {
  setCookie(c, NOTES_UNLOCK_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'Lax',
    path: '/',
    maxAge: Math.floor(NOTES_UNLOCK_TTL_MS / 1000),
  });
}

/**
 * Verifies an active, non-expired 10-minute sliding Diary unlock session cookie.
 * Responds `423 NOTES_LOCKED` if missing, revoked, or timed out.
 */
export function createHonoNotesUnlockMiddleware(
  store: NotesSecurityStore,
  isProd: boolean,
  nowFn: () => number = () => Date.now()
): MiddlewareHandler<HonoAuthEnv> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (!auth?.userId) {
      return c.json(
        {
          data: null,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Please sign in to continue.',
          },
        },
        401
      );
    }

    const rawToken = getCookie(c, NOTES_UNLOCK_COOKIE_NAME) ?? '';
    if (!rawToken) {
      return c.json(
        {
          data: null,
          error: {
            code: 'NOTES_LOCKED',
            message: 'Your Private Diary is locked. Enter your 4-digit PIN to continue.',
          },
        },
        423
      );
    }

    try {
      const tokenHash = hashUnlockToken(rawToken);
      const valid = await store.validateAndSlideSession(auth.userId, tokenHash, nowFn());
      if (!valid) {
        deleteCookie(c, NOTES_UNLOCK_COOKIE_NAME, { path: '/' });
        return c.json(
          {
            data: null,
            error: {
              code: 'NOTES_LOCKED',
              message: 'Your Private Diary auto-locked after inactivity. Enter your PIN to unlock.',
            },
          },
          423
        );
      }
      setUnlockCookie(c, rawToken, isProd);
      await next();
    } catch {
      return c.json(
        {
          data: null,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Something went wrong checking your Diary lock.',
          },
        },
        500
      );
    }
  };
}
