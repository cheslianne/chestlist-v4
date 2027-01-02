<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import Star from '@lucide/svelte/icons/star';
  import { ms } from '../ui/motion.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import MemoryFrame from './MemoryFrame.svelte';

  /** Pages turn in 3D around the spine. With reduced motion the next page simply appears. */
  let { book, days, onedit } = $props();

  const TURN_MS = 750;
  let at = $state(0);
  let onlyFavorites = $state(false);
  /** The leaf in the air: which page it leaves, where it lands, and the way it goes. */
  let turning = $state(null);

  const pages = $derived(
    days
      .filter((day) => (day.photos.length > 0 || day.caption) && (!onlyFavorites || day.isFavorite))
      .sort((a, b) => a.memoryDate.localeCompare(b.memoryDate))
  );
  // Page 0 is the cover with the list of days.
  const last = $derived(pages.length);
  const shown = $derived(Math.min(at, last));

  function turnTo(next) {
    if (turning || next < 0 || next > last || next === shown) return;
    const duration = ms(TURN_MS);
    if (duration === 0) {
      at = next;
      return;
    }
    turning = { from: shown, to: next, isForward: next > shown };
    setTimeout(() => {
      at = next;
      turning = null;
    }, duration);
  }

  function onkeydown(event) {
    if (event.key === 'ArrowRight') turnTo(shown + 1);
    else if (event.key === 'ArrowLeft') turnTo(shown - 1);
    else return;
    event.preventDefault();
  }

  // While a leaf is in the air, the pages under it already show where it will land.
  const left = $derived(turning && !turning.isForward ? turning.to : (turning?.from ?? shown));
  const right = $derived(turning?.isForward ? turning.to : (turning?.from ?? shown));
</script>

{#snippet words(number)}
  {#if number === 0}
    <h3 class="font-display flip__title">{book.title}</h3>
    {#if book.favoriteQuote}<p class="font-hand book-quote">{book.favoriteQuote}</p>{/if}
  {:else if pages[number - 1]}
    {const day = $derived(pages[number - 1])}
    <h3 class="font-display flip__title">
      {friendlyDate(day.memoryDate, 'short')}
      {#if day.isFavorite}
        <Star size={16} strokeWidth={2} fill="currentColor" aria-label="Favorite" />
      {/if}
    </h3>
    <p class="font-hand flip__caption">{day.caption || 'No caption yet.'}</p>
    <button type="button" class="ui-link" onclick={() => onedit(day.memoryDate)}>Edit day</button>
  {/if}
{/snippet}

{#snippet pictures(number)}
  {#if number === 0}
    <h4 class="ui-label">In this book</h4>
    {#if pages.length > 0}
      <ol class="flip__contents scroll-box">
        {#each pages as day, index (day.memoryDate)}
          <li>
            <button type="button" class="flip__line" onclick={() => turnTo(index + 1)}>
              <span>{friendlyDate(day.memoryDate, 'short')}</span>
              <span class="tabular">{index + 1}</span>
            </button>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="quiet">
        {onlyFavorites ? 'No favorite days in this month.' : 'Days with photos show up here.'}
      </p>
    {/if}
  {:else if pages[number - 1]}
    {const day = $derived(pages[number - 1])}
    <div class="flip__photos" data-count={Math.min(day.photos.length, 4)}>
      {#each day.photos.slice(0, 4) as photo, index (photo.id)}
        <MemoryFrame {photo} {day} {index} size={day.photos.length === 1 ? 'lg' : 'md'} />
      {/each}
    </div>
  {/if}
{/snippet}

<div class="sect__tools">
  <label class="ui-check">
    <input type="checkbox" bind:checked={onlyFavorites} onchange={() => (at = 0)} />
    Favorites only
  </label>
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="flip"
  role="group"
  aria-label="Flip book. The left and right arrow keys turn the page."
  tabindex="0"
  {onkeydown}
>
  <div class="flip__page flip__page--left">{@render words(left)}</div>
  <div class="flip__page flip__page--right">{@render pictures(right)}</div>
  {#if turning}
    <div class="flip__leaf" data-way={turning.isForward ? 'next' : 'back'} aria-hidden="true" inert>
      <div class="flip__face flip__page--right">
        {@render pictures(turning.isForward ? turning.from : turning.to)}
      </div>
      <div class="flip__face flip__face--back flip__page--left">
        {@render words(turning.isForward ? turning.to : turning.from)}
      </div>
    </div>
  {/if}
</div>
<div class="split">
  <KeycapButton variant="porcelain" disabled={shown === 0} onclick={() => turnTo(shown - 1)}>
    Previous
  </KeycapButton>
  <span class="tabular" aria-live="polite">
    {shown === 0 ? 'Cover' : `${shown} of ${last}`}
  </span>
  <KeycapButton variant="porcelain" disabled={shown >= last} onclick={() => turnTo(shown + 1)}>
    Next
  </KeycapButton>
</div>
