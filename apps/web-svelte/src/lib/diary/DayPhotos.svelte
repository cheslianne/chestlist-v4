<script>
  import { bookshelf } from '../api/bookshelf.js';
  import MemoryFrame from '../bookshelf/MemoryFrame.svelte';
  import { Resource } from '../stores/resource.svelte.js';

  /** Photos from the same day in the Bookshelf, tucked beside the page. */
  let { date } = $props();

  const SHOWN = 2;
  const month = $derived(date.slice(0, 7));
  $effect(() => void diaryPhotos.load(month));
  const day = $derived(diaryPhotos.data?.days.find((other) => other.memoryDate === date));
</script>

{#if day?.photos.length > 0}
  <section class="day-photos" aria-label="Photos from this day">
    {#each day.photos.slice(0, SHOWN) as photo, index (photo.id)}
      <MemoryFrame {photo} {day} {index} />
    {/each}
  </section>
{/if}

<script module>
  const diaryPhotos = new Resource(bookshelf.book);
</script>
