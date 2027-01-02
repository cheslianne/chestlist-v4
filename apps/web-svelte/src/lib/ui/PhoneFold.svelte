<script>
  import ChevronDown from '@lucide/svelte/icons/chevron-down';

  /** Folds its content on phones. Wider screens always show it and hide the button (ADR-086). */
  let { label, children } = $props();

  const uid = $props.id();
  let isOpen = $state(false);
</script>

<div class="phone-fold" data-open={isOpen}>
  <button
    type="button"
    class="sk-key sk-btn-porcelain phone-fold__button"
    aria-expanded={isOpen}
    aria-controls={uid}
    onclick={() => (isOpen = !isOpen)}
  >
    {label}
    <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" />
  </button>
  <div id={uid} class="phone-fold__content">{@render children()}</div>
</div>
