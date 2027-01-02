<script>
  import { formatDurationShort } from '@chestlist/domain/dayTimeline';
  import { formatMinuteOfDay, sortTimeBlocks } from '@chestlist/domain/planner';
  import { activityColor } from '@chestlist/domain/activityHues';
  import Plus from '@lucide/svelte/icons/plus';
  import { MediaQuery } from 'svelte/reactivity';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { editBlock, listBlockAsTask, plannerDay, toggleBlock } from '../stores/planner.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import BlockSheet from './BlockSheet.svelte';
  import TimeGrid from './TimeGrid.svelte';
  import { activityIcon } from './activity-icon.js';

  let { data, date } = $props();

  const isPhone = new MediaQuery('(max-width: 767.98px)');
  let chosen = $state(null);
  const view = $derived(chosen ?? (isPhone.current ? 'list' : 'grid'));

  const blocks = $derived(sortTimeBlocks(data.todayBlocks));
  const events = $derived(data.googleEvents.filter((event) => event.date === date));
  const timed = $derived(
    events.filter((e) => !e.allDay && e.startMinute != null && e.endMinute > e.startMinute)
  );
  const allDay = $derived(events.filter((event) => !timed.includes(event)));
  const planned = $derived(blocks.reduce((sum, b) => sum + b.endMinute - b.startMinute, 0));

  /** null, 'new', or the block being edited */
  let editing = $state(null);
  /** After the last block, or the next half hour of today. */
  const nextStart = $derived.by(() => {
    const last = Math.max(0, ...blocks.map((b) => b.endMinute));
    const soon = date === clock.today ? Math.ceil(clock.minute / 30) * 30 : 9 * 60;
    return Math.min(23 * 60, Math.max(last, soon));
  });

  async function move(block, times) {
    plannerDay.patch((current) => ({
      ...current,
      todayBlocks: current.todayBlocks.map((b) => (b.id === block.id ? { ...b, ...times } : b)),
    }));
    if (await act(() => editBlock(block, times))) {
      showToast(`Moved ${block.title} to ${formatMinuteOfDay(times.startMinute)}.`);
    } else await plannerDay.refresh();
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="plan-title">
  <div class="sect__head">
    <div>
      <h2 id="plan-title" class="font-display sect__title">Time plan</h2>
      {#if planned > 0}<p class="quiet">{formatDurationShort(planned)} planned</p>{/if}
    </div>
    <div class="sect__tools">
      <Segmented
        label="Show the time plan as"
        items={[
          { value: 'grid', label: 'Grid' },
          { value: 'list', label: 'List' },
        ]}
        value={view}
        onchange={(next) => (chosen = next)}
      />
      <KeycapButton variant="porcelain" onclick={() => (editing = 'new')}>
        <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add time
      </KeycapButton>
    </div>
  </div>

  {#if allDay.length > 0}
    <ul class="ui-chips" aria-label="All day, from Google Calendar">
      {#each allDay as event (event.id)}<li class="day-chip">{event.title}</li>{/each}
    </ul>
  {/if}

  {#if view === 'grid'}
    <TimeGrid
      {blocks}
      events={timed}
      now={date === clock.today ? clock.minute : null}
      onedit={(block) => (editing = block)}
      onmove={move}
    />
  {:else if blocks.length + timed.length === 0}
    <p class="empty">Nothing planned by the hour yet.</p>
  {:else}
    <ol class="rows">
      {#each blocks as block (block.id)}
        <li class="row task">
          <Stamp
            done={block.isCompleted}
            label="Done: {block.title}"
            onclick={() => toggleBlock(block)}
          />
          <button
            type="button"
            class={['task__open', block.isCompleted && 'is-done']}
            onclick={() => (editing = block)}
          >
            <span class="sr-only">Edit</span>
            <span class="task__title">{block.title}</span>
            <span class="row__sub tabular">
              <span
                class="task__dot"
                style:background-color={activityColor(block.category, block.title)}
                aria-hidden="true"
              ></span>
              {formatMinuteOfDay(block.startMinute)} to {formatMinuteOfDay(block.endMinute)}
            </span>
          </button>
          {#if !block.taskId}
            <button type="button" class="ui-link" onclick={() => listBlockAsTask(block)}>
              Add to tasks
            </button>
          {:else}
            <ClayIcon name={activityIcon(block)} size={24} />
          {/if}
        </li>
      {/each}
      {#each timed as event (event.id)}
        <li class="row">
          <ClayIcon name="calendar" size={26} />
          <span class="row__main">
            <strong>{event.title}</strong>
            <span class="row__sub tabular">
              {formatMinuteOfDay(event.startMinute)} to {formatMinuteOfDay(event.endMinute)}, Google
              Calendar
            </span>
          </span>
        </li>
      {/each}
    </ol>
  {/if}
</section>

{#if editing}
  <BlockSheet
    block={editing === 'new' ? null : editing}
    {date}
    startMinute={nextStart}
    onclose={() => (editing = null)}
  />
{/if}
