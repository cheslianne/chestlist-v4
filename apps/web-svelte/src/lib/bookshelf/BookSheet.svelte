<script>
  import {
    BOOK_SPINE_COLORS,
    BOOK_SPINE_PATTERNS,
    MAX_BOOK_QUOTE_LENGTH,
    MAX_BOOK_TITLE_LENGTH,
  } from '@chestlist/domain/bookshelf';
  import { untrack } from 'svelte';
  import { bookshelf } from '../api/bookshelf.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { changeBook } from '../stores/bookshelf.svelte.js';
  import Field from '../ui/Field.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import ColorDots from './ColorDots.svelte';

  let { book, month, onclose } = $props();

  const PATTERNS = BOOK_SPINE_PATTERNS.map(({ id, label }) => ({ value: id, label }));
  let form = $state(
    untrack(() => ({
      title: book.title,
      spineColor: book.spineColor,
      spinePattern: book.spinePattern,
      favoriteQuote: book.favoriteQuote ?? '',
    }))
  );

  async function save() {
    const title = form.title.trim();
    if (!title) throw new UserSafeError('Give the book a title.');
    await changeBook(() =>
      bookshelf.saveBook(month, { ...form, title, favoriteQuote: form.favoriteQuote.trim() })
    );
    showToast('Book updated.');
  }
</script>

<Sheet title="Customize book" onsubmit={save} {onclose}>
  <Field label="Title" maxlength={MAX_BOOK_TITLE_LENGTH} bind:value={form.title} />
  <ColorDots label="Cloth color" options={BOOK_SPINE_COLORS} bind:value={form.spineColor} />
  <div class="hero-text">
    <h3 class="ui-label">Cloth pattern</h3>
    <Segmented
      label="Cloth pattern"
      items={PATTERNS}
      value={form.spinePattern}
      onchange={(next) => (form.spinePattern = next)}
    />
  </div>
  <TextArea
    label="A line for this month"
    rows={2}
    hand
    maxlength={MAX_BOOK_QUOTE_LENGTH}
    bind:value={form.favoriteQuote}
  />
</Sheet>
