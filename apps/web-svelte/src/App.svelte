<script>
  import { SPOTIFY_CALLBACK_PATH } from '@chestlist/domain/spotify';
  import AppShell from './lib/shell/AppShell.svelte';
  import NewPasswordDialog from './lib/front-door/NewPasswordDialog.svelte';
  import ErrorNote from './lib/ui/ErrorNote.svelte';
  import Crest from './lib/ui/Crest.svelte';
  import SavedToast from './lib/ui/SavedToast.svelte';
  import { SIGNUPS_OPEN } from './lib/auth.js';
  import { isFrontDoorPath, parseFrontDoor, parseSpacePath } from './lib/spaces.js';
  import { goTo, route } from './lib/state/router.svelte.js';
  import { hush } from './lib/state/peso.js';
  import { session } from './lib/state/session.svelte.js';
  import { toast } from './lib/state/toast.svelte.js';
  import { openedAuthLink } from './lib/supabase.js';
  import LandingView from './views/LandingView.svelte';
  import LoginView from './views/LoginView.svelte';
  import SignUpView from './views/SignUpView.svelte';

  const TITLES = {
    landing: 'Chestlist: your allowance, day and diary in one place',
    login: 'Log in | Chestlist',
    signup: 'Create an account | Chestlist',
  };

  /** The other spaces show a placeholder until their phase (ADR-090). */
  const VIEWS = {
    overview: () => import('./views/OverviewView.svelte'),
    finances: () => import('./views/FinancesView.svelte'),
    planner: () => import('./views/PlannerView.svelte'),
    'energy-cycle': () => import('./views/EnergyCycleView.svelte'),
    keepsakes: () => import('./views/KeepsakesView.svelte'),
    library: () => import('./views/LibraryView.svelte'),
    learning: () => import('./views/LearningView.svelte'),
    'bucket-list': () => import('./views/BucketListView.svelte'),
  };

  const frontDoor = $derived(parseFrontDoor(route.path, SIGNUPS_OPEN));
  const here = $derived(parseSpacePath(route.path));
  const spaceId = $derived(here.space.id);
  // Each space is its own download, asked for once and then kept by the browser.
  const view = $derived(session.status === 'signed-in' ? VIEWS[spaceId]() : null);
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

{#if route.path === SPOTIFY_CALLBACK_PATH}
  {#await import('./views/SpotifyCallbackView.svelte') then loaded}<loaded.default />{/await}
{:else if session.status === 'loading'}
  <div class="opening chest-app-canvas" role="status">
    <Crest size={72} />
    <p>Opening your chest…</p>
  </div>
{:else if session.status === 'signed-in'}
  <AppShell space={here.space}>
    {#await view then loaded}
      {#if loaded}<loaded.default space={here.space} tab={here.tab} />{/if}
    {:catch}
      <ErrorNote>This page could not open. Check your connection, then refresh.</ErrorNote>
    {/await}
  </AppShell>
  <NewPasswordDialog open={needsNewPassword} onclose={() => (needsNewPassword = false)} />
{:else if frontDoor === 'login'}
  <LoginView isLinkExpired={openedAuthLink === 'expired'} />
{:else if frontDoor === 'signup'}
  <SignUpView />
{:else}
  <LandingView />
{/if}

<SavedToast message={hush(toast.message)} actions={toast.actions} />
