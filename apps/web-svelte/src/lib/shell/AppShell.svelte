<script>
  import { onMount } from 'svelte';
  import EditExpense from '../finance/EditExpense.svelte';
  import { logOut } from '../auth.js';
  import { SPACES } from '../spaces.js';
  import { follow, goTo } from '../state/router.svelte.js';
  import { settings } from '../state/settings.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { syncWatch } from '../stores/energy.svelte.js';
  import { editor } from '../stores/expense-editor.svelte.js';
  import { syncCheckins } from '../stores/year.svelte.js';
  import ConfirmDialog from '../ui/ConfirmDialog.svelte';
  import CapsuleDock from './CapsuleDock.svelte';
  import FolioSidebar from './FolioSidebar.svelte';
  import MobileHeader from './MobileHeader.svelte';
  import InstallBanner from './InstallBanner.svelte';
  import QuickAdd from './QuickAdd.svelte';
  import { followShortcut } from './shortcuts.js';

  let { space, children } = $props();

  let isAskingToLeave = $state(false);
  let isLeaving = $state(false);
  let isAdding = $state(false);

  onMount(followShortcut);

  // Check-ins made offline, and new steps from the watch, come in when the app is back in view.
  onMount(() => {
    const catchUp = () => {
      if (document.visibilityState !== 'visible') return;
      void syncCheckins();
      void syncWatch();
    };
    catchUp();
    window.addEventListener('online', catchUp);
    document.addEventListener('visibilitychange', catchUp);
    return () => {
      window.removeEventListener('online', catchUp);
      document.removeEventListener('visibilitychange', catchUp);
    };
  });

  // Pages slide the way the spaces are ordered.
  const open = (next) =>
    follow({ direction: SPACES.indexOf(next) >= SPACES.indexOf(space) ? 'forward' : 'backward' });

  const askToLeave = () => (isAskingToLeave = true);
  const add = () => (isAdding = true);

  async function leave() {
    isLeaving = true;
    try {
      await logOut();
      await goTo('/', { replace: true });
      showToast('You are logged out.');
    } catch (error) {
      console.error('[Chestlist][logOut]', error?.name);
      showToast('Could not log out. Please try again.');
      isAskingToLeave = false;
    } finally {
      isLeaving = false;
    }
  }
</script>

<a class="skip-link" href="#page">Skip to content</a>
<div class="shell chest-app-canvas">
  <FolioSidebar current={space} {open} onadd={add} onlogout={askToLeave} />
  <div class="shell__page">
    <MobileHeader current={space} {open} onadd={add} onlogout={askToLeave} />
    <main id="page" tabindex="-1" class="chest-space-stage shell__stage">
      {#if space.id === 'overview'}<InstallBanner />{/if}
      {@render children()}
    </main>
  </div>
  <CapsuleDock current={space} {open} />
</div>

{#if editor.expense}
  <EditExpense expense={editor.expense} onclose={() => (editor.expense = null)} />
{/if}
{#if settings.page}
  {#await import('../settings/SettingsHost.svelte') then host}
    <host.default onlogout={askToLeave} />
  {/await}
{/if}
{#if isAdding}<QuickAdd onclose={() => (isAdding = false)} />{/if}

<ConfirmDialog
  open={isAskingToLeave}
  onclose={() => (isAskingToLeave = false)}
  onconfirm={leave}
  tone="default"
  title="Log out of Chestlist?"
  description="Your diary locks, and the copy of your data on this device is removed. Everything stays in your account."
  confirmLabel="Log out"
  busyLabel="Logging out…"
  busy={isLeaving}
/>
