<script>
  import { formatMinuteOfDay } from '@chestlist/domain/planner';
  import { follow } from '../state/router.svelte.js';
  import { peso } from '../state/peso.js';

  /** One thing on the calendar. Money dates link to Finances. */
  let { item } = $props();

  const SOURCE = { google: 'Google', task: 'Task', money: 'Due' };
  const when = $derived(
    item.startMinute == null ? SOURCE[item.kind] : formatMinuteOfDay(item.startMinute)
  );
</script>

{#snippet words()}
  <span class="cal-item__when tabular">{when}</span>
  <span class={['cal-item__title', item.isDone && 'is-done']}>{item.title}</span>
  {#if item.amountCentavos}<strong class="tabular">{peso(item.amountCentavos)}</strong>{/if}
{/snippet}

{#if item.href}
  <a class="cal-item" href={item.href} style:--tape={item.color} onclick={follow()}>
    {@render words()}
  </a>
{:else}
  <span class="cal-item" style:--tape={item.color} data-kind={item.kind}>{@render words()}</span>
{/if}
