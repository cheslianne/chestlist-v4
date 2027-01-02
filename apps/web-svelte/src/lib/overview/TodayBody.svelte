<script>
  import { ENERGY_PRESETS, formatSleepDuration } from '@chestlist/domain/energy';
  import { DEFAULT_DAILY_STEP_GOAL } from '@chestlist/domain/fitness';
  import { follow } from '../state/router.svelte.js';
  import Battery from '../ui/Battery.svelte';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import Meter from '../ui/Meter.svelte';
  import WaterGlass from '../ui/WaterGlass.svelte';

  /** Water, steps, sleep and energy. `energy` is the Energy page's day, or null when it is missing. */
  let { water, energy, onwater } = $props();

  const log = $derived(energy?.dailyLog);
  const stepGoal = $derived(energy?.fitness?.settings?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL);
  const level = $derived(ENERGY_PRESETS.find((p) => p.level === log?.energyLevel));
</script>

<section class="sk-card at-card sect" aria-labelledby="body-title">
  <h2 id="body-title" class="font-display sect__title">Water and rest</h2>
  <WaterGlass cups={water.cups} target={water.target} onchange={onwater} />

  <a class="body-row" href="/energy-cycle/dashboard" onclick={follow()}>
    <ClayIcon name="shoe" size={30} />
    <span class="body-row__main">
      <span class="split">
        <span>Steps</span>
        <strong class="tabular">
          {log?.steps == null ? 'Not synced yet' : log.steps.toLocaleString('en-PH')}
        </strong>
      </span>
      {#if log?.steps != null}
        <Meter
          percent={(log.steps / stepGoal) * 100}
          label="Steps, goal {stepGoal.toLocaleString('en-PH')}"
          enamel="var(--c-positive)"
        />
      {/if}
    </span>
  </a>
  <a class="body-row" href="/energy-cycle/dashboard" onclick={follow()}>
    <ClayIcon name="moon" size={30} />
    <span class="body-row__main">
      <span class="split">
        <span>Sleep</span>
        <strong class="tabular">{formatSleepDuration(log?.sleepMinutes)}</strong>
      </span>
    </span>
  </a>
  <a class="body-row" href="/energy-cycle/dashboard" onclick={follow()}>
    <ClayIcon name="bolt" size={30} />
    <span class="body-row__main">
      <span class="split">
        <span>Energy</span>
        <span class="body-row__energy">
          {#if level}<Battery level={level.level} />{/if}
          <strong>{level?.shortLabel ?? 'Not set'}</strong>
        </span>
      </span>
    </span>
  </a>
</section>
