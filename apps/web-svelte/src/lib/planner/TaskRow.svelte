<script>
  import { PRIORITY_META } from '@chestlist/domain/planner';
  import { formatDurationShort } from '@chestlist/domain/dayTimeline';
  import { activityColor } from '@chestlist/domain/activityHues';
  import { isTopPriority } from '@chestlist/domain/taskList';
  import Star from '@lucide/svelte/icons/star';
  import { toggleStar, toggleTask } from '../stores/planner.svelte.js';
  import Stamp from '../ui/Stamp.svelte';

  /** One task: stamp it, open it to edit, or star it. `tools` takes the star's place. */
  let { task, note, project, onedit, tools } = $props();

  const isDone = $derived(task.status === 'done');
  const details = $derived(
    [
      note,
      task.category !== 'General' && task.category,
      project,
      task.estimatedMinutes && formatDurationShort(task.estimatedMinutes),
    ].filter(Boolean)
  );
</script>

<Stamp done={isDone} label="Done: {task.title}" onclick={() => toggleTask(task)} />
<button
  type="button"
  class={['task__open', isDone && 'is-done']}
  onclick={() => onedit(task)}
>
  <span class="sr-only">Edit</span>
  <span class="task__title">{task.title}</span>
  {#if details.length > 0 || isTopPriority({ priority: task.priority })}
    <span class="row__sub">
      <span
        class="task__dot"
        style:background-color={activityColor(task.category, task.title)}
        aria-hidden="true"
      ></span>
      {#if isTopPriority({ priority: task.priority }) && !isDone}
        <span class="priority" data-priority={task.priority}>
          {PRIORITY_META[task.priority].shortLabel}
        </span>
      {/if}
      {details.join(', ')}
    </span>
  {/if}
</button>
{#if tools}
  {@render tools()}
{:else if !isDone}
  <button
    type="button"
    class="ui-icon-button task__star"
    aria-pressed={task.isTopThree}
    aria-label="Top 3: {task.title}"
    onclick={() => toggleStar(task)}
  >
    <Star size={19} strokeWidth={1.75} aria-hidden="true" />
  </button>
{/if}
