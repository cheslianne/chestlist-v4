<script>
  import { EMOTIONS } from '@chestlist/domain/checkins';
  import { friendlyDate } from '@chestlist/domain/dates';
  import { untrack } from 'svelte';
  import { clock } from '../stores/clock.svelte.js';
  import { day } from '../stores/planner.svelte.js';
  import MonthGrid from '../ui/MonthGrid.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import { countMoods } from './moods.js';

  /** `children` goes under the counts, such as the notes saved with the moods. */
  let { moodsByDate, children } = $props();

  let month = $state(untrack(() => day.date));
  const moodFor = (label) => EMOTIONS.find((mood) => mood.label === label);
  const counts = $derived(countMoods(moodsByDate, month.slice(0, 7)));
</script>

<section class="sk-card at-card sect" aria-labelledby="mood-month-title">
  <header class="sect__head">
    <h2 id="mood-month-title" class="font-display sect__title">Moods this month</h2>
  </header>
  <MonthGrid bind:month label="Moods by day" {cell} />
  {#if counts.length > 0}
    <ul class="mood-counts">
      {#each counts as { label, count } (label)}
        <li>
          {#if moodFor(label)}<MoodSticker mood={moodFor(label).key} size={24} />{/if}
          {label} <strong class="tabular">{count}</strong>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">No moods logged this month yet.</p>
  {/if}
  {@render children?.()}
</section>

{#snippet cell(date)}
  {const moods = $derived(moodsByDate[date] ?? [])}
  <button
    type="button"
    class="month-day month-day--mood"
    aria-pressed={date === day.date}
    aria-current={date === clock.today ? 'date' : undefined}
    aria-label="{friendlyDate(date, 'short')}: {moods.join(', ') || 'no mood'}"
    onclick={() => day.pick(date)}
  >
    <span class="tabular">{Number(date.slice(8))}</span>
    {#if moodFor(moods[0])}<MoodSticker mood={moodFor(moods[0]).key} size={24} />{/if}
    {#if moods.length > 1}<span class="month-day__more">+{moods.length - 1}</span>{/if}
  </button>
{/snippet}
