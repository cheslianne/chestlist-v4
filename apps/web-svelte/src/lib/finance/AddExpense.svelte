<script>
  import { CATEGORY_PRIVACY, suggestCategory } from '../api/categorize.js';
  import { errorMessage } from '../errors.js';
  import { isPesoAmount, typedCentavos } from '../money.js';
  import { look } from '../state/look.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { openExpense } from '../stores/expense-editor.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import CategoryPicker from './CategoryPicker.svelte';
  import { medallionFor, resolveCategory } from './categories.js';
  import { payingAccount, readLastAccountId } from './last-account.js';
  import { expenseSavedMessage } from './saved-message.js';

  /** What, how much, Add. A category is suggested while you type, and can be picked by hand. */
  let { onmanage } = $props();

  const PAUSE_MS = 700;
  const SHORTEST = 3;

  let title = $state('');
  let amount = $state('');
  let pickedDate = $state(null);
  let pickedAccount = $state(readLastAccountId());
  /** { categoryId, subcategoryId } picked by hand, which always wins over a suggestion. */
  let picked = $state(null);
  let suggestion = $state(null);
  let isPicking = $state(false);
  let isBusy = $state(false);
  let error = $state(null);

  // Without a picked day the form follows midnight.
  const date = $derived(pickedDate ?? clock.today);
  const account = $derived(
    payingAccount(money.activeAccounts, pickedAccount)
  );
  const chosen = $derived.by(() => {
    if (!picked) return suggestion;
    const category = money.categories.find((c) => c.id === picked.categoryId);
    const subcategory = category?.subcategories.find((s) => s.id === picked.subcategoryId) ?? null;
    return category && { category, subcategory, confidence: 1 };
  });

  const ask = (description, signal) =>
    suggestCategory({
      description,
      amountCentavos: typedCentavos(amount),
      categories: money.categories,
      expenses: money.expenses,
      rules: money.rules,
      useSubcategories: money.useSubcategories,
      signal,
    });

  let waiting;
  function lookUp() {
    waiting?.abort();
    suggestion = null;
    const description = title.trim();
    if (picked || description.length < SHORTEST) return;
    const asked = new AbortController();
    waiting = asked;
    setTimeout(async () => {
      if (asked.signal.aborted) return;
      const found = await ask(description, asked.signal).catch(() => null);
      if (!asked.signal.aborted) suggestion = found;
    }, PAUSE_MS);
  }

  async function add(event) {
    event.preventDefault();
    if (isBusy) return;
    const name = title.trim();
    const amountCentavos = typedCentavos(amount);
    error = null;
    if (!name) error = 'Enter what you bought.';
    else if (!isPesoAmount(amount)) error = 'Type the amount as a number, like 120 or 120.50.';
    else if (amountCentavos <= 0) error = 'Enter an amount greater than ₱0.';
    else if (!account) error = 'Add an account first, under Debt & Wallet.';
    if (error) return;

    isBusy = true;
    waiting?.abort();
    try {
      const isChosen = Boolean(picked);
      const found = chosen ?? (await ask(name).catch(() => null));
      const category = found?.category ?? resolveCategory(money.categories, 'others');
      const expense = await money.addExpense({
        title: name,
        amountCentavos,
        category,
        subcategoryId: found?.subcategory?.id ?? null,
        accountId: account.id,
        date,
        source: 'manual',
        categoryConfidence: found?.confidence ?? null,
        isCategoryChosen: isChosen,
      });
      if (isChosen) void money.learn(name, category.id, found.subcategory?.id);
      title = '';
      amount = '';
      picked = null;
      suggestion = null;
      isPicking = false;
      showToast(expenseSavedMessage(expense, { discrete: look.discrete, today: clock.today }), {
        seconds: 10,
        actions: [
          {
            label: 'Undo',
            onclick: () =>
              act(async () => {
                await money.removeExpense(expense.id);
                showToast('Expense removed.');
              }),
          },
          { label: 'Change category', onclick: () => openExpense(expense) },
        ],
      });
      document.getElementById('expense-title')?.focus();
    } catch (problem) {
      error = errorMessage(problem);
    } finally {
      isBusy = false;
    }
  }
</script>

<form class="sect" onsubmit={add} novalidate>
  <div class="at-write">
    <div class="at-write__what">
      <label class="sr-only" for="expense-title">What did you buy?</label>
      <input
        id="expense-title"
        class="chest-input"
        placeholder="What did you buy?"
        autocomplete="off"
        maxlength={120}
        bind:value={title}
        oninput={lookUp}
      />
    </div>
    <div>
      <label class="sr-only" for="expense-amount">Amount in pesos</label>
      <input
        id="expense-amount"
        class="chest-input tabular"
        inputmode="decimal"
        placeholder="₱0.00"
        autocomplete="off"
        bind:value={amount}
      />
    </div>
    <KeycapButton type="submit" disabled={isBusy}>{isBusy ? 'Adding…' : 'Add'}</KeycapButton>
    <div class="at-write__account">
      <label class="sr-only" for="expense-account">Paid from</label>
      <select
        id="expense-account"
        class="chest-input"
        value={account?.id}
        onchange={(event) => (pickedAccount = event.currentTarget.value)}
      >
        {#each money.activeAccounts as option (option.id)}
          <option value={option.id}>{option.nickname || option.name}</option>
        {/each}
      </select>
    </div>
    <div class="at-write__date">
      <label class="sr-only" for="expense-date">Date</label>
      <input
        id="expense-date"
        class="chest-input"
        type="date"
        max={clock.today}
        value={date}
        onchange={(event) => {
          const next = event.currentTarget.value;
          pickedDate = next && next !== clock.today ? next : null;
        }}
      />
    </div>
  </div>

  <div class="chosen">
    {#if chosen}
      <Medallion {...medallionFor(chosen.category, chosen.subcategory?.label)} size={34} />
      <span role="status">
        {chosen.category.label}{chosen.subcategory ? `, ${chosen.subcategory.label}` : ''}
      </span>
    {:else}
      <span class="quiet">A category is suggested as you type.</span>
    {/if}
    <button
      type="button"
      class="ui-link"
      aria-expanded={isPicking}
      onclick={() => (isPicking = !isPicking)}
    >
      {isPicking ? 'Close list' : chosen ? 'Change' : 'Pick one'}
    </button>
  </div>
  {#if isPicking}
    <CategoryPicker
      categoryId={chosen?.category.id}
      subcategoryId={chosen?.subcategory?.id}
      onpick={(categoryId, subcategoryId) => {
        waiting?.abort();
        picked = { categoryId, subcategoryId };
      }}
    />
    <div class="split">
      <span class="quiet">{CATEGORY_PRIVACY}</span>
      <button type="button" class="ui-link" onclick={onmanage}>Manage categories</button>
    </div>
  {/if}
  {#if error}<ErrorNote>{error}</ErrorNote>{/if}
</form>
