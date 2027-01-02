<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { computeGoalProgress } from '@chestlist/domain/goals';
  import { MONTH_LABELS_SHORT } from '@chestlist/domain/habits';
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import Pencil from '@lucide/svelte/icons/pencil';
  import X from '@lucide/svelte/icons/x';
  import { goals as api } from '../api/goals.js';
  import { act } from '../stores/act.js';
  import { goalYear } from '../stores/year.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import Stamp from '../ui/Stamp.svelte';

  /** One goal: its steps, its status and the projects that serve it. */
  let { goal, projects, onedit } = $props();

  const progress = $derived(computeGoalProgress(goal, goal.subgoals));
  const area = $derived(LIFE_AREA_META[goal.lifeArea]);
  const when = $derived.by(() => {
    if (goal.targetDate) return `by ${friendlyDate(goal.targetDate, 'short')}`;
    return goal.month ? `${MONTH_LABELS_SHORT[goal.month - 1]} ${goal.year}` : `all of ${goal.year}`;
  });
  let step = $state('');

  const save = (change) =>
    act(async () => {
      await change();
      await goalYear.refresh();
    });

  async function addStep(event) {
    event.preventDefault();
    if (step.trim() && (await save(() => api.addStep(goal.id, step.trim())))) step = '';
  }
</script>

<li class="sk-card at-card sect">
  <div class="year-goal__head">
    <div class="row__main">
      <h3 class="font-display year-goal__title">{goal.title}</h3>
      <p class="row__sub">
        <span class="task__dot" style:background-color={area.color} aria-hidden="true"></span>
        {area.label}, {when}
      </p>
    </div>
    <span class="row__end">
      <button
        type="button"
        class="ui-icon-button"
        aria-label="Edit {goal.title}"
        onclick={() => onedit(goal)}
      >
        <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <ConfirmButton
        label="Delete {goal.title}"
        title="Delete this goal?"
        description="“{goal.title}” and its steps are deleted."
        confirmLabel="Delete goal"
        onconfirm={() => save(() => api.remove(goal.id))}
      />
    </span>
  </div>
  <Meter percent={progress.percentage} label="{goal.title} progress" />
  <label class="project__goal">
    <span class="tabular">{progress.percentage}%</span>
    <select
      class="chest-input"
      aria-label="Status of {goal.title}"
      value={goal.status}
      onchange={(event) => {
        const status = event.currentTarget.value;
        void save(() => api.update(goal.id, { status }));
      }}
    >
      <option value="not_started">Not started</option>
      <option value="in_progress">In progress</option>
      <option value="achieved">Reached</option>
    </select>
  </label>
  {#if projects.length > 0}
    <ul class="rows" aria-label="Projects for {goal.title}">
      {#each projects as project (project.id)}
        <li class="row">
          <ClayIcon name="folder" size={24} />
          <span class="row__main">{project.title}</span>
          <span class="quiet tabular">
            {project.progress.totalTasks > 0
              ? `${project.progress.doneTasks} of ${project.progress.totalTasks} tasks`
              : 'No tasks yet'}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
  {#if goal.subgoals.length > 0}
    <ul class="rows">
      {#each goal.subgoals as sub (sub.id)}
        <li class="row task">
          <Stamp
            done={sub.completed}
            label="Done: {sub.title}"
            onclick={() => save(() => api.checkStep(sub.id, !sub.completed))}
          />
          <span class={['row__main', sub.completed && 'is-done']}>{sub.title}</span>
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Remove {sub.title}"
            onclick={() => save(() => api.removeStep(sub.id))}
          >
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  <form class="sk-well add-row" onsubmit={addStep}>
    <input
      class="chest-input"
      aria-label="New step for {goal.title}"
      placeholder="Add a step"
      maxlength={180}
      autocomplete="off"
      bind:value={step}
    />
    <KeycapButton type="submit" variant="porcelain" disabled={!step.trim()}>Add</KeycapButton>
  </form>
</li>
