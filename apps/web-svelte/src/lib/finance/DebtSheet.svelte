<script>
  import { untrack } from 'svelte';
  import { DEBT_TYPES } from '../api/debts.js';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';

  /** Adds a debt, or changes one. Payments already made always stay. */
  let { debt = null, onclose } = $props();

  const before = untrack(() => debt);
  let title = $state(before?.title ?? '');
  let total = $state(centavosToInput(before?.totalCentavos));
  let type = $state(before?.type ?? 'paylater');
  let dueDate = $state(before?.dueDate ?? '');
  let dueTime = $state(before?.dueTime ?? '09:00');
  let isReminding = $state(before?.remindersEnabled ?? true);
  let installments = $state(String(before?.installmentCount ?? ''));
  let notes = $state(before?.notes ?? '');

  async function save() {
    const totalCentavos = typedCentavos(total);
    const installmentCount = String(installments ?? '').trim() ? Number(installments) : null;
    if (!title.trim()) throw new UserSafeError('Give the debt a name.');
    if (totalCentavos <= 0) throw new UserSafeError('Enter a total greater than ₱0.');
    if (before && totalCentavos < before.paidCentavos) {
      throw new UserSafeError(
        `The total can't be less than the ${peso(before.paidCentavos)} already paid.`
      );
    }
    if (!dueDate) throw new UserSafeError('Pick a due date.');
    if (
      installmentCount !== null &&
      !(Number.isInteger(installmentCount) && installmentCount >= 1 && installmentCount <= 120)
    ) {
      throw new UserSafeError('Installments go from 1 to 120.');
    }
    await money.saveDebt(before, {
      title: title.trim(),
      type,
      totalCentavos,
      dueDate,
      dueTime: dueTime || '09:00',
      remindersEnabled: isReminding,
      notes: notes.trim(),
      ...(installmentCount && { installmentCount }),
    });
    showToast(before ? 'Debt updated.' : 'Debt added.');
  }
</script>

<Sheet
  title={before ? 'Edit debt' : 'Add a debt'}
  description={before && before.paidCentavos > 0
    ? `Payments stay as they are (${peso(before.paidCentavos)} paid).`
    : undefined}
  submitLabel={before ? 'Save changes' : 'Add debt'}
  {onclose}
  onsubmit={save}
>
  <Field label="What or who is it for?" maxlength={80} data-autofocus bind:value={title} />
  <div class="ui-pair">
    <AmountField label="Total" bind:value={total} />
    <SelectField label="Kind" options={DEBT_TYPES} bind:value={type} />
  </div>
  <div class="ui-pair">
    <Field label="Due date" type="date" bind:value={dueDate} />
    <Field label="Time" type="time" bind:value={dueTime} />
  </div>
  <Field
    label="Number of installments (optional)"
    inputmode="numeric"
    maxlength={3}
    bind:value={installments}
  />
  <label class="ui-check">
    <input type="checkbox" bind:checked={isReminding} />
    Point it out from 3 days before it is due
  </label>
  <TextArea label="Notes (optional)" rows={2} maxlength={500} bind:value={notes} />
</Sheet>
