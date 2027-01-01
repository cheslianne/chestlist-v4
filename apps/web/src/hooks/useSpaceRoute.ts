import { useEffect, useRef } from 'react';
import { isFrontDoorPath } from './useFrontDoor';
import { buildSpacePath, parseSpaceRoute, type SpaceRoute } from '../lib/spaceRoutes';

const TITLES: Record<SpaceRoute['space'], string> = {
  overview: 'Overview',
  planner: 'Planner',
  'energy-cycle': 'Energy & Cycle',
  finances: 'Finances',
  keepsakes: 'Keepsakes',
  library: 'Library',
  learning: 'Learning',
  'bucket-list': 'Bucket list',
};

/**
 * Keeps the address bar in step with the open space and sub-tab (ADR-044), so refresh keeps
 * your place, pages can be bookmarked, and the browser Back button moves between spaces.
 * Read the starting route with `parseSpaceRoute(window.location.pathname)` when creating state.
 */
export function useSpaceRoute(
  current: SpaceRoute,
  onNavigate: (route: SpaceRoute) => void,
  /** Signed-out pages own the address bar, see `useFrontDoor`. */
  enabled = true
) {
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  const path = buildSpacePath(current);

  // State changed in the app: record it as a new history entry.
  useEffect(() => {
    if (!enabled) return;
    if (window.location.pathname !== path) {
      // Coming from the login page: replace it, so Back never returns a signed-in person there.
      const method = isFrontDoorPath(window.location.pathname) ? 'replaceState' : 'pushState';
      window.history[method]({}, '', `${path}${window.location.search}${window.location.hash}`);
    }
    document.title = `${TITLES[current.space]} | Chestlist`;
  }, [path, current.space, enabled]);

  // Back/Forward: follow the address bar.
  useEffect(() => {
    if (!enabled) return;
    const onPopState = () => onNavigateRef.current(parseSpaceRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [enabled]);
}
