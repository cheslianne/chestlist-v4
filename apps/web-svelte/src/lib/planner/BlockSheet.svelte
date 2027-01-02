<script>
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { addBlock, editBlock, removeBlock } from '../stores/planner.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import CategoryField from './CategoryField.svelte';
  import { PRIORITIES, blockTimes, changedFields, toTimeField } from './choices.js';

  /** Adds a time block to `date`, or changes one. A linked task follows its block (ADR-083). */
  let { block = null, date, startMinute = 9 * 60, onclose } = $props();

  const before = untrack(() => block);
  let title = $state(before?.title ?? '');
  let start = $state(untrack(() => toTimeField(before?.startMinute ?? startMinute)));
  let end = $state(
    untrack(() => toTimeField(before?.endMinute ?? Math.min(24 * 60, startMinute + 60)))
  );
  let priority = $state(before?.priority ?? 'medium');
  let category = $state(before?.category ?? null);

  async function save() {
    const times = blockTimes(start, end);
    if (!title.trim()) throw new UserSafeError('Give the block a name.');
    if (!times) throw new UserSafeError('Pick an end time after the start time.');
    const fields = { title: title.trim(), ...times, priority, category };
    if (!before) return addBlock({ planDate: date, ...fields });
    const changed = changedFields({ ...before, category: before.category ?? null }, fields);
    return Object.keys(changed).length > 0 ? editBlock(before, changed) : undefined;
  }
</script>

<Sheet
  title={before ? 'Edit time block' : 'Plan some time'}
  description={before?.taskId ? 'Its task changes with it.' : undefined}
  submitLabel={before ? 'Save changes' : 'Add to plan'}
  {onclose}
  onsubmit={save}
  extra={before ? remove : undefined}
>
  <Field label="What" maxlength={160} data-autofocus bind:value={title} />
  <div class="ui-pair">
    <Field label="Starts" type="time" step={900} bind:value={start} />
    <Field label="Ends" type="time" step={900} bind:value={end} />
  </div>
  <SelectField label="Priority" options={PRIORITIES} bind:value={priority} />
  <CategoryField none="None" bind:value={category} />
</Sheet>

{#snippet remove(close)}
  <span class="sheet-delete">
    <ConfirmButton
      title="Remove this block?"
      description="“{before.title}” leaves your time plan.{before.taskId
        ? ' Its task stays in your list.'
        : ''}"
      confirmLabel="Remove block"
      onconfirm={async () => {
        await removeBlock(before);
        close();
      }}
    >
      Remove
    </ConfirmButton>
  </span>
{/snippet}
