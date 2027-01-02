<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { readingStats } from '@chestlist/domain/pursuits';
  import { clock } from '../stores/clock.svelte.js';
  import { libraryYear } from '../stores/library.svelte.js';

  /** The reading log beside the photo books: what was finished that year, from the Library. */
  let { year } = $props();

  $effect(() => void libraryYear.load(year));
  const data = $derived(libraryYear.key === year ? libraryYear.data : null);
  const finished = $derived(
    (data?.books ?? [])
      .filter((book) => book.status === 'finished' && book.finishedOn?.startsWith(String(year)))
      .sort((a, b) => b.finishedOn.localeCompare(a.finishedOn))
  );
  const stats = $derived(data && readingStats(year, data.books, data.logs, clock.today));
</script>

{#if data}
  <section class="sk-card at-card sect" aria-labelledby="log-title">
    <header class="sect__head">
      <h2 id="log-title" class="font-display sect__title">Reading log</h2>
      <a class="ui-link" href="/library">Open Library</a>
    </header>
    <p>
      <strong class="tabular">{stats.booksFinished}</strong>
      {stats.booksFinished === 1 ? 'book' : 'books'} finished,
      <strong class="tabular">{stats.pagesThisYear.toLocaleString('en-PH')}</strong> pages on
      <strong class="tabular">{stats.readingDays}</strong>
      {stats.readingDays === 1 ? 'day' : 'days'}
    </p>
    {#if finished.length > 0}
      <ul class="rows">
        {#each finished as book (book.id)}
          <li class="row">
            <span class="row__main">
              <strong>{book.title}</strong>
              <span class="row__sub">{book.author ?? 'Author not set'}</span>
            </span>
            <span class="row__end quiet">{friendlyDate(book.finishedOn, 'short')}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Books you finish in the Library show up here.</p>
    {/if}
  </section>
{/if}
