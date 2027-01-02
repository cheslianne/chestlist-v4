<script>
  import { compareMonthSpending, shiftMonthKey, summarizeOtherWeeks } from '@chestlist/domain/budget';
  import { friendlyDate } from '@chestlist/domain/dates';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { untrack } from 'svelte';
  import { peso } from '../state/peso.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import Segmented from '../ui/Segmented.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import SpendingBars from './SpendingBars.svelte';
  import { totalsByCategory } from './categories.js';

  /** Earlier weeks, and one month beside the one before it (ADR-088). `view`: 'weeks' | 'months' */
  let { view: first, onclose, onweek } = $props();

  let view = $state(untrack(() => first));
  const weeks = $derived(summarizeOtherWeeks(money.expenses, clock.today));

  const thisMonth = $derived(clock.today.slice(0, 7));
  let back = $state(0);
  const month = $derived(shiftMonthKey(thisMonth, -back));
  const compared = $derived(compareMonthSpending(money.expenses, month, clock.today));
  const now = $derived(totalsByCategory(compared.expenses, money.categories));
  const before = $derived(totalsByCategory(compared.previousExpenses, money.categories));
  const hasOlder = $derived(money.expenses.some((e) => e.date.slice(0, 7) < month));

  const monthName = (key, year = 'numeric') =>
    new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {
      month: 'long',
      year,
      timeZone: 'UTC',
    });
  const previous = $derived(monthName(compared.previousMonth, undefined));

  const difference = $derived.by(() => {
    const isRunning = month === thisMonth;
    const { spentCentavos, previousSpentCentavos, previousTotalCentavos } = compared;
    if (previousSpentCentavos === 0) {
      return `Nothing logged in ${previous}${isRunning ? ' by this day' : ''}, so there is nothing to compare yet.`;
    }
    const gap = spentCentavos - previousSpentCentavos;
    const than = `${previous}${isRunning ? ' by this day' : ''} (${peso(previousSpentCentavos)})`;
    const first = gap === 0 ? `The same as ${than}.` : `${peso(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than ${than}.`;
    return isRunning ? `${first} ${previous} ended at ${peso(previousTotalCentavos)}.` : first;
  });
</script>

<Sheet wide title="Your spending" {onclose}>
  {#snippet children(close)}
    <div class="sect">
      <Segmented
        block
        label="Compare by"
        items={[
          { value: 'weeks', label: 'Past weeks' },
          { value: 'months', label: 'By month' },
        ]}
        value={view}
        onchange={(next) => (view = next)}
      />
      {#if view === 'weeks'}
        <p class="quiet">
          Each week starts fresh on Monday. Leftover allowance does not carry over.
        </p>
        <ul class="rows">
          {#each weeks as week (week.weekStart)}
            <li>
              <button
                type="button"
                class="row ledger-row"
                onclick={() => {
                  onweek(week.weekStart);
                  close();
                }}
              >
                <span class="row__main">
                  <strong>
                    {friendlyDate(week.weekStart, 'short')} to {friendlyDate(week.weekEnd, 'short')}
                  </strong>
                  <span class="row__sub">
                    {week.count} {week.count === 1 ? 'expense' : 'expenses'}
                  </span>
                </span>
                <span class="row__amount tabular">{peso(week.spentCentavos)}</span>
                <ChevronRight size={17} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </li>
          {:else}
            <li class="empty">No other weeks yet. Each one shows up here once it has an expense.</li>
          {/each}
        </ul>
      {:else}
        <div class="month-pick">
          <button
            type="button"
            class="ui-icon-button ui-icon-button--raised"
            aria-label="Month before"
            disabled={!hasOlder}
            onclick={() => (back += 1)}
          >
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <h3 class="font-display" aria-live="polite">{monthName(month)}</h3>
          <button
            type="button"
            class="ui-icon-button ui-icon-button--raised"
            aria-label="Next month"
            disabled={back === 0}
            onclick={() => (back -= 1)}
          >
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div class="hero-text">
          <strong class="figure tabular">{peso(compared.spentCentavos)}</strong>
          <p>{difference}</p>
        </div>
        {#if now.length + before.length > 0}
          <SpendingBars totals={now} {before} expenses={compared.expenses} />
          {#if before.length > 0}<p class="quiet">The thin line is {previous}.</p>{/if}
        {/if}
      {/if}
    </div>
  {/snippet}
</Sheet>
