import { useCallback, useEffect, useState } from 'react';
import { SIGNUPS_OPEN } from '../lib/authProviders';

export type FrontDoorView = 'landing' | 'login' | 'signup';

const PATH: Record<FrontDoorView, string> = { landing: '/', login: '/login', signup: '/signup' };

const TITLE: Record<FrontDoorView, string> = {
  landing: 'Chestlist: your allowance, day and diary in one place',
  login: 'Log in | Chestlist',
  signup: 'Create an account | Chestlist',
};

/** Which signed-out page a path names. `/signup` is Landing while new accounts are closed. */
export function parseFrontDoorPath(pathname: string, signupsOpen = SIGNUPS_OPEN): FrontDoorView {
  const first = pathname.split('/').filter(Boolean)[0];
  if (first === 'login') return 'login';
  if (first === 'signup' && signupsOpen) return 'signup';
  return 'landing';
}

export const isFrontDoorPath = (pathname: string) => /^\/(login|signup)\/?$/.test(pathname);

/**
 * Signed-out pages have real addresses (ADR-082), so the browser's Back button, a refresh and a
 * bookmark all work, and each one names itself in the tab.
 */
export function useFrontDoor(isSignedOut: boolean) {
  const [view, setView] = useState<FrontDoorView>(() =>
    parseFrontDoorPath(window.location.pathname)
  );

  const go = useCallback((next: FrontDoorView, replace = false) => {
    if (window.location.pathname !== PATH[next]) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', PATH[next]);
    }
    setView(next);
    window.scrollTo?.(0, 0);
  }, []);

  useEffect(() => {
    if (!isSignedOut) return;
    document.title = TITLE[view];
  }, [isSignedOut, view]);

  useEffect(() => {
    if (!isSignedOut) return;
    const onPopState = () => setView(parseFrontDoorPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isSignedOut]);

  return { view, go };
}
