<script>
  /** A pill bar on a faint track (ADR-087). `percent` may pass 100; the bar stops at full. */
  let { percent, label, enamel = 'var(--c-primary)', text } = $props();
  const shown = $derived(Math.min(100, Math.max(0, percent)));
</script>

<div
  class="chest-meter"
  role="progressbar"
  aria-label={label}
  aria-valuenow={Math.round(shown)}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuetext={text}
>
  {#if shown > 0}
    <div
      class="chest-meter__fill sk-enamel chest-fill-in"
      style:--enamel={enamel}
      style:inline-size="{shown}%"
    ></div>
  {/if}
</div>
