<script>
  /** Picks one color. Each has a name, so it never depends on seeing the color. */
  let { label, options, value = $bindable() } = $props();
</script>

<div class="hero-text">
  <h3 class="ui-label">{label}</h3>
  <div class="color-dots" role="group" aria-label={label}>
    {#each options as { hex, label: name } (hex)}
      <button
        type="button"
        class="color-dot"
        style:--dot={hex}
        aria-label={name}
        aria-pressed={value?.toLowerCase() === hex.toLowerCase()}
        onclick={() => (value = hex)}
      ></button>
    {/each}
  </div>
</div>
