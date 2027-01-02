<script>
  import {
    BUDGET_PACE_LABEL,
    WEEKLY_ALLOWANCE_PRESETS_CENTAVOS,
    evenPaceCentavos,
    expensesInWeek,
    sanitizeWeeklyAllowanceCentavos,
  } from '@chestlist/domain/budget';
  import { friendlyDate, getManilaWeekBounds } from '@chestlist/domain/dates';
  import { sumCentavos } from '@chestlist/domain/money';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, isPesoAmount, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import CountUp from '../ui/CountUp.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import AddExpense from './AddExpense.svelte';
  import CategoryLimits from './CategoryLimits.svelte';
  import ExpenseLedger from './ExpenseLedger.svelte';
  import ManageCategories from './ManageCategories.svelte';
  import SpendingBars from './SpendingBars.svelte';
  import SpendingHistory from './SpendingHistory.svelte';
  import WeekReceipt from './WeekReceipt.svelte';
  import { totalsByCategory } from './categories.js';

  const week = $derived(money.week);
  const hasAllowance = $derived(week.weeklyBudgetCentavos > 0);
  const perDay = $derived(Math.floor(Math.max(0, week.leftCentavos) / week.daysLeft));

  /** The Monday of an earlier week, or null for this one. */
  let pastStart = $state(null);
  const past = $derived(pastStart && getManilaWeekBounds(pastStart));
  const shown = $derived(past ? expensesInWeek(money.expenses, pastStart) : money.weekExpenses);
  const totals = $derived(totalsByCategory(shown, money.categories));

  /** null | 'allowance' | 'weeks' | 'months' | 'categories' */
  let dialog = $state(null);
  let isReceiptShown = $state(false);
  let amount = $state('');

  function editAllowance() {
    amount = centavosToInput(week.weeklyBudgetCentavos);
    dialog = 'allowance';
  }

  async function saveAllowance() {
    if (!isPesoAmount(amount)) {
      throw new UserSafeError('Type the allowance as a number, like 1500.');
    }
    const centavos = sanitizeWeeklyAllowanceCentavos(typedCentavos(amount));
    await money.setWeeklyBudget(centavos);
    showToast(centavos ? `Weekly allowance is now ${peso(centavos)}.` : 'Weekly allowance removed.');
  }

  const close = () => (dialog = null);
  const range = ({ weekStart, weekEnd }) =>
    `${friendlyDate(weekStart, 'short')} to ${friendlyDate(weekEnd, 'short')}`;
</script>

