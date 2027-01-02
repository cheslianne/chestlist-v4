<script>
  import { MAX_REVIEW_LENGTH } from '@chestlist/domain/books';
  import { friendlyDate } from '@chestlist/domain/dates';
  import { BOOK_STATUSES, BOOK_STATUS_LABEL } from '@chestlist/domain/pursuits';
  import { untrack } from 'svelte';
  import { library } from '../api/library.js';
  import { showToast } from '../state/toast.svelte.js';
  import { changeLibrary } from '../stores/library.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import BookCover from './BookCover.svelte';
  import GenrePicker from './GenrePicker.svelte';
  import Stars from './Stars.svelte';

  /** Everything about one book. `finishing` opens it ready to rate. */
  let { book, quotes, finishing = false, onclose } = $props();

  const STATUSES = BOOK_STATUSES.map((value) => ({ value, label: BOOK_STATUS_LABEL[value] }));
  let form = $state(
    untrack(() => ({
      status: finishing ? 'finished' : book.status,
      rating: book.rating,
      review: book.review ?? '',
      totalPages: String(book.totalPages ?? ''),
      genres: [...book.genres],
    }))
  );
  const about = untrack(() => library.description(book.id));

  async function save() {
    await changeLibrary(() =>
      library.saveBook(book.id, {
        ...$state.snapshot(form),
        review: form.review.trim() || null,
        totalPages: Number(form.totalPages) || null,
      })
    );
    showToast(finishing ? `You finished ${book.title}.` : 'Book updated.');
  }

  async function remove(close) {
    await changeLibrary(() => library.deleteBook(book.id));
    close();
    showToast('Book removed.');
  }
</script>

<Sheet title={finishing ? 'You finished it' : book.title} onsubmit={save} {onclose}>
  <div class="book-facts">
    <BookCover {book} size="lg" />
    <div class="hero-text">
      {#if finishing}<h3 class="font-display">{book.title}</h3>{/if}
      <p>{book.author ?? 'Author not set'}</p>
      {#if book.totalPages}<p class="quiet tabular">{book.totalPages} pages</p>{/if}
      {#if book.startedOn}
        <p class="quiet">Started {friendlyDate(book.startedOn, 'short')}</p>
      {/if}
      {#if book.finishedOn}
        <p class="quiet">Finished {friendlyDate(book.finishedOn, 'short')}</p>
      {/if}
    </div>
  </div>
  <SelectField label="Shelf" options={STATUSES} bind:value={form.status} />
  {#if form.status === 'finished'}
    <Stars value={form.rating} onpick={(rating) => (form.rating = rating)} />
    <TextArea
      label="What stayed with you?"
      hint="One sentence is enough."
      rows={2}
      hand
      maxlength={MAX_REVIEW_LENGTH}
      bind:value={form.review}
    />
  {/if}
  {#if !finishing}
    {#await about then { description, source }}
      {#if description}
        <details class="fold">
          <summary>About this book</summary>
          <p>{description}</p>
          <p class="quiet">From {source ?? 'Open Library'}</p>
        </details>
      {/if}
    {:catch}
      <p class="quiet">The description could not load.</p>
    {/await}
    {#if quotes.length > 0}
      <div class="hero-text">
        <h3 class="ui-label">Your quotes</h3>
        {#each quotes as { id, quote, page } (id)}
          <blockquote class="font-hand quote">{quote}{page ? ` (p. ${page})` : ''}</blockquote>
        {/each}
      </div>
    {/if}
    <Field label="Pages" type="number" inputmode="numeric" min="1" max="5000" bind:value={form.totalPages} />
    <GenrePicker bind:genres={form.genres} />
  {/if}
  {#snippet extra(close)}
    {#if !finishing}
      <ConfirmButton
        title="Delete this book?"
        description="{book.title}, its pages and its quotes are removed for good."
        onconfirm={() => remove(close)}
      >
        Delete
      </ConfirmButton>
    {/if}
  {/snippet}
</Sheet>
