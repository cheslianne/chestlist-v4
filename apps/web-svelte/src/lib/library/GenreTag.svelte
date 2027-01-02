<script>
  import { BOOK_GENRE_LABEL } from '@chestlist/domain/books';
  import { genrePaper } from './genres.js';

  /** A paper tag with a punched hole. With `onclick` it is a button. */
  let { genre, label = BOOK_GENRE_LABEL[genre], onclick, pressed } = $props();

  const paper = $derived(genre ? genrePaper(genre) : undefined);
</script>

{#if onclick}
  <button type="button" class="paper-tag-button" aria-pressed={pressed} {onclick}>
    <span class="paper-tag" style:--paper={paper}>{label}</span>
  </button>
{:else}
  <span class="paper-tag" style:--paper={paper}>{label}</span>
{/if}
