<script>
  import { energyLog } from '../api/energy.js';
  import { plainText } from '../plain-text.js';
  import { act } from '../stores/act.js';
  import { energy } from '../stores/year.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SleepLine from './SleepLine.svelte';

  let { data, date } = $props();

  const SPANS = [14, 30, 60].map((value) => ({ value, label: `${value} days` }));
  let span = $state(30);
  let isBusy = $state(false);
  const report = $derived(data.latestPatternReport);

  async function analyze() {
    isBusy = true;
    await act(async () => {
      const answer = await energyLog.findPatterns(span);
      energy.patch((now) => ({ ...now, latestPatternReport: answer.report }));
    });
    isBusy = false;
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="patterns-title">
  <header class="sect__head">
    <h2 id="patterns-title" class="font-display sect__title">Your patterns</h2>
    <Medallion icon="chart" />
  </header>
  <p class="quiet">How your sleep, moods and energy line up. Not medical advice.</p>
  <SleepLine logs={data.recentLogs} {date} />
  {#if report}
    <p>{plainText(report.summary)}</p>
    {#if report.observations?.length}
      <h3 class="ui-label">What stood out</h3>
      <ul class="notes">
        {#each report.observations as text (text)}<li>{plainText(text)}</li>{/each}
      </ul>
    {/if}
    {#if report.gentleSuggestions?.length}
      <h3 class="ui-label">Worth trying</h3>
      <ul class="notes">
        {#each report.gentleSuggestions as text (text)}<li>{plainText(text)}</li>{/each}
      </ul>
    {/if}
  {:else}
    <p class="empty">Log a few days of sleep, mood and energy, then look for patterns.</p>
  {/if}
  <div class="sect__tools">
    <Segmented label="Days to look at" items={SPANS} value={span} onchange={(next) => (span = next)} />
    <KeycapButton variant="porcelain" disabled={isBusy} onclick={analyze}>
      {isBusy ? 'Looking…' : report ? 'Look again' : 'Find patterns'}
    </KeycapButton>
  </div>
</section>
