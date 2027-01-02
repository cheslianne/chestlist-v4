<script>
  import Dialog from './Dialog.svelte';
  import KeycapButton from './KeycapButton.svelte';

  /** Asks once before a step that cannot be undone. `confirmLabel` names what happens. */
  let {
    open,
    onclose,
    onconfirm,
    title,
    description,
    confirmLabel,
    cancelLabel = 'Cancel',
    busyLabel = 'Deleting…',
    busy = false,
    tone = 'danger',
  } = $props();
</script>

<Dialog {open} {onclose} {title} {description} {busy} role="alertdialog" hideClose>
  <div class="ui-dialog__actions">
    <KeycapButton variant="porcelain" disabled={busy} onclick={onclose} data-autofocus>
      {cancelLabel}
    </KeycapButton>
    <KeycapButton
      variant={tone === 'danger' ? 'danger' : 'primary'}
      disabled={busy}
      onclick={onconfirm}
    >
      {busy ? busyLabel : confirmLabel}
    </KeycapButton>
  </div>
</Dialog>
