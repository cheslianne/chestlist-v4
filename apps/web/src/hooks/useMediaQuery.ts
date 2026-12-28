import { useSyncExternalStore } from 'react';

/** Below Tailwind's `sm`: one-column phone layouts. */
export const PHONE_QUERY = '(max-width: 639.98px)';
/** Below Tailwind's `lg`: the laptop two-column layouts have not started yet. */
export const BELOW_LAPTOP_QUERY = '(max-width: 1023.98px)';

/** True while the media query matches. False where `matchMedia` is missing (tests, server render). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false
  );
}
