<script>
  import { untrack } from 'svelte';
  import { createGlide } from './glide.svelte.js';

  /**
   * Tabs in a carved tray. `items` is [{ value, label }]. The page shows one panel with
   * id `panelId` and aria-labelledby `${panelId}-tab-${value}`.
   */
  let { items, value, onchange, label, panelId } = $props();

  let list = $state();
  const pill = createGlide((el) => el.querySelector('[aria-selected="true"]'));

  $effect(() => pill.watch(list));
  $effect(() => {
    void value;
    untrack(() => pill.move(list));
    const tab = list.querySelector('[aria-selected="true"]');
    if (tab) list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  });

  function onkeydown(event) {
    const at = items.findIndex((item) => item.value === value);
    const to = {
      ArrowRight: (at + 1) % items.length,
      ArrowLeft: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    onchange(items[to].value);
    list.querySelectorAll('[role="tab"]')[to].focus();
  }
</script>

<div bind:this={list} class="sk-well ui-tabs" role="tablist" aria-label={label}>
  <span class="sk-tab-active ui-tabs__pill" style={pill.style} aria-hidden="true"></span>
  {#each items as item (item.value)}
    <button
      type="button"
      role="tab"
      id="{panelId}-tab-{item.value}"
      aria-selected={item.value === value}
      aria-controls={item.value === value ? panelId : undefined}
      tabindex={item.value === value ? 0 : -1}
      class="ui-tabs__tab"
      onclick={() => onchange(item.value)}
      {onkeydown}
    >
      {item.label}
    </button>
  {/each}
</div>
