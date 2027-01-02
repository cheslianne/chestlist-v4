<script>
  import { BUDGET_PACE_LABEL } from '@chestlist/domain/budget';
  import Bell from '@lucide/svelte/icons/bell';
  import { follow } from '../state/router.svelte.js';
  import { hush, peso } from '../state/peso.js';
  import { money } from '../stores/money.svelte.js';
  import AddSavings from '../finance/AddSavings.svelte';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import CountUp from '../ui/CountUp.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';

  const week = $derived(money.week);
  const isTight = $derived(week.pace === 'tight' || week.pace === 'fast');
  let isSaving = $state(false);

  /** Only debts that asked for a reminder, up to three days ahead. */
  const reminder = $derived.by(() => {
    const debt = money.activeDebts.find(
      (d) => d.remindersEnabled && d.status !== 'paid' && d.daysLeft >= 0 && d.daysLeft <= 3
    );
    if (!debt) return null;
    const left = peso(debt.remainingCentavos);
    if (debt.daysLeft === 0) return `${debt.title} is due today (${left}).`;
    return `${debt.title} (${left}) is due in ${debt.daysLeft} ${debt.daysLeft === 1 ? 'day' : 'days'}.`;
  });
</script>

<section class="sk-card at-card sect" aria-labelledby="week-money-title">
  <a class="week-money" href="/finances/budget" onclick={follow()}>
    <span class="hero-text">
      <span id="week-money-title" class="quiet">
        {week.weeklyBudgetCentavos > 0 ? 'Left this week' : 'Spent this week'}
      </span>
      <strong class={['figure tabular', week.isOverBudget && week.weeklyBudgetCentavos > 0 && 'is-alert']}>
        <CountUp
          centavos={week.weeklyBudgetCentavos > 0 ? week.leftCentavos : week.spentCentavos}
        />
      </strong>
    </span>
    <ClayIcon name="wallet" size={46} />
  </a>
  {#if week.weeklyBudgetCentavos > 0}
    <Meter
      percent={week.percentUsed}
      label="Weekly allowance used"
      enamel={week.isOverBudget ? 'var(--c-alert)' : 'var(--c-primary)'}
    />
    <div class="split">
      <span class="quiet">
        Spent {peso(week.spentCentavos)} of {peso(week.weeklyBudgetCentavos)}
      </span>
      <span class="at-badge" data-tone={week.pace === 'over' ? 'alert' : isTight ? undefined : 'good'}>
        {BUDGET_PACE_LABEL[week.pace]}
      </span>
    </div>
  {:else}
    <p class="quiet">Set a weekly allowance in Finances to see your pace.</p>
  {/if}

  <div class="sk-well saved-strip">
    <span>
      <span class="quiet">Alkansya</span>
      <strong class="tabular">{peso(money.totalSavedCentavos)}</strong>
    </span>
    {#if money.goals.length > 0}
      <KeycapButton variant="save" onclick={() => (isSaving = true)}>Deposit</KeycapButton>
    {:else}
      <a class="ui-link" href="/finances/savings" onclick={follow()}>Start a goal</a>
    {/if}
  </div>

  {#if reminder}
    <a class="reminder" href="/finances/debt-wallet" onclick={follow()}>
      <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>{hush(reminder)}</span>
    </a>
  {/if}
</section>

{#if isSaving}<AddSavings onclose={() => (isSaving = false)} />{/if}
