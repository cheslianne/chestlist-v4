<script>
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';

  /** A small number with less and more buttons. null means not answered yet. */
  let { label, value = $bindable(null), min = 0, max = 30 } = $props();
</script>

<div class="counter" role="group" aria-label={label}>
  <span>{label}</span>
  <span class="counter__buttons">
    <button
      type="button"
      class="ui-icon-button ui-icon-button--raised"
      aria-label="Less"
      disabled={value === null || value <= min}
      onclick={() => (value -= 1)}
    >
      <Minus size={16} strokeWidth={2} aria-hidden="true" />
    </button>
    <output class="tabular">{value ?? '–'}</output>
    <button
      type="button"
      class="ui-icon-button ui-icon-button--raised"
      aria-label="More"
      disabled={value !== null && value >= max}
      onclick={() => (value = value === null ? Math.max(min, 1) : value + 1)}
    >
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  </span>
</div>
