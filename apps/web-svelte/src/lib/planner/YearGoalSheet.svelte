<script>
  import { MONTH_LABELS_SHORT } from '@chestlist/domain/habits';
  import { untrack } from 'svelte';
  import { goals as api } from '../api/goals.js';
  import { UserSafeError } from '../errors.js';
  import { goalYear } from '../stores/year.svelte.js';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { AREAS } from './choices.js';

  let { goal = null, year, month = null, onclose } = $props();

  const before = untrack(() => goal);
  let title = $state(before?.title ?? '');
  let lifeArea = $state(before?.lifeArea ?? 'growth');
  let when = $state(untrack(() => String((before ? before.month : month) ?? '')));
  let targetDate = $state(before?.targetDate ?? '');

  const months = $derived([
    { value: '', label: `All of ${year}` },
    ...MONTH_LABELS_SHORT.map((label, i) => ({ value: String(i + 1), label: `${label} ${year}` })),
  ]);

  async function save() {
    if (!title.trim()) throw new UserSafeError('Give the goal a name.');
    const fields = {
      title: title.trim(),
      lifeArea,
      month: when ? Number(when) : null,
      targetDate: targetDate || null,
    };
    await (before ? api.update(before.id, fields) : api.create({ ...fields, year }));
    await goalYear.refresh();
  }
</script>

<Sheet
  title={before ? 'Edit goal' : 'New goal'}
  description={before ? undefined : 'You can break it into steps after you save it.'}
  submitLabel={before ? 'Save changes' : 'Add goal'}
  {onclose}
  onsubmit={save}
>
  <Field
    label="Goal"
    placeholder="Finish my thesis draft"
    maxlength={180}
    data-autofocus
    bind:value={title}
  />
  <div class="ui-pair">
    <SelectField label="Life area" options={AREAS} bind:value={lifeArea} />
    <SelectField label="When" options={months} bind:value={when} />
  </div>
  <Field label="Target date (optional)" type="date" bind:value={targetDate} />
</Sheet>
