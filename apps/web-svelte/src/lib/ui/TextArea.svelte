<script>
  /** A labelled box for longer writing. */
  let { label, value = $bindable(''), rows = 3, hint, hand = false, ...rest } = $props();

  const uid = $props.id();
</script>

<div class="ui-field">
  <label for={uid} class="ui-field__top">{label}</label>
  <textarea
    id={uid}
    class={['chest-input ui-textarea', hand && 'font-hand']}
    {rows}
    bind:value
    aria-describedby={hint ? `${uid}-hint` : undefined}
    {...rest}
  ></textarea>
  {#if hint}<p id="{uid}-hint" class="ui-field__hint">{hint}</p>{/if}
</div>
