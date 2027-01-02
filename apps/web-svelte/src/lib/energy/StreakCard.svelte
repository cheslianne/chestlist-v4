<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { MAX_DAILY_STEP_GOAL, MIN_DAILY_STEP_GOAL } from '@chestlist/domain/fitness';
  import Check from '@lucide/svelte/icons/check';
  import { energyLog } from '../api/energy.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { refreshEnergy } from '../stores/energy.svelte.js';
  import Field from '../ui/Field.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Days in a row that reached the person's own step goal (ADR-085). */
  let { fitness } = $props();

  const KIND = { walk: 'Walk', run: 'Run', hike: 'Hike', cycle: 'Ride', other: 'Workout' };
  const WORKOUTS = 4;
  const ARC = Math.PI * 80;

  let isEditing = $state(false);
  let typedGoal = $state('');

  const goal = $derived(fitness.settings.dailyStepGoal);
  const streak = $derived(fitness.streak);
  const steps = $derived(streak.todaySteps ?? 0);
  const filled = $derived(Math.min(1, steps / goal));
  const weekday = (date) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' });
  const days = (count) => `${count} ${count === 1 ? 'day' : 'days'}`;
  const message = $derived.by(() => {
    if (streak.todayDone) return 'Goal reached today.';
    const left = (goal - steps).toLocaleString('en-US');
    if (streak.streakAtRisk) return `${left} more steps keep your streak going.`;
    return steps > 0 ? `${left} steps to today's goal.` : 'A short walk starts a new streak.';
  });

  function edit() {
    typedGoal = String(goal);
    isEditing = true;
  }

  async function saveGoal() {
    const next = Math.round(Number(typedGoal));
    if (!(next >= MIN_DAILY_STEP_GOAL && next <= MAX_DAILY_STEP_GOAL)) {
      throw new UserSafeError('Choose a goal from 1,000 to 50,000 steps.');
    }
    await energyLog.saveStepGoal(next);
    await refreshEnergy();
    showToast('Step goal saved.');
  }

  const workoutText = (item) =>
    [
      item.distanceMeters ? `${(item.distanceMeters / 1000).toFixed(1)} km` : null,
      item.durationMinutes ? `${Math.round(item.durationMinutes)} min` : null,
    ]
      .filter(Boolean)
      .join(', ');
</script>

<section class="sk-card at-card sect" aria-labelledby="streak-title">
  <header class="sect__head">
    <h2 id="streak-title" class="font-display sect__title">Walking streak</h2>
    <Medallion icon="flame" />
  </header>
  <div class="walk">
    <svg
      class="walk__gauge"
      viewBox="0 0 200 116"
      role="img"
      aria-label="{steps.toLocaleString('en-US')} of {goal.toLocaleString('en-US')} steps today"
    >
      <path class="walk__track" d="M 20 104 A 80 80 0 0 1 180 104" />
      {#if filled > 0}
        <path
          class="walk__fill"
          d="M 20 104 A 80 80 0 0 1 180 104"
          stroke-dasharray="{ARC * filled} {ARC}"
        />
      {/if}
      <text class="walk__steps" x="100" y="86">{steps.toLocaleString('en-US')}</text>
      <text class="walk__goal" x="100" y="106">of {goal.toLocaleString('en-US')} steps</text>
    </svg>
    <div class="hero-text">
      <p class="figure tabular">{days(streak.currentStreak)}</p>
      <p>{message}</p>
      <p class="quiet">Longest: {days(streak.bestStreak)}</p>
      <button type="button" class="ui-link" onclick={edit}>Change step goal</button>
    </div>
  </div>
  <ol class="walk__week">
    {#each streak.last7Days as day (day.date)}
      <li data-done={day.done}>
        <span class="walk__stamp">
          {#if day.done}<Check size={16} strokeWidth={2.25} aria-hidden="true" />{/if}
        </span>
        <span class="walk__day">{weekday(day.date)}</span>
        <span class="sr-only">
          {friendlyDate(day.date, 'short')}: {day.done ? 'goal reached' : 'goal not reached'}
        </span>
      </li>
    {/each}
  </ol>
  {#if fitness.nextMilestone}
    <p class="quiet">
      Chesty earns {fitness.nextMilestone.stars} stars at {days(fitness.nextMilestone.days)} in a row.
    </p>
  {/if}
  {#if fitness.recentActivities.length > 0}
    <details class="fold">
      <summary>Recent workouts</summary>
      <ul class="rows">
        {#each fitness.recentActivities.slice(0, WORKOUTS) as item (item.id)}
          <li class="row">
            <span class="row__main">
              <strong>{KIND[item.kind] ?? KIND.other}</strong>
              <span class="row__sub">{friendlyDate(item.activityDate, 'short')}</span>
            </span>
            <span class="row__amount tabular">{workoutText(item)}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</section>

{#if isEditing}
  <Sheet title="Daily step goal" onsubmit={saveGoal} onclose={() => (isEditing = false)}>
    <Field
      label="Steps a day"
      type="number"
      inputmode="numeric"
      min={MIN_DAILY_STEP_GOAL}
      max={MAX_DAILY_STEP_GOAL}
      step="500"
      bind:value={typedGoal}
      hint="This goal is used for the steps ring, your streak and your goal days."
    />
  </Sheet>
{/if}
