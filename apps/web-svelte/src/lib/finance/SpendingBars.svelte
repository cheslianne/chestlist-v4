<script>
  import { peso } from '../state/peso.js';
  import Medallion from '../ui/Medallion.svelte';
  import Meter from '../ui/Meter.svelte';
  import { categoryColor, medallionFor, totalsBySubcategory } from './categories.js';

  /**
   * Spending by category, largest first. `totals` is from `totalsByCategory`. With `before`, a thin
   * line shows the same category in the month before.
   */
  let { totals, before = null, expenses = [] } = $props();

  const beforeOf = (id) => before?.find((t) => t.category.id === id)?.amountCentavos ?? 0;
  const rows = $derived([
    ...totals.map((t) => ({ ...t, before: beforeOf(t.category.id) })),
    ...(before ?? [])
      .filter((t) => !totals.some((now) => now.category.id === t.category.id))
      .map((t) => ({ category: t.category, amountCentavos: 0, before: t.amountCentavos })),
  ]);
  const most = $derived(Math.max(1, ...rows.map((r) => Math.max(r.amountCentavos, r.before))));
  const inside = (id) => totalsBySubcategory(expenses.filter((e) => e.categoryId === id));
  let openId = $state(null);
</script>

{#snippet line(row)}
  <Medallion {...medallionFor(row.category)} size={36} />
  <span class="spend-row__main">
    <span class="split">
      <span>{row.category.label}</span>
      <strong class="tabular">{peso(row.amountCentavos)}</strong>
    </span>
    <Meter
      percent={(row.amountCentavos / most) * 100}
      label="Share of {row.category.label}"
      enamel={categoryColor(row.category)}
    />
    {#if before}
      <span class="spend-row__before" style:inline-size="{(row.before / most) * 100}%"></span>
      <span class="sr-only">{peso(row.before)} the month before</span>
    {/if}
  </span>
{/snippet}

<ul class="spend-rows">
  {#each rows as row (row.category.id)}
    <li>
      {#if inside(row.category.id).length > 1}
        <button
          type="button"
          class="spend-row"
          aria-expanded={openId === row.category.id}
          onclick={() => (openId = openId === row.category.id ? null : row.category.id)}
        >
          {@render line(row)}
        </button>
        {#if openId === row.category.id}
          <ul class="spend-inside">
            {#each inside(row.category.id) as sub (sub.label)}
              <li class="split">
                <span>{sub.label}</span>
                <span class="tabular">{peso(sub.amountCentavos)}</span>
              </li>
            {/each}
          </ul>
        {/if}
      {:else}
        <div class="spend-row">{@render line(row)}</div>
      {/if}
    </li>
  {/each}
</ul>
