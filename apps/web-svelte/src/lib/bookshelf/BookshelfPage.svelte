<script>
  import { computeShelfYearStats } from '@chestlist/domain/bookshelf';
  import { MONTH_LABELS_SHORT } from '@chestlist/domain/habits';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Star from '@lucide/svelte/icons/star';
  import { emptyCloth } from '../keepsakes-cloth.js';
  import { bookshelfYear, photoBook } from '../stores/bookshelf.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import Loaded from '../ui/Loaded.svelte';
  import FinishedBooks from './FinishedBooks.svelte';
  import OpenBook from './OpenBook.svelte';

  /** Twelve photo books a year, one per month, on a wooden ledge. */
  const thisYear = $derived(Number(clock.today.slice(0, 4)));
  let pickedYear = $state(null);
  let pickedMonth = $state(Number(clock.today.slice(5, 7)));
  const year = $derived(pickedYear ?? thisYear);
  const key = $derived(`${year}-${String(pickedMonth).padStart(2, '0')}`);

  $effect(() => void bookshelfYear.load(year));
  $effect(() => void photoBook.load(key));

  const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
  const heightOf = (book, at) => (book.dayCount > 0 ? 178 - (at % 3) * 8 : 140);
</script>

<Loaded
  data={bookshelfYear.data}
  error={bookshelfYear.error}
  retry={() => bookshelfYear.refresh()}
  label="your bookshelf"
>
  {#snippet children(data)}
    {const stats = $derived(computeShelfYearStats(data.books))}
    <section class="sk-card at-card sect" aria-labelledby="shelf-title">
      <header class="month-pick">
        <button
          type="button"
          class="ui-icon-button"
          aria-label="Previous year"
          onclick={() => (pickedYear = year - 1)}
        >
          <ChevronLeft size={19} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h2 id="shelf-title" class="font-display sect__title" aria-live="polite">
          Shelf of {year}
        </h2>
        <button
          type="button"
          class="ui-icon-button"
          aria-label="Next year"
          disabled={year >= thisYear}
          onclick={() => (pickedYear = year + 1)}
        >
          <ChevronRight size={19} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>
      <div class="shelf scroll-box">
        <div class="shelf__books" role="group" aria-label="Pick a month">
          {#each data.books as book, at (book.month)}
            <button
              type="button"
              class={['sk-spine shelf__book', book.dayCount === 0 && 'sk-spine--empty']}
              data-pattern={book.spinePattern}
              style:--spine={book.dayCount > 0 ? book.spineColor : undefined}
              style:--cloth={emptyCloth(at)}
              style:block-size="{heightOf(book, at)}px"
              aria-pressed={book.month === pickedMonth}
              aria-label="{MONTH_LABELS_SHORT[book.month - 1]}: {book.title}, {plural(
                book.photoCount,
                'photo'
              )}"
              onclick={() => (pickedMonth = book.month)}
            >
              {#if book.favoriteCount > 0}
                <Star class="shelf__star" size={13} strokeWidth={2} fill="currentColor" aria-hidden="true" />
              {/if}
              <span class="sk-spine-plate shelf__plate">
                <span class="sk-spine-label">{MONTH_LABELS_SHORT[book.month - 1]}</span>
              </span>
              <span class="shelf__count tabular">{book.photoCount || ''}</span>
            </button>
          {/each}
        </div>
        <div class="sk-shelf" aria-hidden="true"></div>
      </div>
      <p>
        {plural(stats.totalPhotosCount, 'photo')} on {plural(stats.totalDaysCount, 'day')} in
        {plural(stats.activeBooksCount, 'book')}, {plural(stats.favoriteDaysCount, 'favorite')}
      </p>
      <p class="quiet">
        Private to your account, not behind the diary PIN. Photos are made smaller and their location
        is removed on this device before they upload.
      </p>
    </section>
    <div class="open-book">
    <Loaded
      data={photoBook.data}
      error={photoBook.error}
      retry={() => photoBook.refresh()}
      label="this book"
    >
      {#snippet children({ book, days })}
        {#key key}<OpenBook {book} {days} month={key} />{/key}
      {/snippet}
    </Loaded>
    <FinishedBooks {year} />
    </div>
  {/snippet}
</Loaded>
