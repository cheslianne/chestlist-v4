<script>
  import { validateGoalWithdrawal } from '@chestlist/domain/savings';
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { goal, onclose } = $props();

  let amount = $state('');
  let toId = $state(
    untrack(
      () =>
        (money.activeAccounts.find((a) => a.name === goal.backingAccount) ?? money.activeAccounts[0])
          ?.id
    )
  );

  async function save() {
    const amountCentavos = typedCentavos(amount);
    const problem = validateGoalWithdrawal({ savedCentavos: goal.savedCentavos, amountCentavos });
    if (problem === 'INVALID_AMOUNT') throw new UserSafeError('Enter an amount greater than ₱0.');
    if (problem) throw new UserSafeError("That's more than this goal has saved.");
    const to = money.accounts.find((a) => a.id === toId);
    if (!to) throw new UserSafeError('Add an account first, under Debt & Wallet.');
    await money.withdraw(goal, amountCentavos, to);
    showToast(`Took ${peso(amountCentavos)} out and sent it to ${to.nickname || to.name}.`);
  }
</script>

<Sheet
  title="Take money out of {goal.title}"
  description="This goal has {peso(goal.savedCentavos)} saved."
  submitLabel="Take it out"
  {onclose}
  onsubmit={save}
>
  <AmountField label="Amount" data-autofocus bind:value={amount} />
  <SelectField
    label="Send it to"
    options={money.activeAccounts.map((a) => ({ value: a.id, label: a.nickname || a.name }))}
    bind:value={toId}
  />
</Sheet>
