<script>
  import { untrack } from 'svelte';
  import { bucket } from '../api/bucket.js';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { changeBucket } from '../stores/pursuits.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import { CATEGORY_OPTIONS } from './bucket.js';

  let { item, onclose } = $props();

  const MIN_YEAR = 2020;
  const MAX_YEAR = 2100;
  let form = $state(
    untrack(() => ({
      title: item?.title ?? '',
      category: item?.category ?? 'travel',
      targetYear: String(item?.targetYear ?? ''),
      cost: item?.costCentavos ? centavosToInput(item.costCentavos) : '',
      savingsGoalId: item?.savingsGoalId ?? '',
      note: item?.note ?? '',
    }))
  );
  const jars = $derived([
    { value: '', label: 'No savings jar' },
    ...money.goals.map(({ id, title }) => ({ value: id, label: title })),
  ]);

  async function save() {
    const title = form.title.trim();
    if (!title) throw new UserSafeError('What do you want to do?');
    const targetYear = Number(form.targetYear) || null;
    if (targetYear !== null && !(targetYear >= MIN_YEAR && targetYear <= MAX_YEAR)) {
      throw new UserSafeError(`Pick a year from ${MIN_YEAR} to ${MAX_YEAR}.`);
    }
    await changeBucket(() =>
      bucket.save(item?.id, {
        title,
        category: form.category,
        targetYear,
        costCentavos: form.cost.trim() ? typedCentavos(form.cost) : null,
        savingsGoalId: form.savingsGoalId || null,
        note: form.note.trim() || null,
      })
    );
    showToast(item ? 'Wish updated.' : `${title} is on your list.`);
  }
</script>

<Sheet
  title={item ? 'Edit wish' : 'Add to your list'}
  submitLabel={item ? 'Save changes' : 'Add to my list'}
  onsubmit={save}
  {onclose}
>
  <Field label="What do you want to do?" maxlength="140" bind:value={form.title} />
  <div class="ui-pair">
    <SelectField label="Kind" options={CATEGORY_OPTIONS} bind:value={form.category} />
    <Field
      label="Year"
      type="number"
      inputmode="numeric"
      min={MIN_YEAR}
      max={MAX_YEAR}
      bind:value={form.targetYear}
    />
  </div>
  <div class="ui-pair">
    <AmountField label="Cost, if any" bind:value={form.cost} />
    <SelectField label="Savings jar" options={jars} bind:value={form.savingsGoalId} />
  </div>
  <TextArea label="Note" rows={3} maxlength="500" bind:value={form.note} />
</Sheet>
