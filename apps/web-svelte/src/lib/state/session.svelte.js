import { prepareAccount } from '../api/setup.js';
import { focusTimer } from '../stores/focus-timer.svelte.js';
import { money } from '../stores/money.svelte.js';
import { day } from '../stores/planner.svelte.js';
import { clearResources } from '../stores/resource.svelte.js';
import { supabase } from '../supabase.js';
import { applyAccountLook, onLookSaved } from './look.svelte.js';
import { showToast } from './toast.svelte.js';

/** status: 'loading' | 'signed-out' | 'signed-in' */
export const session = $state({
  status: supabase ? 'loading' : 'signed-out',
  userId: null,
  name: '',
});

async function open(user) {
  const isNewUser = session.userId !== user.id;
  if (!isNewUser) return;
  if (session.userId) forget(); // another account took over in a different tab
  session.userId = user.id;
  const meta = user.user_metadata ?? {};
  session.name = meta.display_name || meta.full_name || 'My Chestlist';

  // A problem here never locks the person out: what is missing is made on the next open.
  const profile = await prepareAccount(user).catch((error) => {
    console.error('[Chestlist][openSession]', error?.code ?? error?.name);
    showToast('Your saved settings could not load. Using the ones on this device.');
    return null;
  });
  if (session.userId !== user.id) return; // logged out while this was loading
  if (profile?.display_name) session.name = profile.display_name;
  applyAccountLook(profile ?? { theme: meta.theme });
  void money.open(user.id, profile);
  session.status = 'signed-in';
}

/** Nothing of one person may be left for the next. */
function forget() {
  money.close();
  clearResources();
  focusTimer.reset();
  day.follow();
}

function close() {
  forget();
  session.status = 'signed-out';
  session.userId = null;
  session.name = '';
}

export async function startSession() {
  if (!supabase) return;
  // Supabase holds a lock while this callback runs, so its own calls must wait for the next task.
  supabase.auth.onAuthStateChange((_event, next) => {
    setTimeout(() => (next?.user ? void open(next.user) : close()), 0);
  });
}

onLookSaved(async (fields) => {
  if (!session.userId) return;
  const { error } = await supabase.from('profiles').update(fields).eq('id', session.userId);
  if (error) showToast('Saved on this device only. Your account could not be reached.');
});
