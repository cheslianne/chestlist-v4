<script>
  import X from '@lucide/svelte/icons/x';
  import { closeTopLayer } from '@chestlist/design-system/motion';

  /**
   * A modal window. The rest of the page is inert, Tab stays inside, Esc and the backdrop close it,
   * and focus goes back to what opened it. Put `data-autofocus` on the element to focus first.
   * `onclosed` runs when it has left the screen.
   */
  let {
    open,
    onclose,
    onclosed,
    title,
    description,
    role = 'dialog',
    busy = false,
    hideClose = false,
    wide = false,
    children,
  } = $props();

  const uid = $props.id();
  let dialog = $state();
  let opener = null;

  $effect(() => {
    if (open && !dialog.open) {
      opener = document.activeElement;
      dialog.showModal();
      dialog.querySelector('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      void closeTopLayer(dialog);
    }
  });

  const requestClose = () => {
    if (!busy) onclose();
  };

  const FOCUSABLE =
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

  function onkeydown(event) {
    if (event.key !== 'Tab') return;
    const stops = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.checkVisibility());
    const first = stops[0];
    const last = stops.at(-1);
    const isOutside = !stops.includes(document.activeElement);
    if (event.shiftKey && (isOutside || document.activeElement === first)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && (isOutside || document.activeElement === last)) {
      event.preventDefault();
      first?.focus();
    }
  }
</script>

<!-- Keys and the backdrop click are extras on a native dialog; the close button does the same. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class={['chest-dialog ui-dialog', wide && 'ui-dialog--wide']}
  {role}
  aria-labelledby="{uid}-title"
  aria-describedby={description ? `${uid}-text` : undefined}
  {onkeydown}
  onclick={(event) => event.target === dialog && requestClose()}
  oncancel={(event) => {
    event.preventDefault();
    requestClose();
  }}
  onclose={() => {
    if (opener?.isConnected) opener.focus();
    // The browser can close a dialog by itself when Esc is pressed twice.
    if (open) onclose();
    onclosed?.();
  }}
>
  <div class="ui-dialog__body">
    <h2 id="{uid}-title" class="font-display ui-dialog__title">{title}</h2>
    {#if description}
      <p id="{uid}-text" class="ui-dialog__text">{description}</p>
    {/if}
    {@render children?.()}
    {#if !hideClose}
      <button
        type="button"
        class="ui-icon-button ui-dialog__close"
        aria-label="Close"
        disabled={busy}
        onclick={requestClose}
      >
        <X size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    {/if}
  </div>
</dialog>
