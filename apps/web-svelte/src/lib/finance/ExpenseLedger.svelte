<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import Search from '@lucide/svelte/icons/search';
  import { MediaQuery } from 'svelte/reactivity';
  import { peso } from '../state/peso.js';
  import { clock } from '../stores/clock.svelte.js';
  import { openExpense } from '../stores/expense-editor.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import Medallion from '../ui/Medallion.svelte';
  import { medallionFor } from './categories.js';

  /** One week of expenses, newest day first. The whole row opens the expense. */
  let { expenses, title } = $props();

  const isPhone = new MediaQuery('(max-width: 767.98px)');
  const PHONE_DAYS = 2;
  const SEARCH_FROM = 6;

  let query = $state('');
  let categoryId = $state('');
  let isAllShown = $state(false);

  const used = $derived(money.categories.filter((c) => expenses.some((e) => e.categoryId === c.id)));
  const found = $derived.by(() => {
    const words = query.trim().toLowerCase();
    return expenses.filter(
      (e) =>
        (!categoryId || e.categoryId === categoryId) &&
        (!words ||
          [e.title, e.category, e.subcategoryLabel, e.account, e.note].some((text) =>
            text?.toLowerCase().includes(words)
          ))
    );
  });
  const days = $derived(
    [...Map.groupBy(found, (e) => e.date)]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, list]) => ({
        date,
        list: list.toSorted((a, b) => b.createdAt - a.createdAt),
        total: list.reduce((sum, e) => sum + e.amountCentavos, 0),
      }))
  );
  const isCut = $derived(isPhone.current && !isAllShown && !query && days.length > PHONE_DAYS);
  const shown = $derived(isCut ? days.slice(0, PHONE_DAYS) : days);

  const dayName = (date) => {
    const name = friendlyDate(date, 'short');
    return date === clock.today ? `Today, ${name}` : name;
  };
</script>

<section class="sk-card at-card sect" aria-labelledby="ledger-title">
  <div class="sect__head">
    <h2 id="ledger-title" class="font-display sect__title">{title}</h2>
    <span class="quiet">{expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}</span>
  </div>

  {#if expenses.length >= SEARCH_FROM}
    <div class="ledger-tools">
      <label class="ledger-search">
        <Search size={17} strokeWidth={1.75} aria-hidden="true" />
        <span class="sr-only">Search these expenses</span>
        <input class="chest-input" type="search" placeholder="Search" bind:value={query} />
      </label>
      <label>
        <span class="sr-only">Show one category</span>
        <select class="chest-input" bind:value={categoryId}>
          <option value="">All categories</option>
          {#each used as category (category.id)}
            <option value={category.id}>{category.label}</option>
          {/each}
        </select>
      </label>
    </div>
  {/if}

  {#each shown as day (day.date)}
    <div>
      <h3 class="ledger-day">
        <span>{dayName(day.date)}</span>
        <span class="tabular">{peso(day.total)}</span>
      </h3>
      <ul class="rows">
        {#each day.list as expense (expense.id)}
          <li>
            <button type="button" class="row ledger-row" onclick={() => openExpense(expense)}>
              <Medallion
                {...medallionFor(money.categoryOf(expense), expense.subcategoryLabel)}
                size={40}
              />
              <span class="row__main">
                <strong>{expense.title}</strong>
                <span class="row__sub">
                  {[expense.subcategoryLabel ?? expense.category, expense.account]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </span>
              <span class="row__amount tabular">{peso(expense.amountCentavos)}</span>
              <span class="sr-only">Edit</span>
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    <p class="empty">
      {expenses.length > 0
        ? 'Nothing matches that.'
        : 'No expenses yet. Add a meal, a fare or a purchase and it shows up here by day.'}
    </p>
  {/each}
  {#if isCut}
    <button type="button" class="ui-link" onclick={() => (isAllShown = true)}>
      Show {days.length - PHONE_DAYS} earlier {days.length - PHONE_DAYS === 1 ? 'day' : 'days'}
    </button>
  {/if}
</section>
