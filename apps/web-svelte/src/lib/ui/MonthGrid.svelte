<script>
  import { monthName, shiftMonth } from '../planner/choices.js';
  import { WEEKDAYS, monthCells } from './month-cells.js';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  /** A month with arrows. `cell(date)` draws one day. */
  let { month = $bindable(), cell, label } = $props();

  const grid = $derived(monthCells(month));
</script>

<div class="month-grid">
  <div class="month-pick">
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Previous month"
      onclick={() => (month = shiftMonth(month, -1))}
    >
      <ChevronLeft size={19} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <h3 class="font-display" aria-live="polite">{monthName(month)}</h3>
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Next month"
      onclick={() => (month = shiftMonth(month, 1))}
    >
      <ChevronRight size={19} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </div>
  <div class="month-grid__days" role="group" aria-label={label}>
    {#each WEEKDAYS as name (name)}
      <span class="month-grid__name" aria-hidden="true">{name}</span>
    {/each}
    {#each grid.dates as date, at (date)}
      <div style:grid-column-start={at === 0 ? grid.before + 1 : undefined}>
        {@render cell(date)}
      </div>
    {/each}
  </div>
</div>
