<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { finishEstimate } from '@chestlist/domain/books';
  import { bookPercent } from '@chestlist/domain/pursuits';
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';
  import { onDestroy, untrack } from 'svelte';
  import { library } from '../api/library.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { changeLibrary } from '../stores/library.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import BookCover from './BookCover.svelte';
  import { PageCounter } from './page-counter.svelte.js';

  /** A book being read, with its page counter. Holding plus or minus keeps counting. */
  let { book, logs, onopen, onfinish, onquote } = $props();

  const HOLD_MS = 420;
  const REPEAT_MS = 80;
  const counter = untrack(
    () =>
      new PageCounter({
        page: book.currentPage,
        total: book.totalPages,
        save: (page) =>
          act(() => changeLibrary(() => library.savePage(book.id, page, clock.today))),
      })
  );
  let holding = null;

  const percent = $derived(bookPercent({ ...book, currentPage: counter.page }));
  const estimate = $derived(finishEstimate(book, logs, clock.today));

  function hold(by) {
    release();
    holding = setTimeout(() => {
      holding = setInterval(() => counter.step(by), REPEAT_MS);
    }, HOLD_MS);
  }

  function release() {
    clearTimeout(holding);
    clearInterval(holding);
  }

  onDestroy(() => {
    release();
    void counter.flush();
  });
</script>

{#snippet step(by, label, Icon)}
  <button
    type="button"
    class="sk-key sk-btn-porcelain reading__step"
    aria-label={label}
    onclick={() => counter.step(by)}
    onpointerdown={() => hold(by)}
    onpointerup={release}
    onpointerleave={release}
    onpointercancel={release}
  >
    <Icon size={18} strokeWidth={2} aria-hidden="true" />
  </button>
{/snippet}

<article class="reading">
  <button type="button" class="reading__cover" aria-label="About {book.title}" onclick={onopen}>
    <BookCover {book} />
  </button>
  <div class="reading__words">
    <div>
      <h3 class="font-display">{book.title}</h3>
      <p class="quiet">{book.author ?? 'Author not set'}</p>
    </div>
    <div class="reading__pages">
      {@render step(-1, 'One page back', Minus)}
      <label>
        <span class="sr-only">Page of {book.title}</span>
        <input
          class="chest-input tabular reading__input"
          type="number"
          inputmode="numeric"
          min="0"
          max={book.totalPages ?? undefined}
          value={counter.page}
          onchange={(event) => counter.set(event.currentTarget.value)}
          onfocus={(event) => event.currentTarget.select()}
        />
      </label>
      {@render step(1, 'One page ahead', Plus)}
      <span class="quiet tabular">{book.totalPages ? `of ${book.totalPages}` : 'pages'}</span>
    </div>
    {#if percent !== null}
      <Meter {percent} label="Progress of {book.title}" text="{percent}%" />
    {/if}
    {#if estimate}
      <p class="quiet">At your pace, you'll finish around {friendlyDate(estimate, 'short')}.</p>
    {/if}
    <div class="sect__tools">
      <KeycapButton variant="porcelain" onclick={onfinish}>Finished it</KeycapButton>
      <button type="button" class="ui-link" onclick={onquote}>Save a quote</button>
    </div>
  </div>
</article>
