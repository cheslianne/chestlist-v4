<script>
  import Check from '@lucide/svelte/icons/check';
  import { fly } from 'svelte/transition';
  import { ms } from './motion.js';

  /** The region stays on the page so each new message is read aloud. `actions` is [{ label, onclick }]. */
  let { message, actions = [] } = $props();
</script>

<div class="ui-toast" role="status" aria-live="polite" aria-atomic="true">
  {#if message}
    <div class="ui-toast__pill" transition:fly={{ y: 14, duration: ms(220) }}>
      <span class="ui-toast__tick" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span>
      <span class="ui-toast__text">{message}</span>
      {#each actions as action (action.label)}
        <button type="button" class="ui-toast__action" onclick={action.onclick}>
          {action.label}
        </button>
      {/each}
    </div>
  {/if}
</div>
