<script>
  import { buildCycleCalendarMap } from '@chestlist/domain/cycle';
  import { friendlyDate } from '@chestlist/domain/dates';
  import Droplet from '@lucide/svelte/icons/droplet';
  import { untrack } from 'svelte';
  import { look } from '../state/look.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import MonthGrid from '../ui/MonthGrid.svelte';

  /** A calm month of estimated phases. Discrete Mode hides the phases and their colors. */
  let { settings, logs, date } = $props();

  const PHASES = ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'];
  const DISCRETE = 'Wellness day, gentle pace';

  let month = $state(untrack(() => date));
  let picked = $state(untrack(() => date));

  const days = $derived.by(() => {
    const [year, number] = month.split('-').map(Number);
    return new Map(buildCycleCalendarMap(year, number, settings, logs).map((d) => [d.date, d]));
  });
  const shown = $derived(days.get(picked));

  function describe(info) {
    if (look.discrete) return DISCRETE;
    if (!info?.phase) return 'No estimate';
    const start = logs.some((log) => log.periodStartDate === info.date);
    const kind = info.isPredictedPeriod ? ', period expected' : '';
    return `${info.phase}, day ${info.cycleDay}${start ? ', period started this day' : kind}`;
  }
</script>

<MonthGrid bind:month label="Cycle calendar" {cell} />
{#if shown}
  <p class="cycle-picked" aria-live="polite">
    <strong>{friendlyDate(picked, 'short')}</strong>
    {describe(shown)}
  </p>
{/if}
{#if !look.discrete}
  <ul class="legend">
    {#each PHASES as phase (phase)}
      <li><span class="legend__dot" data-phase={phase}></span>{phase}</li>
    {/each}
    <li><Droplet size={14} strokeWidth={2} aria-hidden="true" />Logged</li>
    <li><span class="legend__dot legend__dot--expected"></span>Expected</li>
  </ul>
{/if}

{#snippet cell(day)}
  {const info = $derived(days.get(day))}
  <button
    type="button"
    class="month-day"
    data-phase={look.discrete ? undefined : info?.phase}
    data-expected={!look.discrete && info?.isPredictedPeriod}
    aria-pressed={day === picked}
    aria-current={day === clock.today ? 'date' : undefined}
    aria-label="{friendlyDate(day, 'short')}: {describe(info)}"
    onclick={() => (picked = day)}
  >
    <span class="tabular">{Number(day.slice(8))}</span>
    {#if info?.isLoggedPeriod && !look.discrete}
      <Droplet size={11} strokeWidth={2.25} aria-hidden="true" />
    {/if}
  </button>
{/snippet}
