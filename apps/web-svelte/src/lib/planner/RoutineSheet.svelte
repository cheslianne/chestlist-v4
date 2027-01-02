<script>
  import { untrack } from 'svelte';
  import { routines as api } from '../api/planner.js';
  import { UserSafeError } from '../errors.js';
  import { routines } from '../stores/planner.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { ROUTINE_ICONS } from './routine-icons.js';

  let { routine = null, onclose } = $props();

  let name = $state(untrack(() => routine?.name ?? ''));
  let icon = $state(untrack(() => routine?.icon ?? 'star'));

  async function save() {
    if (!name.trim()) throw new UserSafeError('Give the routine a name.');
    if (routine) await api.update(routine.id, { name: name.trim(), icon });
    else await api.create(name.trim(), icon);
    await routines.refresh();
  }
</script>

<Sheet
  title={routine ? 'Edit routine' : 'New routine'}
  submitLabel={routine ? 'Save changes' : 'Add routine'}
  {onclose}
  onsubmit={save}
>
  <Field
    label="Name"
    placeholder="Study warm-up"
    maxlength={40}
    data-autofocus
    bind:value={name}
  />
  <fieldset>
    <legend>Picture</legend>
    <div class="swatches">
      {#each Object.entries(ROUTINE_ICONS) as [key, clay] (key)}
        <button
          type="button"
          class="swatch"
          aria-label={clay}
          aria-pressed={icon === key}
          onclick={() => (icon = key)}
        >
          <ClayIcon name={clay} size={30} />
        </button>
      {/each}
    </div>
  </fieldset>
</Sheet>
