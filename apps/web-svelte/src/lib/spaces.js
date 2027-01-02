/** The 8 spaces (ADR-064). The phone dock holds the first five; the header switcher holds all (ADR-073). */
export const SPACES = [
  {
    id: 'overview',
    label: 'Overview',
    icon: 'home',
    tagline: 'Today at a glance, and a Sunday review',
    tabs: [],
  },
  {
    id: 'planner',
    label: 'Planner',
    icon: 'calendar',
    tagline: 'Tasks, calendar, habits, goals and meals',
    tabs: [
      { value: 'today', label: 'Today' },
      { value: 'calendar', label: 'Calendar' },
      { value: 'habits', label: 'Habits' },
      { value: 'goals', label: 'Goals' },
      { value: 'meals', label: 'Meals' },
    ],
  },
  {
    id: 'energy-cycle',
    label: 'Energy & Cycle',
    short: 'Energy',
    icon: 'bolt',
    tagline: 'Sleep, mood, energy and an optional cycle log',
    tabs: [
      { value: 'dashboard', label: 'Dashboard' },
      { value: 'mood-patterns', label: 'Mood & Patterns' },
      { value: 'trackers', label: 'Trackers' },
    ],
  },
  {
    id: 'finances',
    label: 'Finances',
    icon: 'wallet',
    tagline: 'Weekly budget, savings, debts and accounts',
    tabs: [
      { value: 'budget', label: 'Budget' },
      { value: 'savings', label: 'Savings' },
      { value: 'debt-wallet', label: 'Debt & Wallet' },
      { value: 'cravings', label: 'Cravings' },
    ],
  },
  {
    id: 'keepsakes',
    label: 'Keepsakes',
    icon: 'album',
    tagline: 'A diary behind your PIN, photos and achievements',
    tabs: [
      { value: 'diary', label: 'Diary' },
      { value: 'bookshelf', label: 'Bookshelf' },
      { value: 'achievements', label: 'Achievements' },
    ],
  },
  {
    id: 'library',
    label: 'Library',
    icon: 'library',
    tagline: 'Books, pages per day and quotes',
    tabs: [],
    extra: true,
  },
  {
    id: 'learning',
    label: 'Learning',
    icon: 'cap',
    tagline: 'Courses, modules and study time',
    tabs: [],
    extra: true,
  },
  {
    id: 'bucket-list',
    label: 'Bucket list',
    icon: 'star',
    tagline: 'Things to do someday, with photos when done',
    tabs: [],
    extra: true,
  },
];

export const DOCK_SPACES = SPACES.filter((s) => !s.extra);
export const EXTRA_SPACES = SPACES.filter((s) => s.extra);

/** Reads a path such as `/finances/debt-wallet`. Unknown parts fall back to Overview or the first tab. */
export function parseSpacePath(pathname) {
  const [first, second] = pathname.split('/').filter(Boolean);
  const space = SPACES.find((s) => s.id === first) ?? SPACES[0];
  const tab = space.tabs.find((t) => t.value === second) ?? space.tabs[0];
  return { space, tab: tab?.value ?? null };
}

/** Overview is `/`, others are `/space` or `/space/tab`. Same addresses as the React app (ADR-044). */
export function spacePath(space, tab = space.tabs[0]?.value) {
  if (space.id === 'overview') return '/';
  return tab ? `/${space.id}/${tab}` : `/${space.id}`;
}

/** Which signed-out page a path names. `/signup` is the landing page while new accounts are closed. */
export function parseFrontDoor(pathname, signupsOpen) {
  const first = pathname.split('/').filter(Boolean)[0];
  if (first === 'login') return 'login';
  if (first === 'signup' && signupsOpen) return 'signup';
  return 'landing';
}

export const isFrontDoorPath = (pathname) => /^\/(login|signup)\/?$/.test(pathname);
