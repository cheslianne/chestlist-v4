<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { MEAL_SLOT_LABEL } from '@chestlist/domain/meals';
  import Plus from '@lucide/svelte/icons/plus';
  import { peso } from '../state/peso.js';

  /** One meal: what was planned and what was logged under it in Food. */
  let { cell, onedit } = $props();

  const isEmpty = $derived(!cell.planned && cell.eaten.length === 0);
  const name = $derived(`${MEAL_SLOT_LABEL[cell.slot]}, ${friendlyDate(cell.date, 'short')}`);
</script>

<button
  type="button"
  class="meal"
  data-state={isEmpty ? 'empty' : cell.eaten.length > 0 ? 'eaten' : 'planned'}
  onclick={() => onedit(cell)}
>
  <span class="sr-only">{isEmpty ? `Plan ${name}` : `${name}:`}</span>
  {#if isEmpty}<Plus size={16} strokeWidth={1.75} aria-hidden="true" />{/if}
  {#if cell.planned}<span>{cell.planned.title}</span>{/if}
  {#each cell.eaten as meal, i (i)}
    <span class="meal__eaten">
      {#if cell.planned?.title !== meal.title}{meal.title}{/if}
      <strong class="tabular">{peso(meal.amountCentavos)}</strong>
    </span>
  {/each}
</button>
