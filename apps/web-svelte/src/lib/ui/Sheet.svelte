<script>
  import { errorMessage } from '../errors.js';
  import Dialog from './Dialog.svelte';
  import ErrorNote from './ErrorNote.svelte';
  import KeycapButton from './KeycapButton.svelte';

  /**
   * A dialog that is on the page only while it is needed, so it always starts fresh:
   * `{#if isAdding}<Sheet onclose={() => (isAdding = false)} …/>{/if}`
   *
   * With `onsubmit` it is a form. The window stays open and says what went wrong if saving fails,
   * and closes when it worked. Both snippets receive `close`.
   */
  let {
    onclose,
    title,
    description,
    wide = false,
    onsubmit,
    submitLabel = 'Save',
    busyLabel = 'Saving…',
    submitVariant = 'primary',
    canSubmit = true,
    extra,
    children,
  } = $props();

  let isOpen = $state(true);
  let isBusy = $state(false);
  let error = $state(null);

  const close = () => (isOpen = false);

  async function submit(event) {
    event.preventDefault();
    if (isBusy) return;
    isBusy = true;
    error = null;
    try {
      await onsubmit();
      close();
    } catch (problem) {
      console.error('[Chestlist][save]', problem?.code ?? problem?.name);
      error = errorMessage(problem);
    } finally {
      isBusy = false;
    }
  }
</script>

<Dialog open={isOpen} onclose={close} onclosed={onclose} busy={isBusy} {title} {description} {wide}>
  {#if onsubmit}
    <form class="ui-form" onsubmit={submit} novalidate>
      {@render children(close)}
      {#if error}<ErrorNote>{error}</ErrorNote>{/if}
      <div class="ui-dialog__actions">
        {@render extra?.(close)}
        <KeycapButton variant="porcelain" disabled={isBusy} onclick={close}>Cancel</KeycapButton>
        <KeycapButton type="submit" variant={submitVariant} disabled={isBusy || !canSubmit}>
          {isBusy ? busyLabel : submitLabel}
        </KeycapButton>
      </div>
    </form>
  {:else}
    {@render children(close)}
  {/if}
</Dialog>
