<script>
  import {
    MAX_CRAVING_ITEM,
    MAX_CRAVING_PRICE,
    combineCravingsWithExpenses,
    daysWaiting,
    isCravingExpense,
  } from '@chestlist/domain/achievementsCravings';
  import { friendlyDate } from '@chestlist/domain/dates';
  import { cravings as api } from '../api/cravings.js';
  import { UserSafeError, errorMessage } from '../errors.js';
  import { typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { cravingYear } from '../stores/year.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import CountUp from '../ui/CountUp.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { resolveCategory } from './categories.js';
  import { payingAccount } from './last-account.js';

  /** Things you wanted: what you said no to, and what you bought (ADR-032, ADR-042). */
  const year = $derived(Number(clock.today.slice(0, 4)));
  $effect(() => void cravingYear.load(year));

  const all = $derived(cravingYear.data ?? []);
  const waiting = $derived(all.filter((c) => c.status === 'waiting'));
  const combined = $derived(
    combineCravingsWithExpenses(
      all.map((c) => ({ ...c, price: c.priceCentavos / 100 })),
      money.expenses.filter(isCravingExpense),
      year
    )
  );
  const resistedCentavos = $derived(
    all.filter((c) => c.status === 'resisted').reduce((sum, c) => sum + c.priceCentavos, 0)
  );
  const decided = $derived(
    [
      ...all
        .filter((c) => c.status !== 'waiting')
        .map((c) => ({
          id: c.id,
          title: c.item,
          centavos: c.priceCentavos,
          date: c.decidedOn ?? c.wantedOn,
          isResisted: c.status === 'resisted',
          craving: c,
        })),
      ...combined.expenseOnly.map((e) => ({
        id: e.id,
        title: e.title,
        centavos: e.amountCentavos,
        date: e.date,
        isResisted: false,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date))
  );

  let item = $state('');
  let price = $state('');
  let isBusy = $state(false);
  let error = $state(null);

  async function add(event) {
    event.preventDefault();
    if (isBusy) return;
    isBusy = true;
    error = null;
    try {
      const centavos = typedCentavos(price);
      if (!item.trim()) throw new UserSafeError('Enter what you want.');
      if (centavos <= 0) throw new UserSafeError('Enter a price greater than ₱0.');
      if (centavos > MAX_CRAVING_PRICE * 100) throw new UserSafeError('That price is too high.');
      await api.create(item.trim(), centavos);
      item = '';
      price = '';
      await cravingYear.refresh();
    } catch (problem) {
      error = errorMessage(problem);
    } finally {
      isBusy = false;
    }
  }

  const resist = (craving) =>
    act(async () => {
      await api.decide(craving.id, 'resisted');
      await cravingYear.refresh();
      showToast(`You kept ${peso(craving.priceCentavos)}. Nice one.`);
    });

  let buying = $state(null);
  let accountId = $state('');

  function askBought(craving) {
    accountId = payingAccount(money.activeAccounts)?.id ?? '';
    buying = craving;
  }

  async function markBought() {
    const craving = buying;
    await api.decide(craving.id, 'bought');
    if (accountId) {
      const food = resolveCategory(money.categories, 'food');
      await money.addExpense({
        title: craving.item,
        amountCentavos: craving.priceCentavos,
        category: food,
        subcategoryId: food.subcategories.find((s) => s.key === 'cravings')?.id ?? null,
        accountId,
        date: clock.today,
        source: 'manual',
        categoryConfidence: 1,
        isCategoryChosen: true,
      });
    }
    await cravingYear.refresh();
    showToast(accountId ? 'Marked as bought and added to your expenses.' : 'Marked as bought.');
  }

  const waited = (craving) => {
    const days = daysWaiting(craving.wantedOn, clock.today);
    if (days === 0) return 'Since today. Sleep on it?';
    return `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
  };
</script>

<Loaded
  data={cravingYear.data}
  error={cravingYear.error}
  retry={() => cravingYear.refresh()}
  label="your cravings"
>
  <section class="sk-card at-card cravings-hero" aria-label="Cravings this year">
    <div class="hero-text">
      <p class="quiet">Kept by saying no in {year}</p>
      <strong class="figure figure--hero tabular"><CountUp centavos={resistedCentavos} /></strong>
      <p>
        {combined.totals.resistedCount} resisted, {combined.totals.boughtCount} bought for {peso(
          Math.round(combined.totals.boughtTotal * 100)
        )}.
      </p>
    </div>
    <ClayIcon name="cup" size={72} />
  </section>

  <form class="sk-card at-card sect" onsubmit={add} novalidate>
    <h2 class="font-display sect__title">I want…</h2>
    <div class="at-write">
      <div class="at-write__what">
        <input
          class="chest-input"
          aria-label="What you want"
          placeholder="e.g. Iced Spanish latte"
          maxlength={MAX_CRAVING_ITEM}
          autocomplete="off"
          bind:value={item}
        />
      </div>
      <input
        class="chest-input tabular"
        aria-label="Price in pesos"
        inputmode="decimal"
        placeholder="₱0.00"
        autocomplete="off"
        bind:value={price}
      />
      <KeycapButton type="submit" disabled={isBusy}>{isBusy ? 'Adding…' : 'Add'}</KeycapButton>
    </div>
    {#if error}<ErrorNote>{error}</ErrorNote>{/if}
  </form>

  <div class="at-stack at-stack--pair">
    <section class="sk-card at-card sect" aria-labelledby="deciding-title">
      <h2 id="deciding-title" class="font-display sect__title">Still deciding</h2>
      <ul class="rows">
        {#each waiting as craving (craving.id)}
          <li class="row craving">
            <span class="row__main">
              <strong>{craving.item}</strong>
              <span class="row__sub tabular">
                {peso(craving.priceCentavos)}. {waited(craving)}
              </span>
            </span>
            <span class="row__end craving__buttons">
              <KeycapButton variant="porcelain" onclick={() => resist(craving)}>
                Resisted
              </KeycapButton>
              <KeycapButton variant="porcelain" onclick={() => askBought(craving)}>
                Bought
              </KeycapButton>
              {@render remove(craving)}
            </span>
          </li>
        {:else}
          <li class="empty">Nothing waiting. Write a want down before buying it.</li>
        {/each}
      </ul>
    </section>

    <section class="sk-card at-card sect" aria-labelledby="decided-title">
      <h2 id="decided-title" class="font-display sect__title">Decided this year</h2>
      <ul class="rows">
        {#each decided as row (row.id)}
          <li class="row">
            <span class="row__main">
              <strong>{row.title}</strong>
              <span class="row__sub">{friendlyDate(row.date, 'short')}</span>
            </span>
            <span class="at-badge" data-tone={row.isResisted ? 'good' : undefined}>
              {row.isResisted ? 'Resisted' : 'Bought'}
            </span>
            <span class="row__amount tabular">{peso(row.centavos)}</span>
            {#if row.craving}{@render remove(row.craving)}{/if}
          </li>
        {:else}
          <li class="empty">Food marked as Cravings in your expenses shows up here too.</li>
        {/each}
      </ul>
    </section>
  </div>
</Loaded>

{#snippet remove(craving)}
  <ConfirmButton
    label="Remove {craving.item}"
    title="Remove this craving?"
    description="“{craving.item}” leaves your list and your totals. Expenses are not changed."
    confirmLabel="Remove"
    onconfirm={async () => {
      await api.remove(craving.id);
      await cravingYear.refresh();
    }}
  />
{/snippet}

{#if buying}
  <Sheet
    title="Bought {buying.item}?"
    description="It was {peso(buying.priceCentavos)}. Enjoy it."
    submitLabel="Mark as bought"
    onclose={() => (buying = null)}
    onsubmit={markBought}
  >
    <SelectField
      label="Add it to your expenses, paid from"
      options={[
        ...money.activeAccounts.map((a) => ({ value: a.id, label: a.nickname || a.name })),
        { value: '', label: 'Do not add an expense' },
      ]}
      bind:value={accountId}
    />
  </Sheet>
{/if}
