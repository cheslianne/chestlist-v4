<script>
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import { planner as api } from '../api/planner.js';
  import { UserSafeError } from '../errors.js';
  import { plannerDay } from '../stores/planner.svelte.js';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { AREAS } from './choices.js';

  let { goals, onclose } = $props();

  let title = $state('');
  let lifeArea = $state('growth');
  let targetDate = $state('');
  let goalId = $state('');

  async function save() {
    if (!title.trim()) throw new UserSafeError('Give the project a name.');
    await api.createProject({
      title: title.trim(),
      lifeArea,
      color: LIFE_AREA_META[lifeArea].color,
      targetDate: targetDate || null,
      goalId: goalId || null,
    });
    await plannerDay.refresh();
  }
</script>

<Sheet title="New project" submitLabel="Add project" {onclose} onsubmit={save}>
  <Field label="Project" maxlength={140} data-autofocus bind:value={title} />
  <div class="ui-pair">
    <SelectField label="Life area" options={AREAS} bind:value={lifeArea} />
    <Field label="Finish by (optional)" type="date" bind:value={targetDate} />
  </div>
  <SelectField
    label="Which goal does it serve?"
    options={[
      { value: '', label: 'No goal yet' },
      ...goals.map((g) => ({ value: g.id, label: g.title })),
    ]}
    bind:value={goalId}
  />
</Sheet>
