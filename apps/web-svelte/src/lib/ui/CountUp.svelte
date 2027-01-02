<script>
  import { cubicOut } from 'svelte/easing';
  import { Tween } from 'svelte/motion';
  import { untrack } from 'svelte';
  import { peso } from '../state/peso.js';
  import { ms } from './motion.js';

  /** An amount that rolls to its new value when it changes. Screen readers get the final one. */
  let { centavos } = $props();

  const shown = new Tween(untrack(() => centavos), { easing: cubicOut });
  $effect(() => {
    void shown.set(centavos, { duration: ms(600) });
  });
</script>

<span aria-hidden="true">{peso(Math.round(shown.current))}</span>
<span class="sr-only">{peso(centavos)}</span>
