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
  session.userId = user.id;
  const meta = user.user_metadata ?? {};
  session.name = meta.display_name || meta.full_name || 'My Chestlist';

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();
  if (session.userId !== user.id) return; // logged out while this was loading
  if (error) {
    console.error('[Chestlist][openSession]', error.code);
    showToast('Your saved settings could not load. Using the ones on this device.');
  }
  if (profile?.display_name) session.name = profile.display_name;
  applyAccountLook(profile ?? { theme: meta.theme });
  session.status = 'signed-in';
}

function close() {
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
