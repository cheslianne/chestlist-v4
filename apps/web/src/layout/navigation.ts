import type { PrimarySpace } from '@chestlist/domain/types';

export interface SpaceNavConfig {
  id: PrimarySpace;
  label: string;
  shortLabel: string;
  tagline: string;
  /** Shown in the sidebar only; the phone dock keeps the first five (ADR-064). */
  extra?: boolean;
}

/**
 * Approved 5-UI Stitch Architecture (ADR-025).
 * Exactly 5 primary spaces — fits directly into the Left Vertical Sidebar on desktop
 * and the Floating 5-Icon Capsule Dock on mobile with zero "More" overflow drawer.
 */
export const PRIMARY_SPACES: readonly SpaceNavConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    tagline: 'Today at a glance, and a Sunday review',
  },
  {
    id: 'planner',
    label: 'Planner',
    shortLabel: 'Planner',
    tagline: 'Tasks, calendar, habits, goals and meals',
  },
  {
    id: 'energy-cycle',
    label: 'Energy & Cycle',
    shortLabel: 'Energy',
    tagline: 'Sleep, mood, energy and an optional cycle log',
  },
  {
    id: 'finances',
    label: 'Finances',
    shortLabel: 'Finances',
    tagline: 'Weekly budget, savings, debts and accounts',
  },
  {
    id: 'keepsakes',
    label: 'Keepsakes',
    shortLabel: 'Keepsakes',
    tagline: 'A diary behind your PIN, photos and achievements',
  },
  {
    id: 'library',
    label: 'Library',
    shortLabel: 'Library',
    tagline: 'Books, pages per day and quotes',
    extra: true,
  },
  {
    id: 'learning',
    label: 'Learning',
    shortLabel: 'Learning',
    tagline: 'Courses, modules and study time',
    extra: true,
  },
  {
    id: 'bucket-list',
    label: 'Bucket list',
    shortLabel: 'Bucket list',
    tagline: 'Things to do someday, with photos when done',
    extra: true,
  },
];

/** The five spaces the phone dock has room for; the rest show in the sidebar (ADR-064). */
export const DOCK_SPACES = PRIMARY_SPACES.filter((s) => !s.extra);
