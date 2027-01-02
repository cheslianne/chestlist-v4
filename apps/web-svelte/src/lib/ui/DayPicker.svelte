<script>
  import { addCalendarDays, friendlyDate } from '@chestlist/domain/dates';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import DateBlock from './DateBlock.svelte';
  import KeycapButton from './KeycapButton.svelte';
  import WeekStrip from './WeekStrip.svelte';

  /** Which day the page is about. `count(date)` marks days that have something on them. */
  let { date, today, onpick, count } = $props();
</script>

<section class="sk-card at-card day-picker" aria-label="Day">
  <DateBlock {date} />
  <div class="day-picker__name">
    <h2 class="font-display sect__title" aria-live="polite">{friendlyDate(date)}</h2>
    <div class="sect__tools">
      <input
        type="date"
        class="chest-input"
        aria-label="Go to a date"
        value={date}
        onchange={(event) => event.currentTarget.value && onpick(event.currentTarget.value)}
      />
      {#if date !== today}
        <KeycapButton variant="porcelain" onclick={() => onpick(today)}>Today</KeycapButton>
      {/if}
    </div>
  </div>
  <div class="day-picker__week">
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Previous week"
      onclick={() => onpick(addCalendarDays(date, -7))}
    >
      <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <WeekStrip {date} {today} {onpick} {count} />
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Next week"
      onclick={() => onpick(addCalendarDays(date, 7))}
    >
      <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </div>
</section>
