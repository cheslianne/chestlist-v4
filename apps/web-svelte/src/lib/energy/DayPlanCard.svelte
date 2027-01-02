<script>
  import { formatSleepDuration } from '@chestlist/domain/energy';
  import { formatMinuteOfDay } from '@chestlist/domain/planner';
  import { energyLog } from '../api/energy.js';
  import { plainText } from '../plain-text.js';
  import { look } from '../state/look.svelte.js';
  import { goTo } from '../state/router.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { applyDayPlan } from '../stores/energy.svelte.js';
  import { day } from '../stores/planner.svelte.js';
  import { energy } from '../stores/year.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';

  let { data, date } = $props();

  let busy = $state(null);
  const plan = $derived(data.latestDayPlan?.date === date ? data.latestDayPlan : null);

  async function makePlan() {
    busy = 'plan';
    await act(async () => {
      const answer = await energyLog.planDay(date, look.discrete);
      energy.patch((now) => ({ ...now, latestDayPlan: answer.plan }));
    });
    busy = null;
  }

  async function apply() {
    busy = 'apply';
    if (await act(() => applyDayPlan(plan))) {
      showToast('Added to your Planner.', {
        actions: [
          {
            label: 'Open Today',
            onclick: () => {
              day.pick(plan.date);
              void goTo('/planner/today');
            },
          },
        ],
      });
    }
    busy = null;
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="plan-title">
  <header class="sect__head">
    <h2 id="plan-title" class="font-display sect__title">Plan my day</h2>
    <Medallion icon="clock" />
  </header>
  {#if plan}
    <p>{plainText(plan.summary)}</p>
    <p class="split">
      <span>Focus budget</span>
      <strong class="tabular">{formatSleepDuration(plan.recommendedCapacityMinutes)}</strong>
    </p>
    {#if plan.suggestedBlocks.length > 0}
      <ul class="rows">
        {#each plan.suggestedBlocks as block, at (at)}
          <li class="row">
            <span class="row__main"><strong>{block.title}</strong></span>
            <span class="row__sub tabular">
              {formatMinuteOfDay(block.startMinute)} to {formatMinuteOfDay(block.endMinute)}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if plan.suggestedDeferrals?.length > 0}
      <div class="hero-text">
        <h3 class="quiet">Can wait for another day</h3>
        {#each plan.suggestedDeferrals as later (later.taskId)}
          <p><strong>{later.title}</strong> <span class="quiet">{later.reason}</span></p>
        {/each}
      </div>
    {/if}
    {#if plan.gentleHabitFocus}<p class="quiet">Habit for today: {plan.gentleHabitFocus}</p>{/if}
  {:else}
    <p class="quiet">
      Get a focus budget and a few time blocks based on your sleep and energy. Nothing changes in
      your Planner until you apply it.
    </p>
  {/if}
  <div class="sect__tools">
    {#if plan}
      <KeycapButton disabled={busy !== null} onclick={apply}>
        {busy === 'apply' ? 'Adding…' : 'Add to Planner'}
      </KeycapButton>
    {/if}
    <KeycapButton variant={plan ? 'porcelain' : 'primary'} disabled={busy !== null} onclick={makePlan}>
      {busy === 'plan' ? 'Planning…' : plan ? 'Plan again' : 'Plan my day'}
    </KeycapButton>
  </div>
</section>
