<script>
  import { WORK_KEY_RE, findSameBook } from '@chestlist/domain/books';
  import { BOOK_STATUSES, BOOK_STATUS_LABEL } from '@chestlist/domain/pursuits';
  import { library } from '../api/library.js';
  import { UserSafeError, errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { changeLibrary } from '../stores/library.svelte.js';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import BookCover from './BookCover.svelte';
  import GenrePicker from './GenrePicker.svelte';

  /** Finds a book by its title, Filipino books first, or takes the details as typed. */
  let { books, onclose } = $props();

  const uid = $props.id();
  const MIN_LETTERS = 3;
  const PAUSE_MS = 400;
  const STATUSES = BOOK_STATUSES.map((value) => ({ value, label: BOOK_STATUS_LABEL[value] }));
  const NO_PICK = { coverId: null, workKey: null, hardcoverId: null, coverUrl: null };

  let form = $state({ title: '', author: '', totalPages: '', status: 'want', genres: [] });
  let picked = $state.raw(NO_PICK);
  let results = $state.raw(null);
  let problem = $state(null);
  let isSearching = $state(false);
  let active = $state(-1);
  let pickedTitle = '';

  const isOpen = $derived(results !== null && results.length > 0);
  const same = $derived(findSameBook(books, form.title, form.author || null));

  $effect(() => {
    const text = form.title.trim();
    if (text.length < MIN_LETTERS || text === pickedTitle) return undefined;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      isSearching = true;
      problem = null;
      try {
        results = await library.search(text, stop.signal);
        active = -1;
      } catch (error) {
        if (!stop.signal.aborted) problem = errorMessage(error);
      }
      if (!stop.signal.aborted) isSearching = false;
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
      isSearching = false;
    };
  });

  function onwrite() {
    picked = NO_PICK;
    results = null;
  }

  function pick(result) {
    pickedTitle = result.title;
    form.title = result.title;
    form.author = result.author ?? '';
    form.totalPages = result.totalPages ? String(result.totalPages) : '';
    form.genres = [...(result.genres ?? [])];
    picked = {
      coverId: result.coverId,
      workKey: WORK_KEY_RE.test(result.key) ? result.key : null,
      hardcoverId: result.hardcoverId,
      coverUrl: result.coverUrl,
    };
    results = null;
  }

  function onkeydown(event) {
    if (!isOpen) return;
    const last = results.length - 1;
    if (event.key === 'ArrowDown') active = active >= last ? 0 : active + 1;
    else if (event.key === 'ArrowUp') active = active <= 0 ? last : active - 1;
    else if (event.key === 'Enter' && active >= 0) pick(results[active]);
    else if (event.key === 'Escape') {
      event.stopPropagation();
      results = null;
    } else return;
    event.preventDefault();
  }

  async function save() {
    const title = form.title.trim();
    if (!title) throw new UserSafeError('Type the title of the book.');
    await changeLibrary(() =>
      library.addBook({
        title,
        author: form.author.trim() || null,
        totalPages: Number(form.totalPages) || null,
        status: form.status,
        genres: $state.snapshot(form.genres),
        ...picked,
      })
    );
    showToast(`${title} is on your "${BOOK_STATUS_LABEL[form.status]}" shelf.`);
  }
</script>

<Sheet
  title="Add a book"
  submitLabel={same ? 'Add it again' : 'Add to my shelf'}
  onsubmit={save}
  {onclose}
>
  <div class="book-search">
    <Field
      label="Title"
      maxlength="140"
      autocomplete="off"
      placeholder="Type a title or an author"
      role="combobox"
      aria-expanded={isOpen}
      aria-controls="{uid}-list"
      aria-autocomplete="list"
      aria-activedescendant={active >= 0 ? `${uid}-${active}` : undefined}
      bind:value={form.title}
      oninput={onwrite}
      {onkeydown}
    />
    {#if isOpen}
      <ul id="{uid}-list" class="book-search__list scroll-box" role="listbox" aria-label="Books">
        {#each results as result, at (result.key)}
          <!-- The keyboard picks an option from the field, so an option is only clicked. -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li
            id="{uid}-{at}"
            class="book-search__option"
            role="option"
            aria-selected={at === active}
            onclick={() => pick(result)}
          >
            <BookCover book={result} size="sm" />
            <span class="row__main">
              <strong>{result.title}</strong>
              <span class="row__sub">
                {[result.author, result.year].filter(Boolean).join(', ')}
              </span>
            </span>
          </li>
        {/each}
      </ul>
      <p class="quiet">From Open Library and Hardcover.</p>
    {/if}
    <p class="quiet" role="status">
      {#if isSearching}
        Looking for books…
      {:else if problem}
        {problem}
      {:else if results?.length === 0}
        No match found. You can still type the details yourself.
      {:else if same}
        On your "{BOOK_STATUS_LABEL[same.status]}" shelf
      {/if}
    </p>
  </div>
  <Field label="Author" maxlength="100" bind:value={form.author} />
  <div class="ui-pair">
    <Field
      label="Pages"
      type="number"
      inputmode="numeric"
      min="1"
      max="5000"
      bind:value={form.totalPages}
    />
    <SelectField label="Shelf" options={STATUSES} bind:value={form.status} />
  </div>
  <GenrePicker bind:genres={form.genres} />
</Sheet>
