<script>
  import { BOOK_STATUS_LABEL } from '@chestlist/domain/pursuits';
  import { library } from '../lib/api/library.js';
  import AddBook from '../lib/library/AddBook.svelte';
  import BookCover from '../lib/library/BookCover.svelte';
  import BookSheet from '../lib/library/BookSheet.svelte';
  import GenreTag from '../lib/library/GenreTag.svelte';
  import GoalCard from '../lib/library/GoalCard.svelte';
  import QuoteSheet from '../lib/library/QuoteSheet.svelte';
  import ReadingCard from '../lib/library/ReadingCard.svelte';
  import { act } from '../lib/stores/act.js';
  import { clock } from '../lib/stores/clock.svelte.js';
  import { changeLibrary, libraryYear } from '../lib/stores/library.svelte.js';
  import ConfirmButton from '../lib/ui/ConfirmButton.svelte';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';
  import Loaded from '../lib/ui/Loaded.svelte';
  import Segmented from '../lib/ui/Segmented.svelte';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space } = $props();

  const SHELVES = ['want', 'finished', 'dropped'];
  const LAYOUTS = [
    { value: 'shelf', label: 'Bookshelf' },
    { value: 'list', label: 'List' },
  ];
  const LAYOUT_KEY = 'chestlist_library_layout';
  const EMPTY = {
    want: 'Books you want to read wait here.',
    finished: 'Your finished books line up here.',
    dropped: 'Books you put down. You can pick them up again anytime.',
  };

  let genre = $state(null);
  let layout = $state(localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'shelf');
  /** What is open: { kind: 'add' | 'book' | 'finish' | 'quote', id } */
  let sheet = $state(null);
  const close = () => (sheet = null);

  $effect(() => void libraryYear.load(Number(clock.today.slice(0, 4))));

  function setLayout(next) {
    layout = next;
    localStorage.setItem(LAYOUT_KEY, next);
  }

  const startReading = (book) =>
    act(() => changeLibrary(() => library.saveBook(book.id, { status: 'reading' })));
</script>

<SpaceHeader {space} />

<div id="space-panel" class="space-panel">
  <Loaded
    data={libraryYear.data}
    error={libraryYear.error}
    retry={() => libraryYear.refresh()}
    label="your library"
  >
    {#snippet children(data)}
      {const reading = $derived(data.books.filter((book) => book.status === 'reading'))}
      {const genres = $derived([...new Set(data.books.flatMap((book) => book.genres))])}
      {const shown = $derived(data.books.filter((book) => !genre || book.genres.includes(genre)))}
      {const open = $derived(data.books.find((book) => book.id === sheet?.id))}
      <div class="at-stack at-stack--pair">
        <section class="sk-card at-card sect" aria-labelledby="reading-title">
          <header class="sect__head">
            <h2 id="reading-title" class="font-display sect__title">Reading now</h2>
            <KeycapButton onclick={() => (sheet = { kind: 'add' })}>Add a book</KeycapButton>
          </header>
          {#each reading as book (book.id)}
            <ReadingCard
              {book}
              logs={data.logs}
              onopen={() => (sheet = { kind: 'book', id: book.id })}
              onfinish={() => (sheet = { kind: 'finish', id: book.id })}
              onquote={() => (sheet = { kind: 'quote', id: book.id })}
            />
          {:else}
            <p class="empty">No book open right now. Pick one from your shelves or add a new one.</p>
          {/each}
        </section>
        <GoalCard {data} />
      </div>

      <section class="sk-card at-card sect" aria-labelledby="shelves-title">
        <header class="sect__head">
          <h2 id="shelves-title" class="font-display sect__title">Your shelves</h2>
          <Segmented label="Layout" items={LAYOUTS} value={layout} onchange={setLayout} />
        </header>
        {#if genres.length > 1}
          <div class="tags" role="group" aria-label="Filter by genre">
            <GenreTag label="All genres" pressed={genre === null} onclick={() => (genre = null)} />
            {#each genres as value (value)}
              <GenreTag
                genre={value}
                pressed={genre === value}
                onclick={() => (genre = genre === value ? null : value)}
              />
            {/each}
          </div>
        {/if}
        {#each SHELVES as status (status)}
          {const books = $derived(shown.filter((book) => book.status === status))}
          <div class="sect" role="group" aria-label={BOOK_STATUS_LABEL[status]}>
            <h3 class="ui-label">
              {BOOK_STATUS_LABEL[status]} <span class="quiet tabular">{books.length}</span>
            </h3>
            {#if books.length === 0}
              <p class="quiet">{genre ? 'Nothing in this genre.' : EMPTY[status]}</p>
            {:else if layout === 'shelf'}
              <div class="face-out">
                {#each books as book (book.id)}
                  <button
                    type="button"
                    class="face-out__book"
                    aria-label="{book.title}{book.author ? ` by ${book.author}` : ''}"
                    onclick={() => (sheet = { kind: 'book', id: book.id })}
                  >
                    <BookCover {book} />
                    <span class="sk-shelf" aria-hidden="true"></span>
                  </button>
                {/each}
              </div>
            {:else}
              <ul class="rows">
                {#each books as book (book.id)}
                  <li class="row book-row">
                    <BookCover {book} size="sm" />
                    <button
                      type="button"
                      class="row__main book-row__open"
                      onclick={() => (sheet = { kind: 'book', id: book.id })}
                    >
                      <strong>{book.title}</strong>
                      <span class="row__sub">
                        {book.author ?? 'Author not set'}{book.rating
                          ? `, ${book.rating} of 5 stars`
                          : ''}
                      </span>
                    </button>
                    {#if status !== 'finished'}
                      <button type="button" class="ui-link" onclick={() => startReading(book)}>
                        {status === 'want' ? 'Start reading' : 'Pick up again'}
                      </button>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/each}
      </section>

      {#if data.quotes.length > 0}
        <section class="sk-card at-card sect" aria-labelledby="quotes-title">
          <h2 id="quotes-title" class="font-display sect__title">Saved quotes</h2>
          <ul class="rows">
            {#each data.quotes as { id, bookId, quote, page } (id)}
              <li class="row">
                <span class="row__main">
                  <span class="font-hand quote">{quote}</span>
                  <span class="row__sub">
                    {data.books.find((book) => book.id === bookId)?.title}{page
                      ? `, page ${page}`
                      : ''}
                  </span>
                </span>
                <ConfirmButton
                  label="Delete this quote"
                  title="Delete this quote?"
                  description="It is removed for good."
                  onconfirm={() => changeLibrary(() => library.deleteQuote(id))}
                />
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if sheet?.kind === 'add'}
        <AddBook books={data.books} onclose={close} />
      {:else if open && sheet.kind === 'quote'}
        <QuoteSheet book={open} onclose={close} />
      {:else if open}
        <BookSheet
          book={open}
          quotes={data.quotes.filter((quote) => quote.bookId === open.id)}
          finishing={sheet.kind === 'finish'}
          onclose={close}
        />
      {/if}
    {/snippet}
  </Loaded>
</div>
