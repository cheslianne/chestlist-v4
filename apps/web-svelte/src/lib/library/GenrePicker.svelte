<script>
  import { MAX_BOOK_GENRES } from '@chestlist/domain/books';
  import GenreTag from './GenreTag.svelte';
  import { GENRE_OPTIONS } from './genres.js';

  let { genres = $bindable() } = $props();

  const isFull = $derived(genres.length >= MAX_BOOK_GENRES);

  function toggle(genre) {
    if (genres.includes(genre)) genres = genres.filter((other) => other !== genre);
    else if (!isFull) genres = [...genres, genre];
  }
</script>

<div class="hero-text" role="group" aria-label="Genres">
  <h3 class="ui-label">Genres</h3>
  <div class="tags">
    {#each GENRE_OPTIONS as { value } (value)}
      <GenreTag genre={value} pressed={genres.includes(value)} onclick={() => toggle(value)} />
    {/each}
  </div>
  {#if isFull}<p class="quiet">That is the most one book can have.</p>{/if}
</div>
