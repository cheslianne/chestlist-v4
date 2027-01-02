<script>
  import X from '@lucide/svelte/icons/x';
  import { hideInstall, install, installApp } from '../state/pwa.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';

  async function add() {
    if (await installApp()) showToast('Chestlist is on your home screen now.');
  }
</script>

{#if install.isOffered}
  <aside class="sk-card install" aria-label="Install Chestlist">
    <img src="/icons/icon-192.png" alt="" width="44" height="44" />
    <div class="install__words">
      <p><strong>Install Chestlist</strong></p>
      <p class="quiet">
        Open it from your home screen, full screen, with reminders and offline check-ins.
      </p>
    </div>
    <KeycapButton onclick={add}>Install</KeycapButton>
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Hide the install banner"
      onclick={hideInstall}
    >
      <X size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </aside>
{/if}
