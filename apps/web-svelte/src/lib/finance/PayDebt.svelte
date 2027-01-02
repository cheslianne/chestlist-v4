<script>
  import {
    filterAccountsByChannel,
    getChannelDisplayLabel,
    getMatchingChannelForAccount,
    validatePaymentChannelAccountMatch,
  } from '@chestlist/domain/debtChannels';
  import { validateDebtPaymentAmount } from '@chestlist/domain/debt';
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { payingAccount } from './last-account.js';
  import AmountField from '../ui/AmountField.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Logs a payment. Picking an account takes the money out of it in the same step. */
  let { debt, onclose, onsettled } = $props();

  const CHANNELS = ['GCash', 'Maya', 'Bank', 'Cash', 'Other'].map((value) => ({
    value,
    label: getChannelDisplayLabel(value),
  }));
  const first = untrack(() => payingAccount(money.activeAccounts));

  let amount = $state('');
  let date = $state(clock.today);
  let channel = $state(first ? getMatchingChannelForAccount(first) : 'GCash');
  let accountId = $state(first?.id ?? '');

  const matching = $derived(
    channel === 'Other'
      ? money.activeAccounts
      : filterAccountsByChannel(money.activeAccounts, channel)
  );
  const options = $derived([
    ...matching.map((a) => ({
      value: a.id,
      label: `${a.nickname || a.name}, ${peso(a.balanceCentavos)}`,
    })),
    { value: '', label: 'Not from a saved account' },
  ]);

  function pickChannel(event) {
    channel = event.currentTarget.value;
    accountId = matching[0]?.id ?? '';
  }

  async function save() {
    const amountCentavos = typedCentavos(amount);
    const check = validateDebtPaymentAmount(amountCentavos, debt.remainingCentavos);
    if (!check.valid) throw new UserSafeError(check.reason);
    const account = money.accounts.find((a) => a.id === accountId);
    const mismatch = validatePaymentChannelAccountMatch(channel, account);
    if (mismatch) throw new UserSafeError(mismatch);
    if (account && amountCentavos > account.balanceCentavos) {
      throw new UserSafeError("That's more than this account has.");
    }
    const { title } = debt;
    const { debtSettled } = await money.payDebt(debt, {
      amountCentavos,
      date,
      channel,
      ...(account && { paidFromAccount: account.name, accountId: account.id }),
    });
    onsettled({ id: debt.id, title, isSettled: debtSettled });
  }
</script>

<Sheet
  title="Pay {debt.title}"
  description="{peso(debt.remainingCentavos)} left to pay."
  submitLabel="Log payment"
  {onclose}
  onsubmit={save}
>
  <AmountField label="Amount" data-autofocus bind:value={amount}>
    {#snippet aside()}
      <button
        type="button"
        class="ui-link"
        onclick={() => (amount = centavosToInput(debt.remainingCentavos))}
      >
        Pay it all
      </button>
    {/snippet}
  </AmountField>
  <div class="ui-pair">
    <Field label="Date" type="date" max={clock.today} bind:value={date} />
    <SelectField label="How" options={CHANNELS} value={channel} onchange={pickChannel} />
  </div>
  <SelectField
    label="Paid from"
    {options}
    hint={accountId ? undefined : 'No account balance changes.'}
    bind:value={accountId}
  />
</Sheet>
