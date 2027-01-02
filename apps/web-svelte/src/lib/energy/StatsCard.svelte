<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import Segmented from '../ui/Segmented.svelte';
  import { METRICS, readStats } from './stats.js';

  let { data, date } = $props();

  const KINDS = Object.entries(METRICS).map(([value, kind]) => ({ value, label: kind.label }));
  const SPANS = [
    { value: 7, label: 'Week' },
    { value: 30, label: 'Month' },
  ];
  let metric = $state('sleep');
  let length = $state(7);
  let picked = $state(null);

  const stepGoal = $derived(data.fitness.settings.dailyStepGoal);
  const kind = $derived(METRICS[metric]);
  const stats = $derived(
    readStats({ logs: data.recentLogs, endDate: date, length, metric, stepGoal })
  );
  const shown = $derived(stats.days.find((day) => day.date === picked) ?? stats.days.at(-1));
  const valueText = (value) => (value === null ? 'No entry' : kind.format(value));
</script>

<section class="sk-card at-card sect" aria-labelledby="stats-title">
  <header class="sect__head">
    <h2 id="stats-title" class="font-display sect__title">Your stats</h2>
    <Segmented label="Period" items={SPANS} value={length} onchange={(next) => (length = next)} />
  </header>
  <Segmented label="Show" block items={KINDS} value={metric} onchange={(next) => (metric = next)} />
  <p class="split" aria-live="polite">
    <span>{friendlyDate(shown.date, 'short')}</span>
    <strong class="tabular">{valueText(shown.value)}</strong>
  </p>
  <div class="bars" data-length={length} style:--bar={kind.color}>
    {#if stats.target}
      <div
        class="bars__target"
        style:inset-block-end="{stats.target[0]}%"
        style:block-size="{stats.target[1] - stats.target[0]}%"
        aria-hidden="true"
      ></div>
    {/if}
    {#each stats.days as day (day.date)}
      <button
        type="button"
        class="bars__day"
        aria-pressed={day.date === shown.date}
        aria-label="{friendlyDate(day.date, 'short')}: {valueText(day.value)}"
        onclick={() => (picked = day.date)}
      >
        <span class="bars__bar" data-good={day.isGood} style:block-size="{day.share}%"></span>
      </button>
    {/each}
  </div>
  <div class="split quiet" aria-hidden="true">
    <span>{friendlyDate(stats.days[0].date, 'short')}</span>
    <span>{friendlyDate(date, 'short')}</span>
  </div>
  <dl class="fact-grid fact-grid--three">
    <div>
      <dt>Average</dt>
      <dd class="tabular">{stats.average === null ? 'None yet' : kind.format(stats.average)}</dd>
    </div>
    <div>
      <dt>Best</dt>
      <dd class="tabular">{stats.best === null ? 'None yet' : kind.format(stats.best)}</dd>
    </div>
    <div>
      <dt>Days on target</dt>
      <dd class="tabular">{stats.onTarget} of {length}</dd>
    </div>
  </dl>
  <p class="quiet">Target: {kind.goal(stepGoal)}</p>
</section>
