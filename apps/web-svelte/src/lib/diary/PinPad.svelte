<script>
  import Delete from '@lucide/svelte/icons/delete';
  import { onMount } from 'svelte';

  /** Four digits by tap, keyboard or paste. `onfull(pin)` returns what was wrong, or null. */
  let { title, note, error, disabled = false, onfull, children } = $props();

  const LENGTH = 4;
  const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  let pin = $state('');
  let isBusy = $state(false);
  let isWrong = $state(false);
  const isOff = $derived(disabled || isBusy);

  async function add(digits) {
    if (isOff) return;
    isWrong = false;
    pin = (pin + digits.replace(/\D/g, '')).slice(0, LENGTH);
    if (pin.length < LENGTH) return;
    isBusy = true;
    isWrong = Boolean(await onfull(pin));
    pin = '';
    isBusy = false;
  }

  const back = () => {
    if (!isOff) pin = pin.slice(0, -1);
  };

  const isTyping = (target) => target.closest?.('input, textarea, select, dialog');

  function onkeydown(event) {
    if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) void add(event.key);
    else if (event.key === 'Backspace' || event.key === 'Delete') back();
    else if (event.key === 'Escape') pin = '';
  }

  function onpaste(event) {
    if (isTyping(event.target)) return;
    const text = event.clipboardData?.getData('text').trim() ?? '';
    if (/^\d{4}$/.test(text)) {
      pin = '';
      void add(text);
    }
  }

  let heading = $state();
  onMount(() => heading.focus({ preventScroll: true }));
</script>

<svelte:window {onkeydown} {onpaste} />

<div class="pin">
  <div class="hero-text pin__words">
    <h2 class="font-display sect__title" tabindex="-1" bind:this={heading}>{title}</h2>
    <p class="quiet">{note}</p>
  </div>
  <div class={['pin__dots', isWrong && 'chest-pin-shake']} role="status">
    <span class="sr-only">{pin.length} of {LENGTH} digits entered</span>
    {#each Array.from({ length: LENGTH }) as _, at (at)}
      <span class="pin__dot" data-on={at < pin.length} aria-hidden="true"></span>
    {/each}
  </div>
  <div class="pin__error" role="alert">{#if error}<p class="ui-error">{error}</p>{/if}</div>
  <div class="pin__keys">
    {#each KEYS as key, at (at)}
      {#if key === ''}
        <span></span>
      {:else if key === 'del'}
        <button
          type="button"
          class="sk-key sk-btn-porcelain pin__key"
          aria-label="Delete the last digit"
          disabled={isOff}
          onclick={back}
        >
          <Delete size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      {:else}
        <button
          type="button"
          class="sk-key sk-btn-porcelain pin__key"
          disabled={isOff}
          onclick={() => add(key)}
        >
          {key}
        </button>
      {/if}
    {/each}
  </div>
  {@render children?.()}
</div>
