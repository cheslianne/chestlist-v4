<script>
  import { ENERGY_PRESETS, formatSleepDuration } from '@chestlist/domain/energy';
  import { plainText } from '../plain-text.js';
  import { act } from '../stores/act.js';
  import { saveEnergyDay } from '../stores/energy.svelte.js';
  import { energy } from '../stores/year.svelte.js';
  import Battery from '../ui/Battery.svelte';
  import Medallion from '../ui/Medallion.svelte';

  /** How charged the day feels. 50% fills half the battery, rest keeps a sliver (ADR-085). */
  let { data, date } = $props();

  let isBusy = $state(false);
  const level = $derived(data.dailyLog?.energyLevel ?? null);
  const preset = $derived(ENERGY_PRESETS.find((p) => p.level === level));

  async function pick(energyLevel) {
    if (isBusy || energyLevel === level) return;
    isBusy = true;
    energy.patch((now) => ({ ...now, dailyLog: { ...now.dailyLog, energyLevel } }));
    await act(() => saveEnergyDay(date, { energyLevel }));
    isBusy = false;
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="energy-title">
  <header class="sect__head">
    <h2 id="energy-title" class="font-display sect__title">Energy</h2>
    <Medallion icon="bolt" />
  </header>
  <div class="charge">
    <div class="charge__battery" data-level={level ?? 'none'}><Battery {level} /></div>
    <div class="hero-text">
      <p class="figure">{preset ? preset.shortLabel : 'Not set'}</p>
      <p class="quiet">
        {preset
          ? plainText(preset.description)
          : 'How charged do you feel? Pick a level.'}
      </p>
    </div>
  </div>
  <div class="charge__levels" role="group" aria-label="Energy level">
    {#each ENERGY_PRESETS as option (option.level)}
      <button
        type="button"
        class="sk-key sk-btn-porcelain charge__level"
        aria-pressed={option.level === level}
        aria-label={option.label}
        onclick={() => pick(option.level)}
      >
        <Battery level={option.level} />
        {option.shortLabel}
      </button>
    {/each}
  </div>
  <p class="split">
    <span>Focus budget for this day</span>
    <strong class="tabular">{formatSleepDuration(data.recommendedCapacityMinutes)}</strong>
  </p>
</section>
