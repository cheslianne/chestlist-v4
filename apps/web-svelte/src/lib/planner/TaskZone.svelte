<script>
  import { planTaskArrange } from '@chestlist/domain/taskList';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { arrangeTasks } from '../stores/planner.svelte.js';
  import { ms } from '../ui/motion.js';
  import TaskRow from './TaskRow.svelte';

  /** Tasks that can be put in order together (ADR-083): dragged by the grip, or moved by buttons. */
  let { tasks, label, isArranging, onmoved, projectOf, onedit } = $props();

  let list = $state();
  /** While a task is dragged: its id, the middle of every place in the list, and the order so far. */
  let drag = $state.raw(null);
  const rows = $derived(drag?.order ?? tasks);

  function save(order, id) {
    const moves = planTaskArrange(order, id);
    if (moves.length === 0) return;
    const at = order.findIndex((task) => task.id === id);
    onmoved(`${order[at].title}, ${at + 1} of ${order.length}`);
    void arrangeTasks(moves);
  }

  const moved = (order, id, to) => {
    const next = order.filter((task) => task.id !== id);
    next.splice(to, 0, order.find((task) => task.id === id));
    return next;
  };

  function grab(event, task) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const places = [...list.children].map((row) => {
      const box = row.getBoundingClientRect();
      return box.top + box.height / 2 + window.scrollY;
    });
    drag = { id: task.id, places, order: tasks };
  }

  function pull(event) {
    if (!drag) return;
    const gaps = drag.places.map((place) => Math.abs(place - event.pageY));
    const to = gaps.indexOf(Math.min(...gaps));
    if (drag.order[to].id !== drag.id) drag = { ...drag, order: moved(drag.order, drag.id, to) };
  }

  function drop() {
    if (!drag) return;
    const { id, order } = drag;
    drag = null;
    if (order !== tasks) save(order, id);
  }

  async function step(event, task, to) {
    const button = event.currentTarget;
    if (to < 0 || to >= tasks.length) return;
    save(moved(tasks, task.id, to), task.id);
    await tick();
    button.focus();
  }
</script>

<ul class="rows" aria-label={label} bind:this={list}>
  {#each rows as task, at (task.id)}
    <li class="row task" data-dragged={drag?.id === task.id} animate:flip={{ duration: ms(160) }}>
      {#if isArranging}
        <span
          class="task__grip"
          aria-hidden="true"
          onpointerdown={(event) => grab(event, task)}
          onpointermove={pull}
          onpointerup={drop}
          onpointercancel={() => (drag = null)}
        >
          <GripVertical size={18} strokeWidth={1.75} />
        </span>
      {/if}
      <TaskRow {task} project={projectOf(task)} {onedit} tools={isArranging ? arrows : undefined} />
      {#snippet arrows()}
        <span class="row__end">
          <button
            type="button"
            class="ui-icon-button"
            aria-disabled={at === 0}
            aria-label="Move up: {task.title}"
            onclick={(event) => step(event, task, at - 1)}
          >
            <ChevronUp size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="ui-icon-button"
            aria-disabled={at === rows.length - 1}
            aria-label="Move down: {task.title}"
            onclick={(event) => step(event, task, at + 1)}
          >
            <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      {/snippet}
    </li>
  {/each}
</ul>
