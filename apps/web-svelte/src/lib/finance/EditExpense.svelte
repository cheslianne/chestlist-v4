<script>
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import CategoryPicker from './CategoryPicker.svelte';

  let { expense, onclose } = $props();

  const before = untrack(() => expense);
  let title = $state(before.title);
  let amount = $state(centavosToInput(before.amountCentavos));
  let date = $state(before.date);
  let accountId = $state(before.accountId);
  let note = $state(before.note);
  let categoryId = $state(before.categoryId);
  let subcategoryId = $state(before.subcategoryId);

  // The account it was paid from stays in the list even after it was put away.
  const accounts = $derived(
    money.accounts
      .filter((a) => !a.isArchived || a.id === before.accountId)
      .map((a) => ({ value: a.id, label: a.nickname || a.name }))
  );

  async function save() {
    const amountCentavos = typedCentavos(amount);
    if (!title.trim()) throw new UserSafeError('Enter what you bought.');
    if (amountCentavos <= 0) throw new UserSafeError('Enter an amount greater than ₱0.');
    if (!date) throw new UserSafeError('Pick a date.');
    await money.editExpense(before, {
      title: title.trim(),
      amountCentavos,
      date,
      accountId,
      note: note.trim(),
      category: money.categories.find((c) => c.id === categoryId),
      subcategoryId,
    });
    showToast('Expense updated.');
  }
</script>

<Sheet title="Edit expense" {onclose} onsubmit={save}>
  {#snippet children()}
    <Field label="What you bought" maxlength={120} bind:value={title} />
    <div class="ui-pair">
      <AmountField label="Amount" bind:value={amount} />
      <Field label="Date" type="date" max={clock.today} bind:value={date} />
    </div>
    <CategoryPicker
      {categoryId}
      {subcategoryId}
      onpick={(category, sub) => {
        categoryId = category;
        subcategoryId = sub;
      }}
    />
    <SelectField label="Paid from" options={accounts} bind:value={accountId} />
    <Field label="Note (optional)" maxlength={280} bind:value={note} />
  {/snippet}
  {#snippet extra(close)}
    <ConfirmButton
      title="Delete this expense?"
      description="“{before.title}” ({peso(before.amountCentavos)}) leaves your budget, and your account balance is updated."
      onconfirm={async () => {
        await money.removeExpense(before.id);
        showToast('Expense removed.');
        close();
      }}
    >
      Delete
    </ConfirmButton>
  {/snippet}
</Sheet>
