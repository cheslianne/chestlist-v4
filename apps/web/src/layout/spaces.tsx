import * as React from 'react';
import type { PrimarySpace } from '@chestlist/domain/types';

/** Each space is its own file, fetched when it is first opened (ADR-078). */
const load = {
  overview: () => import('../views/overview/OverviewView'),
  planner: () => import('../views/planner/PlannerView'),
  'energy-cycle': () => import('../views/energy-cycle/EnergyCycleView'),
  finances: () => import('../views/finances/FinancesView'),
  keepsakes: () => import('../views/keepsakes/KeepsakesView'),
  library: () => import('../views/library/LibraryView'),
  learning: () => import('../views/learning/LearningView'),
  'bucket-list': () => import('../views/bucket-list/BucketListView'),
} satisfies Record<PrimarySpace, () => Promise<unknown>>;

export const OverviewView = React.lazy(() =>
  load.overview().then((m) => ({ default: m.OverviewView }))
);
export const PlannerView = React.lazy(() =>
  load.planner().then((m) => ({ default: m.PlannerView }))
);
export const EnergyCycleView = React.lazy(() =>
  load['energy-cycle']().then((m) => ({ default: m.EnergyCycleView }))
);
export const FinancesView = React.lazy(() =>
  load.finances().then((m) => ({ default: m.FinancesView }))
);
export const KeepsakesView = React.lazy(() =>
  load.keepsakes().then((m) => ({ default: m.KeepsakesView }))
);
export const LibraryView = React.lazy(() =>
  load.library().then((m) => ({ default: m.LibraryView }))
);
export const LearningView = React.lazy(() =>
  load.learning().then((m) => ({ default: m.LearningView }))
);
export const BucketListView = React.lazy(() =>
  load['bucket-list']().then((m) => ({ default: m.BucketListView }))
);

const loadSignedOut = {
  landing: () => import('../views/LandingView'),
  signUp: () => import('../views/SignUpView'),
  login: () => import('../views/LoginView'),
};

export const LandingView = React.lazy(() =>
  loadSignedOut.landing().then((m) => ({ default: m.LandingView }))
);
export const SignUpView = React.lazy(() =>
  loadSignedOut.signUp().then((m) => ({ default: m.SignUpView }))
);
export const LoginView = React.lazy(() =>
  loadSignedOut.login().then((m) => ({ default: m.LoginView }))
);

/** Starts fetching one space early, while sign-in and data are still loading. */
export const preloadSpace = (space: PrimarySpace): void => {
  void load[space]().catch(() => undefined);
};

/**
 * Fetches the other pages once the app is quiet, so switching is instant and Chestlist still opens
 * offline. Spaces are fetched only for someone signed in. Files that loaded before the service worker took over are requested once more
 * so it can save them too.
 */
export async function preloadPages(signedIn: boolean): Promise<void> {
  const pages = [
    loadSignedOut.landing,
    loadSignedOut.login,
    ...(signedIn ? Object.values(load) : []),
  ];
  await Promise.allSettled(pages.map((fn) => fn()));
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
    );
  }
  const files = performance
    .getEntriesByType('resource')
    .map((e) => new URL(e.name))
    .filter((u) => u.origin === location.origin && u.pathname.startsWith('/assets/'))
    .map((u) => u.pathname);
  await Promise.allSettled([...new Set(files)].map((path) => fetch(path)));
}

/** A space can fail to load after an update or on a lost connection. Offers a reload instead of a blank page. */
export class SpaceBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error('[Chestlist][SpaceBoundary]', error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="chest-card mx-auto mt-10 max-w-sm space-y-3 p-8 text-center">
        <h2 className="font-display text-[19px] text-[var(--c-tertiary)]">
          This page did not open
        </h2>
        <p className="text-[13px] font-semibold text-[var(--c-muted)]">
          Check your connection, then reload. Everything you saved is safe.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="sk-btn min-h-11 px-5 text-xs font-semibold cursor-pointer"
        >
          Reload
        </button>
      </div>
    );
  }
}
