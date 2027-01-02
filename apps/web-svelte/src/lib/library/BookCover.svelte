<script>
  import { clothOf, coverOf } from './covers.js';

  /** A cover, or a cloth one with the title when there is no picture or it fails to load. */
  let { book, size = 'md' } = $props();

  let broken = $state(null);
  const source = $derived(coverOf(book, size === 'lg' ? 'L' : 'M'));
</script>

<span class="cover" data-size={size} style:--cloth={clothOf(book.title)} aria-hidden="true">
  {#if source && source !== broken}
    <img
      src={source}
      alt=""
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      onerror={() => (broken = source)}
    />
  {:else if size !== 'sm'}
    <span class="cover__title font-display">{book.title}</span>
  {/if}
</span>
