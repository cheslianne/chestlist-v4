import { goToField } from '../state/focus.js';
import { goTo } from '../state/router.svelte.js';
import { showToast } from '../state/toast.svelte.js';

/** Addresses used by app shortcuts and reminders, such as `/?open=expense`. */
const OPEN = {
  expense: () => goToField('/finances/budget', 'expense-title'),
  task: () => goToField('/planner/today', 'new-task-title'),
  checkin: () => goToField('/', 'daily-checkin'),
  diary: () => goTo('/keepsakes/diary'),
  debts: () => goTo('/finances/debt-wallet'),
  'sunday-reset': () => goToField('/', 'weekly-reset'),
};

/** What Google's sign-in page sends back. */
const CALENDAR = {
  connected: 'Google Calendar connected. Your events, birthdays and holidays now show in Planner.',
  cancelled: 'Google Calendar was not connected.',
  expired: 'That Google sign-in link expired. Please try connecting again.',
  missing_access:
    'Chestlist needs both calendar permissions. Connect again and tick both boxes on the Google page.',
  error: 'Could not finish connecting Google Calendar. Please try again.',
};

/** Follows the address the app was opened with, once, and takes the instruction out of it. */
export function followShortcut() {
  const query = new URLSearchParams(window.location.search);
  const open = OPEN[query.get('open')];
  const calendar = CALENDAR[query.get('calendar')];
  const isHuawei = query.get('huawei') === 'connected';
  if (!open && !calendar && !isHuawei) return;
  window.history.replaceState({}, '', window.location.pathname);
  if (calendar) {
    void goTo('/planner/calendar', { replace: true });
    showToast(calendar, { seconds: 8 });
  } else if (isHuawei) {
    void goTo('/energy-cycle/dashboard', { replace: true });
    showToast('Huawei Health connected. Your steps and workouts now sync by themselves.', {
      seconds: 8,
    });
  } else void open();
}
