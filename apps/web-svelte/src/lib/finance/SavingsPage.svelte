<script>
  import { sumCentavos } from '@chestlist/domain/money';
  import Plus from '@lucide/svelte/icons/plus';
  import { peso } from '../state/peso.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import CountUp from '../ui/CountUp.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import AddSavings from './AddSavings.svelte';
  import AlkansyaJar from './AlkansyaJar.svelte';
  import GoalCard from './GoalCard.svelte';
  import GoalDetail from './GoalDetail.svelte';
  import GoalSheet from './GoalSheet.svelte';
  import SavingsLine from './SavingsLine.svelte';
  import { savedInLastWeek } from './ledger.js';

  let openId = $state(null);
  const opened = $derived(money.goals.find((g) => g.id === openId));
  let depositing = $state(null);
  let isCreating = $state(false);

  const target = $derived(sumCentavos(money.goals.map((g) => g.targetCentavos)));
  const percent = $derived(target > 0 ? (money.totalSavedCentavos / target) * 100 : 0);
  const lastWeek = $derived(savedInLastWeek(money.goals, clock.today));
</script>

{#if opened}
  <GoalDetail goal={opened} onback={() => (openId = null)} />
{:else}
  {#if money.goals.length > 0}
    <section class="sk-card at-card savings-hero" aria-label="All savings">
      <div class="sect">
        <div class="hero-text">
          <p class="quiet">Saved in all goals</p>
          <strong class="figure figure--hero tabular">
            <CountUp centavos={money.totalSavedCentavos} />
          </strong>
          <p>
            of {peso(target)}.
            {#if lastWeek !== 0}
              <span class="at-note tabular" data-tone={lastWeek < 0 ? 'alert' : undefined}>
                {peso(Math.abs(lastWeek))} {lastWeek > 0 ? 'put in' : 'taken out'} in the last 7 days
              </span>
            {/if}
          </p>
        </div>
        <Meter {percent} label="All goals saved" enamel="var(--c-positive)" />
      </div>
      <SavingsLine />
    </section>
  {/if}

  <section class="sect" aria-labelledby="goals-title">
    <div class="sect__head">
      <h2 id="goals-title" class="font-display sect__title">Goals</h2>
      <KeycapButton
        variant={money.goals.length ? 'porcelain' : 'primary'}
        onclick={() => (isCreating = true)}
      >
        <Plus size={17} strokeWidth={2} aria-hidden="true" /> New goal
      </KeycapButton>
    </div>
    {#if money.goals.length === 0}
      <div class="sk-card at-card empty-jar">
        <AlkansyaJar skin="glass jar" percent={0} size={110} />
        <p>Start with one goal and a date. The jar fills with coins as you save.</p>
      </div>
    {:else}
      <ul class="goal-cards">
        {#each money.goals as goal (goal.id)}
          <GoalCard
            {goal}
            onopen={() => (openId = goal.id)}
            ondeposit={() => (depositing = goal)}
          />
        {/each}
      </ul>
    {/if}
  </section>
{/if}

{#if depositing}<AddSavings goal={depositing} onclose={() => (depositing = null)} />{/if}
{#if isCreating}<GoalSheet onclose={() => (isCreating = false)} />{/if}
