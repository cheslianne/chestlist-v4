<script>
  /** A 1 to 5 answer. */
  let { label, value = $bindable(), low, high } = $props();
</script>

<fieldset class="scale">
  <legend>{label}</legend>
  <div class="scale__steps">
    {#each [1, 2, 3, 4, 5] as step (step)}
      <button
        type="button"
        class="ui-chip"
        aria-pressed={value === step}
        aria-label="{label}: {step} of 5"
        onclick={() => (value = step)}
      >
        {step}
      </button>
    {/each}
  </div>
  <p class="quiet">1 is {low}, 5 is {high}</p>
</fieldset>
