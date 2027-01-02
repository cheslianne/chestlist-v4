<script>
  import { untrack } from 'svelte';
  import { library } from '../api/library.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { changeLibrary } from '../stores/library.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';

  let { book, onclose } = $props();

  const MAX_QUOTE = 600;
  let quote = $state('');
  let page = $state(untrack(() => String(book.currentPage || '')));

  async function save() {
    if (!quote.trim()) throw new UserSafeError('Type the line you want to keep.');
    await changeLibrary(() =>
      library.addQuote({ bookId: book.id, quote: quote.trim(), page: Number(page) || null })
    );
    showToast('Quote saved.');
  }
</script>

<Sheet
  title="Save a quote"
  description="From {book.title}"
  submitLabel="Save quote"
  onsubmit={save}
  {onclose}
>
  <TextArea label="Quote" rows={4} hand maxlength={MAX_QUOTE} bind:value={quote} />
  <Field label="Page" type="number" inputmode="numeric" min="1" max="5000" bind:value={page} />
</Sheet>
