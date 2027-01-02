<script>
  import { computeCategoryLimitUsage } from '@chestlist/domain/budget';
  import Plus from '@lucide/svelte/icons/plus';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import Meter from '../ui/Meter.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { categoryColor, medallionFor, resolveCategory, totalsByCategory } from './categories.js';

  /** This week against the limit set for each category. */
  const spent = $derived(totalsByCategory(money.weekExpenses, money.categories));
  const rows = $derived(
    Object.entries(money.limits).map(([key, limit]) => {
      const category = resolveCategory(money.categories, key);
      const used = spent.find((t) => t.category.id === category.id)?.amountCentavos ?? 0;
      return { category, limit, used, ...computeCategoryLimitUsage(used, limit) };
    })
  );
  const unlimited = $derived(money.activeCategories.filter((c) => !money.limits[c.key]));

  /** null when closed, 'new', or the category being changed */
  let editing = $state(null);
  let key = $state('');
  let amount = $state('');

  function open(category) {
    editing = category ?? 'new';
    key = (category ?? unlimited[0]).key;
    amount = category ? centavosToInput(money.limits[category.key]) : '';
  }

  async function save() {
    const centavos = typedCentavos(amount);
    if (centavos <= 0) throw new UserSafeError('Enter a weekly limit greater than ₱0.');
    await money.setLimit(key, centavos);
    showToast('Category limit saved.');
  }

  const status = (row) => {
    const left = row.limit - row.used;
    if (left < 0) return `${peso(-left)} over`;
    return left === 0 ? 'Used up' : `${peso(left)} left`;
  };
</script>

<section class="sk-card at-card sect" aria-labelledby="limits-title">
  <div class="sect__head">
    <h2 id="limits-title" class="font-display sect__title">Weekly limits</h2>
    {#if unlimited.length > 0}
      <KeycapButton variant="porcelain" onclick={() => open()}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" /> Add limit
      </KeycapButton>
    {/if}
  </div>
  {#if rows.length > 0}
    <ul>
      {#each rows as row (row.category.id)}
        <li>
          <button type="button" class="at-limit limit-row" onclick={() => open(row.category)}>
            <Medallion {...medallionFor(row.category)} />
            <span class="row__main">
              <strong>{row.category.label}</strong>
              <span class="row__sub tabular">{peso(row.used)} of {peso(row.limit)}</span>
            </span>
            <span
              class={['tabular limit-row__left', row.status === 'over' && 'is-alert']}
            >
              {status(row)}
              {#if row.status === 'near'}<span class="row__sub">Almost there</span>{/if}
            </span>
            <span class="at-limit__meter">
              <Meter
                percent={row.percent}
                label="{row.category.label} limit used"
                enamel={row.status === 'over' ? 'var(--c-alert)' : categoryColor(row.category)}
              />
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">Set a limit for the category that gets away from you, like food or fares.</p>
  {/if}
</section>

{#if editing}
  <Sheet
    title={editing === 'new' ? 'Add a weekly limit' : `${editing.label} limit`}
    onclose={() => (editing = null)}
    onsubmit={save}
    submitLabel="Save limit"
  >
    {#snippet children()}
      {#if editing === 'new'}
        <SelectField
          label="Category"
          options={unlimited.map((c) => ({ value: c.key, label: c.label }))}
          bind:value={key}
        />
      {/if}
      <AmountField
        label="Limit each week"
        hint="The row says so once 80% of it is used."
        bind:value={amount}
      />
    {/snippet}
    {#snippet extra(close)}
      {#if editing !== 'new'}
        <ConfirmButton
          title="Remove this limit?"
          description="Your expenses stay. Only the weekly limit goes away."
          confirmLabel="Remove limit"
          onconfirm={async () => {
            await money.setLimit(key, 0);
            showToast('Category limit removed.');
            close();
          }}
        >
          Remove limit
        </ConfirmButton>
      {/if}
    {/snippet}
  </Sheet>
{/if}
