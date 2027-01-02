<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { taskDay } from '@chestlist/domain/taskList';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { editTask } from '../stores/planner.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import TaskRow from './TaskRow.svelte';
  import TaskSheet from './TaskSheet.svelte';
  import { OPEN_FILTERS, openTasks } from './calendar.js';

  let { data, date } = $props();

  const FIRST = 8;

  let filter = $state('all');
  let isAllShown = $state(false);
  let editing = $state(null);
  const filters = $derived(
    OPEN_FILTERS.map((f) => ({ ...f, count: openTasks(data.tasks, f.value, clock.today).length }))
  );
  const tasks = $derived(openTasks(data.tasks, filter, clock.today));
  const projects = $derived(new Map(data.projects.map((p) => [p.id, p.title])));

  function noteFor(task) {
    const on = taskDay(task);
    if (!on) return 'No date';
    return on === clock.today ? 'Today' : friendlyDate(on, 'short');
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="open-title">
  <h2 id="open-title" class="font-display sect__title">Open tasks</h2>
  <div class="ui-chips" role="group" aria-label="Which tasks">
    {#each filters as option (option.value)}
      <button
        type="button"
        class="ui-chip"
        aria-pressed={filter === option.value}
        onclick={() => {
          filter = option.value;
          isAllShown = false;
        }}
      >
        {option.label} <span class="tabular">{option.count}</span>
      </button>
    {/each}
  </div>
  <ul class="rows">
    {#each isAllShown ? tasks : tasks.slice(0, FIRST) as task (task.id)}
      <li class="row task">
        <TaskRow
          {task}
          note={noteFor(task)}
          project={projects.get(task.projectId)}
          onedit={(next) => (editing = next)}
          tools={taskDay(task) === date ? undefined : tools}
        />
        {#snippet tools()}
          <KeycapButton
            variant="porcelain"
            onclick={() => act(() => editTask(task, { scheduledDate: date, dueDate: date }))}
          >
            Move here<span class="sr-only">: {task.title}, to {friendlyDate(date, 'short')}</span>
          </KeycapButton>
        {/snippet}
      </li>
    {:else}
      <li class="empty">Nothing open here.</li>
    {/each}
  </ul>
  {#if tasks.length > FIRST}
    <div>
      <button type="button" class="ui-link" onclick={() => (isAllShown = !isAllShown)}>
        {isAllShown ? 'Show less' : `Show ${tasks.length - FIRST} more`}
      </button>
    </div>
  {/if}
  <p class="quiet">Move here puts a task on {friendlyDate(date, 'short')}, the day you picked.</p>
</section>

{#if editing}<TaskSheet task={editing} onclose={() => (editing = null)} />{/if}
