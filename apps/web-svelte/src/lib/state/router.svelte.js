import { navigateWithViewTransition } from '@chestlist/design-system/motion';
import { flushSync } from 'svelte';

export const route = $state({ path: window.location.pathname });

window.addEventListener('popstate', () => {
  route.path = window.location.pathname;
});

/**
 * Opens a page at a real address. `focusMain` moves keyboard and screen reader focus to the new
 * page, for links that replace everything on screen.
 */
export async function goTo(
  path,
  { replace = false, direction = 'forward', focusMain = false } = {}
) {
  if (path === route.path) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  await navigateWithViewTransition(() => {
    // The transition starts a moment later. If Back was pressed by then, the address has the last word.
    if (window.location.pathname !== path) return;
    flushSync(() => {
      route.path = path;
    });
    window.scrollTo(0, 0);
    if (focusMain) document.querySelector('main')?.focus({ preventScroll: true });
  }, direction);
}

/** Click handler for real links: opens in place, but leaves new-tab clicks to the browser. */
export const follow = (options) => (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  event.preventDefault();
  void goTo(new URL(event.currentTarget.href).pathname, options);
};
