<script>
  import Minus from '@lucide/svelte/icons/minus';
  import Plus from '@lucide/svelte/icons/plus';

  /** A ceramic glass that fills by the cup. The surface ripples once when a cup is added (ADR-082). */
  let { cups, target, onchange } = $props();

  const MAX_CUPS = 40;
  const TOP = 14;
  const BOTTOM = 150;
  const GLASS = 'M14 12 L106 12 L96 150 Q95 156 89 156 L31 156 Q25 156 24 150 Z';
  const WAVE = 'Q-90 0 -60 6 T0 6 T60 6 T120 6 T180 6 T240 6 V180 H-120 Z';

  const uid = $props.id();
  const goal = $derived(Math.max(1, target));
  const level = $derived(Math.min(1, cups / goal));
  const surface = $derived(BOTTOM - (BOTTOM - TOP) * level);
  const marks = $derived(
    Array.from({ length: goal - 1 }, (_, i) => BOTTOM - ((BOTTOM - TOP) * (i + 1)) / goal)
  );
  let ripples = $state(0);

  function add() {
    ripples += 1;
    onchange(Math.min(MAX_CUPS, cups + 1));
  }
</script>

<div class="water">
  <svg viewBox="0 0 120 164" class="water__glass" aria-hidden="true">
    <clipPath id="{uid}-glass"><path d={GLASS} /></clipPath>
    <path class="water__body" d={GLASS} />
    <g clip-path="url(#{uid}-glass)">
      {#if level > 0}
        <g class="water__level" style:transform="translateY({surface}px)">
          <path class="water__back" d="M-120 6 {WAVE}" />
          {#key ripples}
            <path class={['water__front', ripples > 0 && 'water__front--ripple']} d="M-120 8 {WAVE}" />
          {/key}
        </g>
      {/if}
      {#each marks as y (y)}<line class="water__mark" x1="88" x2="96" y1={y} y2={y} />{/each}
    </g>
    <path class="water__shine" d="M30 24 L26 132" />
    <ellipse class="water__rim" cx="60" cy="13" rx="48" ry="6.5" />
    <ellipse class="water__lip" cx="60" cy="14.5" rx="48" ry="6.5" />
  </svg>
  <div class="water__side">
    <p class="water__count tabular" role="status">
      <strong>{cups}</strong> of {goal} cups
      <span class="quiet">{cups >= goal ? 'Goal reached' : `${goal - cups} more to go`}</span>
    </p>
    <div class="water__buttons">
      <button type="button" class="sk-btn sk-key water__add" onclick={add}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        Add a cup
      </button>
      <button
        type="button"
        class="ui-icon-button ui-icon-button--raised"
        aria-label="Remove one cup"
        disabled={cups === 0}
        onclick={() => onchange(cups - 1)}
      >
        <Minus size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  </div>
</div>
