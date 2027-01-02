<script>
  import { logOut } from '../auth.js';
  import { SPACES } from '../spaces.js';
  import { follow, goTo } from '../state/router.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import ConfirmDialog from '../ui/ConfirmDialog.svelte';
  import CapsuleDock from './CapsuleDock.svelte';
  import FolioSidebar from './FolioSidebar.svelte';
  import MobileHeader from './MobileHeader.svelte';

  let { space, children } = $props();

  let isAskingToLeave = $state(false);
  let isLeaving = $state(false);

  // Pages slide the way the spaces are ordered.
  const open = (next) =>
    follow({ direction: SPACES.indexOf(next) >= SPACES.indexOf(space) ? 'forward' : 'backward' });

  const askToLeave = () => (isAskingToLeave = true);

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
  <FolioSidebar current={space} {open} onlogout={askToLeave} />
  <div class="shell__page">
    <MobileHeader current={space} {open} onlogout={askToLeave} />
    <main id="page" tabindex="-1" class="chest-space-stage shell__stage">
      {@render children()}
    </main>
  </div>
  <CapsuleDock current={space} {open} />
</div>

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