{#if past}
  <section class="sk-card at-card past-banner">
    <div class="hero-text">
      <p class="quiet">{range(past)}</p>
      <strong class="figure tabular">
        {peso(sumCentavos(shown.map((e) => e.amountCentavos)))}
      </strong>
      <p class="quiet">spent that week</p>
    </div>
    <KeycapButton variant="porcelain" onclick={() => (pastStart = null)}>
      Back to this week
    </KeycapButton>
  </section>
{:else}
  <section class="sk-card at-card allowance" aria-labelledby="allowance-title">
    <div class="sect__head">
      <h2 id="allowance-title" class="quiet">{range(week)}</h2>
      <div class="sect__tools">
        <KeycapButton variant="porcelain" onclick={() => (dialog = 'weeks')}>Past weeks</KeycapButton>
        <KeycapButton variant="porcelain" onclick={() => (dialog = 'months')}>By month</KeycapButton>
      </div>
    </div>
    <div class="allowance__main">
      <div class="hero-text">
        <strong class={['figure figure--hero tabular', hasAllowance && week.leftCentavos < 0 && 'is-alert']}>
          <CountUp centavos={hasAllowance ? Math.abs(week.leftCentavos) : week.spentCentavos} />
        </strong>
        {#if !hasAllowance}
          <p>spent this week. Set an allowance to see what is safe to spend each day.</p>
        {:else if week.leftCentavos < 0}
          <p>
            over your {peso(week.weeklyBudgetCentavos)} allowance. It starts fresh on Monday.
          </p>
        {:else}
          <p>
            left of {peso(week.weeklyBudgetCentavos)}.
            <span class="at-note tabular">
              {peso(perDay)}
              {week.daysLeft === 1 ? 'for today, the last day' : 'a day until Sunday'}
            </span>
          </p>
        {/if}
      </div>
      <KeycapButton variant={hasAllowance ? 'porcelain' : 'primary'} onclick={editAllowance}>
        {hasAllowance ? 'Edit allowance' : 'Set allowance'}
      </KeycapButton>
    </div>

    {#if hasAllowance}
      <div>
        <div
          class="at-gauge"
          role="progressbar"
          aria-label="Weekly allowance used"
          aria-valuenow={Math.min(100, Math.round(week.percentUsed))}
          aria-valuemin="0"
          aria-valuemax="100"
        >
          {#if week.spentCentavos > 0}
            <div
              class="at-gauge__fill sk-enamel chest-fill-in"
              style:--enamel={week.isOverBudget ? 'var(--c-alert)' : 'var(--c-primary)'}
              style:inline-size="{Math.min(100, week.percentUsed)}%"
            ></div>
          {/if}
          <span class="at-pin" style:left="{((week.dayNumber - 0.5) / 7) * 100}%"></span>
        </div>
        <div class="gauge-days" aria-hidden="true">
          {#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as name, at (name)}
            <span data-today={at + 1 === week.dayNumber}>{name}</span>
          {/each}
        </div>
      </div>
      <div class="split allowance__foot">
        <p class="quiet tabular">
          {peso(week.spentCentavos)} spent. An even week would be at {peso(
            evenPaceCentavos(week.weeklyBudgetCentavos, week.dayNumber)
          )} tonight.
        </p>
        <span
          class="at-badge"
          data-tone={week.pace === 'over' ? 'alert' : week.pace === 'on-pace' ? 'good' : undefined}
        >
          {BUDGET_PACE_LABEL[week.pace]}
        </span>
      </div>
    {/if}
  </section>

  <section class="sk-card at-card sect" aria-labelledby="add-expense-title">
    <h2 id="add-expense-title" class="font-display sect__title">Add an expense</h2>
    <AddExpense onmanage={() => (dialog = 'categories')} />
  </section>
{/if}

<div class="at-stack at-stack--pair">
  <ExpenseLedger expenses={shown} title={past ? 'That week' : 'This week'} />
  <div class="at-stack">
    {#if !past}
      <CategoryLimits />
    {/if}
    {#if totals.length > 0}
      <section class="sk-card at-card sect" aria-labelledby="where-title">
        <div class="sect__head">
          <h2 id="where-title" class="font-display sect__title">Where it went</h2>
          <button type="button" class="ui-link" onclick={() => (dialog = 'categories')}>
            Manage categories
          </button>
        </div>
        <SpendingBars {totals} expenses={shown} />
      </section>
    {/if}
    {#if !past}
      <div class="sect">
        <div>
          <KeycapButton
            variant="porcelain"
            aria-expanded={isReceiptShown}
            onclick={() => (isReceiptShown = !isReceiptShown)}
          >
            {isReceiptShown ? 'Put the receipt away' : 'Show this week as a receipt'}
          </KeycapButton>
        </div>
        {#if isReceiptShown}<WeekReceipt />{/if}
      </div>
    {/if}
  </div>
</div>

{#if dialog === 'allowance'}
  <Sheet
    title="Weekly allowance"
    description="It starts fresh every Monday."
    onclose={close}
    onsubmit={saveAllowance}
  >
    <AmountField
      label="Allowance each week"
      hint="Leave it empty to go without one."
      data-autofocus
      bind:value={amount}
    />
    <div class="ui-chips" role="group" aria-label="Common amounts">
      {#each WEEKLY_ALLOWANCE_PRESETS_CENTAVOS as preset (preset)}
        <button
          type="button"
          class="ui-chip tabular"
          aria-pressed={typedCentavos(amount) === preset}
          onclick={() => (amount = centavosToInput(preset))}
        >
          ₱{(preset / 100).toLocaleString('en-PH')}
        </button>
      {/each}
    </div>
  </Sheet>
{:else if dialog === 'categories'}
  <ManageCategories onclose={close} />
{:else if dialog}
  <SpendingHistory view={dialog} onclose={close} onweek={(start) => (pastStart = start)} />
{/if}
