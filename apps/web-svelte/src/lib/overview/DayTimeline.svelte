<script>
  import { activityColor } from '@chestlist/domain/activityHues';
  import { breakLabel, buildDayTimeline, formatDurationShort } from '@chestlist/domain/dayTimeline';
  import { friendlyDate } from '@chestlist/domain/dates';
  import { formatMinuteOfDay } from '@chestlist/domain/planner';
  import { taskDay } from '@chestlist/domain/taskList';
  import Plus from '@lucide/svelte/icons/plus';
  import { slide } from 'svelte/transition';
  import { activityIcon } from '../planner/activity-icon.js';
  import { goTo } from '../state/router.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { addTask, tasksFor, toggleBlock, toggleTask } from '../stores/planner.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import { ms } from '../ui/motion.js';

  /** The day in order: blocks as tall as they are long, free time between them, then other tasks. */
  let { data, date } = $props();

  const SHORT_LIST = 4;
  const OVERDUE_SHOWN = 3;

  const isToday = $derived(date === clock.today);
  const blocks = $derived(data.todayBlocks);
  const rows = $derived(
    buildDayTimeline(blocks, isToday ? clock.minute : null, date < clock.today)
  );
  const lists = $derived(tasksFor(data, date));
  const taskById = $derived(new Map(lists.day.map((task) => [task.id, task])));

  // A task with its own block is already in the timeline.
  const inBlocks = $derived(new Set(blocks.map((block) => block.taskId)));
  const anytime = $derived(lists.day.filter((task) => !inBlocks.has(task.id)));
  const open = $derived(anytime.filter((task) => task.status !== 'done'));
  const finished = $derived(anytime.filter((task) => task.status === 'done'));

  const isBlockDone = (block) =>
    block.isCompleted || taskById.get(block.taskId)?.status === 'done';
  const loose = $derived(blocks.filter((block) => !taskById.has(block.taskId)));
  const total = $derived(lists.day.length + loose.length);
  const done = $derived(
    lists.day.filter((task) => task.status === 'done').length +
      loose.filter((block) => block.isCompleted).length
  );

  let isAllShown = $state(false);
  let isDoneShown = $state(false);
  let title = $state('');
  let isAdding = $state(false);

  const height = (minutes) => Math.round(Math.min(148, Math.max(56, 40 + minutes * 0.9)));

  function toggle(block) {
    const task = taskById.get(block.taskId);
    return task ? toggleTask(task) : toggleBlock(block);
  }

  async function add(event) {
    event.preventDefault();
    if (!title.trim() || isAdding) return;
    isAdding = true;
    if (await act(() => addTask({ title: title.trim(), scheduledDate: date }))) title = '';
    isAdding = false;
  }
</script>

{#snippet taskRow(task, note)}
  <li class="row" transition:slide={{ duration: ms(180) }}>
    <ClayIcon name={activityIcon(task)} size={26} />
    <span class={['row__main', task.status === 'done' && 'is-done']}>
      <span>
        {#if task.isTopThree}<span class="day-star" role="img" aria-label="Top 3">★</span>{/if}
        {task.title}
      </span>
      {#if note}<span class="row__sub">{note}</span>{/if}
    </span>
    <Stamp
      done={task.status === 'done'}
      label="Done: {task.title}"
      onclick={() => toggleTask(task)}
    />
  </li>
{/snippet}

<section class="sk-card at-card sect" aria-labelledby="day-title">
  <div class="sect__head">
    <div>
      <h2 id="day-title" class="font-display sect__title">{isToday ? 'Today' : 'That day'}</h2>
      <p class="quiet">{total > 0 ? `${done} of ${total} done` : 'Nothing planned yet'}</p>
    </div>
    <KeycapButton variant="porcelain" onclick={() => goTo('/planner/today')}>
      Open Planner
    </KeycapButton>
  </div>

  {#if rows.length > 0}
    <ol class="timeline" aria-label="Time plan">
      {#each rows as row (row.kind === 'gap' ? `gap-${row.startMinute}` : row.block.id)}
        {#if row.kind === 'gap'}
          <li class="timeline__gap">
            {row.isNow ? 'Free now. ' : ''}{breakLabel(row.minutes)}
          </li>
        {:else}
          <li class="timeline__row" data-state={row.state}>
            <span class="timeline__time tabular">{formatMinuteOfDay(row.block.startMinute)}</span>
            <span
              class="timeline__capsule"
              style:--tape={activityColor(row.block.category, row.block.title)}
              style:block-size="{height(row.durationMinutes)}px"
              aria-hidden="true"
            >
              <span
                class="timeline__passed"
                style:block-size="{(isBlockDone(row.block) ? 1 : row.progress) * 100}%"
              ></span>
              <ClayIcon name={activityIcon(row.block)} size={24} />
            </span>
            <span class={['row__main', isBlockDone(row.block) && 'is-done']}>
              {#if !isBlockDone(row.block) && row.state === 'now'}
                <span class="timeline__now">{formatDurationShort(row.minutesLeft)} left</span>
              {:else if !isBlockDone(row.block) && row.state === 'next'}
                <span class="timeline__now">Next</span>
              {/if}
              <strong>{row.block.title}</strong>
              <span class="row__sub">
                Until {formatMinuteOfDay(row.block.endMinute)}, {formatDurationShort(
                  row.durationMinutes
                )}
              </span>
            </span>
            <Stamp
              done={isBlockDone(row.block)}
              label="Done: {row.block.title}"
              onclick={() => toggle(row.block)}
            />
          </li>
        {/if}
      {/each}
    </ol>
  {/if}

  {#if anytime.length > 0}
    <div>
      <h3 class="list-title">Anytime</h3>
      <ul class="rows">
        {#each isAllShown ? open : open.slice(0, SHORT_LIST) as task (task.id)}
          {@render taskRow(task)}
        {/each}
      </ul>
      {#if open.length === 0}<p class="quiet">All done here.</p>{/if}
      <div class="sect__tools">
        {#if open.length > SHORT_LIST}
          <button type="button" class="ui-link" onclick={() => (isAllShown = !isAllShown)}>
            {isAllShown ? 'Show less' : `Show ${open.length - SHORT_LIST} more`}
          </button>
        {/if}
        {#if finished.length > 0}
          <button
            type="button"
            class="ui-link"
            aria-expanded={isDoneShown}
            onclick={() => (isDoneShown = !isDoneShown)}
          >
            {isDoneShown ? 'Hide done' : `Done (${finished.length})`}
          </button>
        {/if}
      </div>
      {#if isDoneShown}
        <ul class="rows">
          {#each finished as task (task.id)}{@render taskRow(task)}{/each}
        </ul>
      {/if}
    </div>
  {/if}

  {#if lists.overdue.length > 0}
    <div>
      <h3 class="list-title">From earlier days</h3>
      <ul class="rows">
        {#each lists.overdue.slice(0, OVERDUE_SHOWN) as task (task.id)}
          {@render taskRow(task, `From ${friendlyDate(taskDay(task), 'short')}`)}
        {/each}
      </ul>
    </div>
  {/if}

  <form class="sk-well add-row" onsubmit={add}>
    <input
      class="chest-input"
      aria-label="Add a task for {isToday ? 'today' : 'this day'}"
      placeholder="Add a task"
      autocomplete="off"
      maxlength={200}
      bind:value={title}
    />
    <KeycapButton type="submit" disabled={isAdding || !title.trim()}>
      <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add
    </KeycapButton>
  </form>
</section>
