<script>
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { act } from '../stores/act.js';
  import ConfirmDialog from './ConfirmDialog.svelte';

  /** A delete button that asks first. `label` names what it deletes, for screen readers. */
  let { label, title, description, confirmLabel = 'Delete', onconfirm, children } = $props();

  let isAsking = $state(false);
  let isBusy = $state(false);

  async function confirm() {
    isBusy = true;
    await act(onconfirm);
    isBusy = false;
    isAsking = false;
  }
</script>

{#if children}
  <button type="button" class="ui-link ui-link--danger" onclick={() => (isAsking = true)}>
    {@render children()}
  </button>
{:else}
  <button
    type="button"
    class="ui-icon-button ui-icon-button--danger"
    aria-label={label}
    onclick={() => (isAsking = true)}
  >
    <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" />
  </button>
{/if}
<ConfirmDialog
  open={isAsking}
  onclose={() => (isAsking = false)}
  onconfirm={confirm}
  busy={isBusy}
  {title}
  {description}
  {confirmLabel}
/>
