<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { peso } from '../state/peso.js';
  import { money } from '../stores/money.svelte.js';

  /** This week as a torn paper receipt. */
  const SHOWN = 6;
  const week = $derived(money.week);
  const latest = $derived(
    money.weekExpenses.toSorted(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
    )
  );
  const weekday = (date) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
</script>

<div class="sk-receipt-wrap">
  <section class="sk-receipt receipt" aria-labelledby="receipt-title">
    <h2 id="receipt-title" class="font-display">Chestlist</h2>
    <p class="receipt__range">
      {friendlyDate(week.weekStart, 'short')} to {friendlyDate(week.weekEnd, 'short')}
    </p>
    {#if latest.length === 0}
      <p class="receipt__empty">No expenses yet. Nice and calm.</p>
    {:else}
      <ul class="receipt__lines">
        {#each latest.slice(0, SHOWN) as expense (expense.id)}
          <li>
            <span class="receipt__day">{weekday(expense.date)}</span>
            <span class="receipt__what">{expense.title}</span>
            <span class="tabular">{peso(expense.amountCentavos)}</span>
          </li>
        {/each}
      </ul>
      {#if latest.length > SHOWN}<p class="receipt__more">and {latest.length - SHOWN} more</p>{/if}
    {/if}
    <dl class="receipt__sum tabular">
      <div>
        <dt>Total</dt>
        <dd>{peso(week.spentCentavos)}</dd>
      </div>
      {#if week.weeklyBudgetCentavos > 0}
        <div class={[week.leftCentavos < 0 && 'is-alert']}>
          <dt>{week.leftCentavos < 0 ? 'Over' : 'Left'}</dt>
          <dd>{peso(Math.abs(week.leftCentavos))}</dd>
        </div>
      {/if}
    </dl>
  </section>
</div>
