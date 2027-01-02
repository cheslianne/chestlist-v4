<script>
  /** The Chestlist crest: a ceramic disc in a brass ring, with the chest pressed into it. */
  let { size = 46 } = $props();
</script>

<span class="at-crest" style:--crest="{size}px" aria-hidden="true">
  <svg viewBox="0 0 24 24" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path
      d="M4 10V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2z"
      fill="color-mix(in srgb, currentcolor 26%, transparent)"
      stroke="currentcolor"
      stroke-width="1.7"
    />
    <rect
      x="3.4"
      y="10"
      width="17.2"
      height="9.6"
      rx="2"
      fill="color-mix(in srgb, currentcolor 12%, transparent)"
      stroke="currentcolor"
      stroke-width="1.7"
    />
    <circle
      cx="12"
      cy="12.6"
      r="2.3"
      fill="var(--c-brass)"
      stroke="currentcolor"
      stroke-width="1.3"
    />
  </svg>
</span>
