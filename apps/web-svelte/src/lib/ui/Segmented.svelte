<script>
  /** A few views of the same thing, in a small carved tray. `items` is [{ value, label }]. */
  let { items, value, onchange, label, block = false } = $props();
</script>

<div class={['sk-well ui-segmented', block && 'ui-segmented--block']} role="group" aria-label={label}>
  {#each items as item (item.value)}
    <button
      type="button"
      class="ui-segmented__item"
      aria-pressed={item.value === value}
      onclick={() => onchange(item.value)}
    >
      {item.label}
    </button>
  {/each}
</div>
