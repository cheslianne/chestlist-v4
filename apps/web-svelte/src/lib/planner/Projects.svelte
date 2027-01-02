<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import Plus from '@lucide/svelte/icons/plus';
  import { planner as api } from '../api/planner.js';
  import { act } from '../stores/act.js';
  import { plannerDay } from '../stores/planner.svelte.js';
  import { goalYear } from '../stores/year.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import ProjectSheet from './ProjectSheet.svelte';

  /** Short pushes with tasks and a deadline, each serving a goal (ADR-063). */
  let { projects } = $props();

  let isAdding = $state(false);
  const goals = $derived(goalYear.data?.goals ?? []);

  const left = (days) => {
    if (days == null) return null;
    if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} past`;
    return days === 0 ? 'Due today' : `${days} ${days === 1 ? 'day' : 'days'} left`;
  };

  const save = (change) =>
    act(async () => {
      await change();
      await plannerDay.refresh();
    });
</script>

<section class="sk-card at-card sect" aria-labelledby="projects-title">
  <div class="sect__head">
    <h2 id="projects-title" class="font-display sect__title">Projects</h2>
    <KeycapButton variant="porcelain" onclick={() => (isAdding = true)}>
      <Plus size={17} strokeWidth={2} aria-hidden="true" /> New project
    </KeycapButton>
  </div>
  <ul class="rows">
    {#each projects as project (project.id)}
      <li class="project">
        <div class="split">
          <strong>{project.title}</strong>
          <ConfirmButton
            label="Delete {project.title}"
            title="Delete this project?"
            description="“{project.title}” is deleted. Its tasks stay in your list."
            onconfirm={() => save(() => api.deleteProject(project.id))}
          />
        </div>
        <p class="row__sub">
          {[
            LIFE_AREA_META[project.lifeArea]?.label,
            project.targetDate && `by ${friendlyDate(project.targetDate, 'short')}`,
            left(project.progress.daysLeft),
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
        <Meter percent={project.progress.percent} label="{project.title} tasks done" />
        <p class="row__sub">
          {project.progress.totalTasks > 0
            ? `${project.progress.doneTasks} of ${project.progress.totalTasks} tasks done`
            : 'No tasks yet'}
        </p>
        {#if goals.length > 0}
          <label class="project__goal">
            <span>Serves</span>
            <select
              class="chest-input"
              value={project.goalId ?? ''}
              onchange={(event) => {
                const goalId = event.currentTarget.value || null;
                void save(() => api.updateProject(project.id, { goalId }));
              }}
            >
              <option value="">No goal yet</option>
              {#each goals as goal (goal.id)}<option value={goal.id}>{goal.title}</option>{/each}
            </select>
          </label>
        {/if}
      </li>
    {:else}
      <li class="empty">A thesis chapter or a trip: a few tasks with one deadline.</li>
    {/each}
  </ul>
</section>

{#if isAdding}<ProjectSheet {goals} onclose={() => (isAdding = false)} />{/if}
