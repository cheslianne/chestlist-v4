<script>
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Puts money into a goal. The goal, its history and the account change together. */
  let { goal = null, onclose } = $props();

  const open = $derived(money.goals.filter((g) => !g.isReached));
  let goalId = $state(untrack(() => (goal ?? open[0] ?? money.goals[0]).id));
  let fromId = $state('');
  let amount = $state('');

  const into = $derived(money.goals.find((g) => g.id === goalId));
  const from = $derived(money.activeAccounts.find((a) => a.id === fromId));
  const accounts = $derived([
    { value: '', label: 'No, it is already there' },
    ...money.activeAccounts
      .filter((a) => a.name !== into.backingAccount)
      .map((a) => ({
        value: a.id,
        label: `${a.nickname || a.name}, ${peso(a.balanceCentavos)}`,
      })),
  ]);

  async function save() {
    const centavos = typedCentavos(amount);
    if (centavos <= 0) throw new UserSafeError('Enter an amount greater than ₱0.');
    if (from && centavos > from.balanceCentavos) {
      throw new UserSafeError("That's more than this account has.");
    }
    const target = into;
    const { goalCompleted, stars } = await money.deposit(target, centavos, from);
    showToast(
      `${goalCompleted ? `You reached ${target.title}. Well done.` : 'Deposit added. Nice work.'}${
        stars ? ` Chesty earned ${stars} stars.` : ''
      }`
    );
  }
</script>

<Sheet
  title={goal ? `Put money in ${goal.title}` : 'Put money in savings'}
  submitLabel="Deposit"
  submitVariant="save"
  {onclose}
  onsubmit={save}
>
  {#if !goal && money.goals.length > 1}
    <SelectField
      label="Goal"
      options={money.goals.map((g) => ({ value: g.id, label: g.title }))}
      bind:value={goalId}
    />
  {/if}
  <AmountField
    label="Amount"
    hint={into.isReached
      ? 'This goal is reached. More is always fine.'
      : `${peso(into.remainingCentavos)} to go. Kept in ${into.backingAccount}.`}
    data-autofocus
    bind:value={amount}
  />
  <SelectField label="Move it from another account?" options={accounts} bind:value={fromId} />
</Sheet>
