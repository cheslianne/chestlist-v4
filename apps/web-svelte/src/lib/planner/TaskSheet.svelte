<script>
  import { taskDay } from '@chestlist/domain/taskList';
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { editTask, plannerDay, removeTask } from '../stores/planner.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import CategoryField from './CategoryField.svelte';
  import { PRIORITIES, changedFields } from './choices.js';

  let { task, onclose } = $props();

  const before = untrack(() => ({
    title: task.title,
    priority: task.priority,
    category: task.category,
    projectId: task.projectId ?? null,
    estimatedMinutes: task.estimatedMinutes ?? null,
    scheduledDate: taskDay(task),
  }));
  let title = $state(before.title);
  let priority = $state(before.priority);
  let category = $state(before.category);
  let projectId = $state(before.projectId ?? '');
  let minutes = $state(String(before.estimatedMinutes ?? ''));
  let date = $state(before.scheduledDate ?? '');

  const projects = $derived([
    { value: '', label: 'None' },
    ...(plannerDay.data?.projects ?? []).map((p) => ({ value: p.id, label: p.title })),
  ]);

  async function save() {
    const estimatedMinutes = String(minutes ?? '').trim() ? Number(minutes) : null;
    if (!title.trim()) throw new UserSafeError('Give the task a name.');
    if (
      estimatedMinutes !== null &&
      !(Number.isInteger(estimatedMinutes) && estimatedMinutes >= 5 && estimatedMinutes <= 720)
    ) {
      throw new UserSafeError('Minutes go from 5 to 720.');
    }
    const fields = changedFields(before, {
      title: title.trim(),
      priority,
      category: category ?? 'General',
      projectId: projectId || null,
      estimatedMinutes,
      scheduledDate: date || null,
    });
    if ('scheduledDate' in fields) fields.dueDate = fields.scheduledDate;
    if (Object.keys(fields).length > 0) await editTask(task, fields);
  }
</script>

<Sheet title="Edit task" submitLabel="Save changes" {onclose} onsubmit={save}>
  <Field label="Task" maxlength={200} bind:value={title} />
  <div class="ui-pair">
    <Field label="Day" type="date" bind:value={date} />
    <SelectField label="Priority" options={PRIORITIES} bind:value={priority} />
  </div>
  <CategoryField bind:value={category} />
  <div class="ui-pair">
    <Field label="Takes (minutes)" inputmode="numeric" maxlength={3} bind:value={minutes} />
    <SelectField label="Project" options={projects} bind:value={projectId} />
  </div>
  {#snippet extra(close)}
    <span class="sheet-delete">
      <ConfirmButton
        title="Delete this task?"
        description="“{task.title}” is deleted. Time you planned for it stays in the time plan."
        onconfirm={async () => {
          await removeTask(task);
          close();
        }}
      >
        Delete
      </ConfirmButton>
    </span>
  {/snippet}
</Sheet>
