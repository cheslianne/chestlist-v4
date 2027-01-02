<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { TOP_THREE_LIMIT, dayTaskProgress, taskDay } from '@chestlist/domain/taskList';
  import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
  import Plus from '@lucide/svelte/icons/plus';
  import { act } from '../stores/act.js';
  import { addTask, editTask, tasksFor } from '../stores/planner.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import CategoryField from './CategoryField.svelte';
  import TaskRow from './TaskRow.svelte';
  import TaskSheet from './TaskSheet.svelte';
  import TaskZone from './TaskZone.svelte';
  import { PRIORITIES } from './choices.js';

  /** The day's tasks: the starred top 3, the rest by priority, then what is done (ADR-083). */
  let { data, date } = $props();

  const ALL = '';

  const lists = $derived(tasksFor(data, date));
  const categories = $derived([...new Set(lists.day.map((task) => task.category))].sort());
  let filter = $state(ALL);
  const isFiltered = $derived(filter !== ALL && categories.includes(filter));
  const shown = $derived(
    isFiltered ? lists.day.filter((task) => task.category === filter) : lists.day
  );
  const open = $derived(shown.filter((task) => task.status !== 'done'));
  const starred = $derived(open.filter((task) => task.isTopThree));
  const anytime = $derived(open.filter((task) => !task.isTopThree));
  const done = $derived(shown.filter((task) => task.status === 'done'));
  const progress = $derived(dayTaskProgress(lists.day));

  let wantsArrange = $state(false);
  const canArrange = $derived(!isFiltered && (starred.length > 1 || anytime.length > 1));
  const isArranging = $derived(wantsArrange && canArrange);
  let moveNote = $state('');

  const projects = $derived(new Map(data.projects.map((p) => [p.id, p.title])));
  const projectOf = (task) => projects.get(task.projectId);

  let editing = $state(null);
  const onedit = (task) => (editing = task);

  // ---- Adding ----
  let title = $state('');
  let priority = $state('medium');
  let category = $state('General');
  let isStarred = $state(false);
  let isBusy = $state(false);

  async function add(event) {
    event.preventDefault();
    if (!title.trim() || isBusy) return;
    isBusy = true;
    const isSaved = await act(() =>
      addTask({
        title: title.trim(),
        scheduledDate: date,
        priority,
        category: category ?? 'General',
        isTopThree: isStarred,
      })
    );
    isBusy = false;
    if (!isSaved) return;
    title = '';
    priority = 'medium';
    isStarred = false;
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="tasks-title">
  <div class="sect__head">
    <div>
      <h2 id="tasks-title" class="font-display sect__title">Tasks</h2>
      {#if lists.day.length > 0}
        <p class="quiet">{progress.completed} of {progress.total} done</p>
      {/if}
    </div>
    {#if canArrange}
      <KeycapButton
        variant="ghost"
        aria-pressed={isArranging}
        onclick={() => (wantsArrange = !wantsArrange)}
      >
        <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden="true" />
        {isArranging ? 'Done arranging' : 'Arrange'}
      </KeycapButton>
    {/if}
  </div>

  <form class="sect" onsubmit={add}>
    <div class="sk-well add-row">
      <input
        id="new-task-title"
        class="chest-input"
        aria-label="New task"
        placeholder="What needs doing?"
        autocomplete="off"
        maxlength={200}
        bind:value={title}
      />
      <KeycapButton type="submit" disabled={!title.trim() || isBusy}>
        <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add
      </KeycapButton>
    </div>
    <details class="fold">
      <summary>Priority, category and star</summary>
      <div class="ui-form">
        <SelectField label="Priority" options={PRIORITIES} bind:value={priority} />
        <CategoryField bind:value={category} />
        <label class="ui-check">
          <input type="checkbox" bind:checked={isStarred} /> One of the day's top 3
        </label>
      </div>
    </details>
  </form>

  {#if categories.length > 2}
    <div class="ui-chips" role="group" aria-label="Show one category">
      {#each [ALL, ...categories] as name (name)}
        <button
          type="button"
          class="ui-chip"
          aria-pressed={name === (isFiltered ? filter : ALL)}
          onclick={() => (filter = name)}
        >
          {name || 'All'}
        </button>
      {/each}
    </div>
  {/if}

  <p class="sr-only" role="status">{moveNote}</p>
  {#if lists.day.length === 0}
    <p class="empty">
      No tasks for {friendlyDate(date, 'short')} yet. Add one above and star up to {TOP_THREE_LIMIT}.
    </p>
  {/if}
  {#if starred.length > 0}
    <div>
      <h3 class="list-title">Top {TOP_THREE_LIMIT}</h3>
      <TaskZone
        tasks={starred}
        label="Top 3 tasks"
        {isArranging}
        {projectOf}
        {onedit}
        onmoved={(note) => (moveNote = note)}
      />
    </div>
  {/if}
  {#if anytime.length > 0}
    <div>
      <h3 class="list-title">Anytime</h3>
      <TaskZone
        tasks={anytime}
        label="Anytime tasks"
        {isArranging}
        {projectOf}
        {onedit}
        onmoved={(note) => (moveNote = note)}
      />
    </div>
  {/if}
  {#if done.length > 0}
    <details class="fold">
      <summary>Done ({done.length})</summary>
      <ul class="rows">
        {#each done as task (task.id)}
          <li class="row task"><TaskRow {task} project={projectOf(task)} {onedit} /></li>
        {/each}
      </ul>
    </details>
  {/if}

  {#if lists.overdue.length > 0}
    <div>
      <h3 class="list-title">Left from before</h3>
      <ul class="rows">
        {#each lists.overdue as task (task.id)}
          <li class="row task">
            <TaskRow
              {task}
              note="From {friendlyDate(taskDay(task), 'short')}"
              project={projectOf(task)}
              {onedit}
              {tools}
            />
            {#snippet tools()}
              <KeycapButton
                variant="porcelain"
                onclick={() => act(() => editTask(task, { scheduledDate: date, dueDate: date }))}
              >
                Move here<span class="sr-only">: {task.title}</span>
              </KeycapButton>
            {/snippet}
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</section>

{#if editing}<TaskSheet task={editing} onclose={() => (editing = null)} />{/if}
