<script>
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';

  /** A labelled input. A password gets a show button; `aside` sits across from the label. */
  let { label, value = $bindable(''), type = 'text', hint, error, aside, ...rest } = $props();

  const uid = $props.id();
  let isShown = $state(false);
  const isPassword = $derived(type === 'password');
  const notes = $derived(
    [error && `${uid}-error`, hint && `${uid}-hint`].filter(Boolean).join(' ') || undefined
  );
</script>

<div class="ui-field">
  <div class="ui-field__top">
    <label for={uid}>{label}</label>
    {@render aside?.()}
  </div>
  <div class="ui-field__box">
    <input
      id={uid}
      class={['chest-input', isPassword && 'ui-field__input--password']}
      type={isPassword && isShown ? 'text' : type}
      bind:value
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={notes}
      {...rest}
    />
    {#if isPassword}
      <button
        type="button"
        class="ui-icon-button ui-field__show"
        aria-label="Show password"
        aria-pressed={isShown}
        onclick={() => (isShown = !isShown)}
      >
        {#if isShown}
          <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
        {:else}
          <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
        {/if}
      </button>
    {/if}
  </div>
  {#if error}<p id="{uid}-error" class="ui-field__error">{error}</p>{/if}
  {#if hint}<p id="{uid}-hint" class="ui-field__hint">{hint}</p>{/if}
</div>
