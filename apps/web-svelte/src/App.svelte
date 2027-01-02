<script>
  import AppShell from './lib/shell/AppShell.svelte';
  import NewPasswordDialog from './lib/front-door/NewPasswordDialog.svelte';
  import Crest from './lib/ui/Crest.svelte';
  import SavedToast from './lib/ui/SavedToast.svelte';
  import { SIGNUPS_OPEN } from './lib/auth.js';
  import { isFrontDoorPath, parseFrontDoor, parseSpacePath } from './lib/spaces.js';
  import { goTo, route } from './lib/state/router.svelte.js';
  import { session } from './lib/state/session.svelte.js';
  import { toast } from './lib/state/toast.svelte.js';
  import { openedAuthLink } from './lib/supabase.js';
  import LandingView from './views/LandingView.svelte';
  import LoginView from './views/LoginView.svelte';
  import SignUpView from './views/SignUpView.svelte';
  import SpaceView from './views/SpaceView.svelte';

  const TITLES = {
    landing: 'Chestlist: your allowance, day and diary in one place',
    login: 'Log in | Chestlist',
    signup: 'Create an account | Chestlist',
  };

  const frontDoor = $derived(parseFrontDoor(route.path, SIGNUPS_OPEN));
  const here = $derived(parseSpacePath(route.path));
  let needsNewPassword = $state(openedAuthLink === 'recovery');

  // A used or old email link lands on the login page, which says what to do next.
  if (openedAuthLink === 'expired') void goTo('/login', { replace: true });

  // Back must never return a signed-in person to the login page.
  $effect(() => {
    if (session.status === 'signed-in' && isFrontDoorPath(route.path)) {
      void goTo('/', { replace: true });
    }
  });

  $effect(() => {
    document.title =
      session.status === 'signed-in' ? `${here.space.label} | Chestlist` : TITLES[frontDoor];
  });
</script>

{#if session.status === 'loading'}
  <div class="opening chest-app-canvas" role="status">
    <Crest size={72} />
    <p>Opening your chest…</p>
  </div>
{:else if session.status === 'signed-in'}
  <AppShell space={here.space}>
    <SpaceView space={here.space} tab={here.tab} />
  </AppShell>
  <NewPasswordDialog open={needsNewPassword} onclose={() => (needsNewPassword = false)} />
{:else if frontDoor === 'login'}
  <LoginView isLinkExpired={openedAuthLink === 'expired'} />
{:else if frontDoor === 'signup'}
  <SignUpView />
{:else}
  <LandingView />
{/if}

<SavedToast message={toast.message} actions={toast.actions} />
