<script>
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, isPesoAmount, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Sets what the bank app says. Only the difference is saved, so history never changes. */
  let { account, onclose } = $props();

  let amount = $state(untrack(() => centavosToInput(account.balanceCentavos) || '0'));
  const isReadable = $derived(amount.trim() !== '' && isPesoAmount(amount));
  const gap = $derived(typedCentavos(amount) - account.balanceCentavos);

  async function save() {
    if (!isReadable) throw new UserSafeError('Type the balance as a number, like 1250.50.');
    await money.updateBalance(account, typedCentavos(amount));
    showToast('Balance checked.');
  }
</script>

<Sheet
  title="Update {account.nickname || account.name}"
  description="Chestlist has {peso(account.balanceCentavos)}."
  submitLabel="Confirm balance"
  {onclose}
  onsubmit={save}
>
  <AmountField label="What your account really has" data-autofocus bind:value={amount} />
  {#if isReadable}
    <p class="sk-well note-box" role="status">
      {#if gap === 0}
        They match. The balance is marked as checked today.
      {:else}
        <strong class="tabular">{peso(Math.abs(gap))} {gap > 0 ? 'more' : 'less'}</strong> than
        recorded. The difference is saved as a balance adjustment.
      {/if}
    </p>
  {/if}
</Sheet>
