<script>
  /** A labelled choice. `options` is [{ value, label }]. `quiet` keeps the label for screen readers. */
  let { label, value = $bindable(), options, quiet = false, hint, ...rest } = $props();

  const uid = $props.id();
</script>

<div class="ui-field">
  <label for={uid} class={quiet ? 'sr-only' : 'ui-field__top'}>{label}</label>
  <select
    id={uid}
    class="chest-input"
    bind:value
    aria-describedby={hint ? `${uid}-hint` : undefined}
    {...rest}
  >
    {#each options as option (option.value)}
      <option value={option.value}>{option.label}</option>
    {/each}
  </select>
  {#if hint}<p id="{uid}-hint" class="ui-field__hint">{hint}</p>{/if}
</div>
