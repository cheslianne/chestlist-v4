<script>
  import { activityColor } from '@chestlist/domain/activityHues';
  import { gridHourRange } from '@chestlist/domain/dayTimeline';
  import { formatMinuteOfDay, PRIORITY_META } from '@chestlist/domain/planner';
  import { isTopPriority } from '@chestlist/domain/taskList';
  import { MediaQuery } from 'svelte/reactivity';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import { activityIcon } from './activity-icon.js';
  import { SNAP_MINUTES, dragMinutes, moveWithinDay, placeInLanes } from './time-grid.js';

  /**
   * The day by the hour. Drag a block with a mouse, or press the up and down arrows on it, to move
   * it by 15 minutes. Tap or click to edit it. Google events have a dashed edge and cannot move.
   */
  let { blocks, events, now = null, onedit, onmove } = $props();

  // Fingers need taller rows than a mouse does.
  const isTouch = new MediaQuery('(pointer: coarse)');
  const scale = $derived(isTouch.current ? 1.5 : 1.1);
  const leastHeight = $derived(isTouch.current ? 44 : 27);

  const items = $derived(
    [
      ...blocks.map((block) => ({ ...block, block })),
      ...events.map((event) => ({ ...event, id: `google-${event.id}` })),
    ].sort((a, b) => a.startMinute - b.startMinute)
  );
  const places = $derived(placeInLanes(items, Math.ceil((leastHeight + 3) / scale)));
  const range = $derived(gridHourRange(items));
  const hours = $derived(
    Array.from({ length: range.endHour - range.startHour + 1 }, (_, i) => range.startHour + i)
  );
  const top = (minute) => (minute - range.startHour * 60) * scale;

  let drag = $state.raw(null);
  let wasDragged = false;

  const timesOf = (item) =>
    drag?.id === item.id ? moveWithinDay(item, drag.minutes) : item;

  function grab(event, item) {
    wasDragged = false;
    if (event.pointerType === 'touch' || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = { id: item.id, from: event.clientY, minutes: 0 };
  }

  function pull(event) {
    if (!drag) return;
    const minutes = dragMinutes(event.clientY - drag.from, scale);
    if (minutes !== 0) wasDragged = true;
    if (minutes !== drag.minutes) drag = { ...drag, minutes };
  }

  function drop(item) {
    if (!drag) return;
    const times = timesOf(item);
    drag = null;
    if (times.startMinute !== item.startMinute) onmove(item.block, times);
  }

  function nudge(event, item) {
    const step = { ArrowUp: -SNAP_MINUTES, ArrowDown: SNAP_MINUTES }[event.key];
    if (!step) return;
    event.preventDefault();
    const times = moveWithinDay(item, step);
    if (times.startMinute !== item.startMinute) onmove(item.block, times);
  }

  const spoken = (item) => {
    const { startMinute, endMinute } = timesOf(item);
    return [
      item.title,
      `${formatMinuteOfDay(startMinute)} to ${formatMinuteOfDay(endMinute)}`,
      isTopPriority({ priority: item.priority }) && PRIORITY_META[item.priority].shortLabel,
      !item.block && 'from Google Calendar',
      item.isCompleted && 'done',
    ]
      .filter(Boolean)
      .join(', ');
  };
</script>

{#snippet face(item, times, isShort)}
  <span
    class={['at-block', !item.block && 'grid-block__google']}
    style:--tape={item.block ? activityColor(item.category, item.title) : 'var(--c-muted)'}
  ></span>
  <span class={['grid-block__title', item.isCompleted && 'is-done']}>
    {#if !isShort}<ClayIcon name={activityIcon(item)} size={18} />{/if}
    <span>{item.title}</span>
    {#if isTopPriority({ priority: item.priority })}
      <span class="priority" data-priority={item.priority}>
        {PRIORITY_META[item.priority].shortLabel}
      </span>
    {/if}
  </span>
  {#if !isShort}
    <span class="grid-block__time tabular">
      {formatMinuteOfDay(times.startMinute)} to {formatMinuteOfDay(times.endMinute)}
    </span>
  {/if}
{/snippet}

<div class="time-grid" style:block-size="{(range.endHour - range.startHour) * 60 * scale}px">
  {#each hours as hour (hour)}
    <div class="time-grid__hour" style:inset-block-start="{top(hour * 60)}px" aria-hidden="true">
      <span class="tabular">{formatMinuteOfDay((hour % 24) * 60).replace(':00', '')}</span>
    </div>
  {/each}
  <ol class="time-grid__blocks" aria-label="Time plan">
    {#each items as item (item.id)}
      {@render placed(item, timesOf(item), places.get(item.id))}
    {/each}
  </ol>
  {#if now !== null && now >= range.startHour * 60 && now <= range.endHour * 60}
    <div class="time-grid__now" style:inset-block-start="{top(now)}px" aria-hidden="true"></div>
  {/if}
</div>

{#snippet placed(item, times, { lane, lanes })}
  <li
    class="grid-block"
    data-dragged={drag?.id === item.id}
    style:inset-block-start="{top(times.startMinute) + 1.5}px"
    style:block-size="{Math.max(leastHeight, (item.endMinute - item.startMinute) * scale - 3)}px"
    style:inset-inline-start="{(lane / lanes) * 100}%"
    style:inline-size="calc({100 / lanes}% - {lanes > 1 ? 3 : 0}px)"
  >
    {#if item.block}
      <button
        type="button"
        class="grid-block__body"
        aria-keyshortcuts="ArrowUp ArrowDown"
        title="Drag, or press the up and down arrows, to move it by 15 minutes"
        onclick={() => !wasDragged && onedit(item.block)}
        onpointerdown={(event) => grab(event, item)}
        onpointermove={pull}
        onpointerup={() => drop(item)}
        onpointercancel={() => (drag = null)}
        onkeydown={(event) => nudge(event, item)}
      >
        <span class="sr-only">Edit {spoken(item)}</span>
        <span class="grid-block__face" aria-hidden="true">
          {@render face(item, times, (item.endMinute - item.startMinute) * scale < 46)}
        </span>
      </button>
    {:else}
      <div class="grid-block__body">
        <span class="sr-only">{spoken(item)}</span>
        <span class="grid-block__face" aria-hidden="true">
          {@render face(item, times, (item.endMinute - item.startMinute) * scale < 46)}
        </span>
      </div>
    {/if}
  </li>
{/snippet}
