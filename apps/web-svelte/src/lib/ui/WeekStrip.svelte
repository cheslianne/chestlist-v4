<script>
  import { addCalendarDays, getManilaWeekBounds } from '@chestlist/domain/dates';
  import { MONTH_LABELS_SHORT } from '@chestlist/domain/habits';

  /** Monday to Sunday of one week. `count(date)` marks days that have something planned. */
  let { date, today, onpick, count = () => 0 } = $props();

  const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const start = $derived(getManilaWeekBounds(date).weekStart);
  const days = $derived(
    NAMES.map((name, at) => {
      const day = addCalendarDays(start, at);
      return { name, date: day, open: count(day) };
    })
  );
</script>

<div class="week-strip" role="group" aria-label="Pick a day">
  {#each days as day (day.date)}
    <button
      type="button"
      class={['week-strip__day', day.date === date && 'at-picked']}
      aria-pressed={day.date === date}
      aria-current={day.date === today ? 'date' : undefined}
      onclick={() => onpick(day.date)}
    >
      <span class="week-strip__name">{day.name}</span>
      <span class="week-strip__number tabular">{Number(day.date.slice(8))}</span>
      <span class="week-strip__dot" data-on={day.open > 0}></span>
      <span class="sr-only">
        {MONTH_LABELS_SHORT[Number(day.date.slice(5, 7)) - 1]}{day.open ? `, ${day.open} open` : ''}
      </span>
    </button>
  {/each}
</div>
