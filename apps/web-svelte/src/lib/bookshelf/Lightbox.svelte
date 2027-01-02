<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { untrack } from 'svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import MemoryFrame from './MemoryFrame.svelte';

  /** One photo, large. The arrow keys go through the day. */
  let { photos, day, start = 0, onclose } = $props();

  let at = $state(untrack(() => start));
  const photo = $derived(photos[Math.min(at, photos.length - 1)]);
  const step = (by) => (at = (at + by + photos.length) % photos.length);
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
  }}
/>

<Sheet title={friendlyDate(day.memoryDate, 'short')} wide {onclose}>
  {#if photo}
    <div class="lightbox"><MemoryFrame {photo} {day} size="lg" index={at} /></div>
  {/if}
  {#if photos.length > 1}
    <div class="split">
      <KeycapButton variant="porcelain" onclick={() => step(-1)}>Previous</KeycapButton>
      <span class="tabular" aria-live="polite">{at + 1} of {photos.length}</span>
      <KeycapButton variant="porcelain" onclick={() => step(1)}>Next</KeycapButton>
    </div>
  {/if}
</Sheet>
