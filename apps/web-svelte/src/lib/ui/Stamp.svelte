<script>
  import Check from '@lucide/svelte/icons/check';
  import { scale } from 'svelte/transition';
  import { ms } from './motion.js';

  /** An enamel stamp: press it to mark something done. `label` names what is done. */
  let { done, onclick, label, disabled = false } = $props();
</script>

<button type="button" class="at-stamp" aria-pressed={done} aria-label={label} {disabled} {onclick}>
  <span>
    {#if done}
      <span class="stamp__tick" in:scale={{ start: 1.7, duration: ms(190) }}>
        <Check size={16} strokeWidth={3} aria-hidden="true" />
      </span>
    {/if}
  </span>
</button>
