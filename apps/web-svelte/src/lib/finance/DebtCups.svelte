<script>
  import { peso } from '../state/peso.js';
  import { installmentCups } from './ledger.js';

  /** One cup per payment: full ones are paid, empty ones are still to go (ADR-052). */
  let { debt } = $props();

  const cups = $derived(installmentCups(debt));
  const text = $derived.by(() => {
    if (debt.remainingCentavos <= 0) return 'All paid';
    if (cups.isExact) return `${cups.filled} of ${cups.total} installments, ${peso(cups.each)} each`;
    if (cups.filled === 0) return 'No payments yet';
    return `${cups.filled} paid, about ${cups.total - cups.filled} more at ${peso(cups.each)}`;
  });
</script>

<div class="cups">
  <div class="cups__row" aria-hidden="true">
    {#each { length: cups.shown }, i (i)}
      <svg viewBox="0 0 24 30" width="20" height="25" data-full={i < cups.filled}>
        <path d="M4 7h16l-2 19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
        <rect x="3" y="4" width="18" height="4" rx="2" />
      </svg>
    {/each}
  </div>
  <p class="quiet">{text}</p>
</div>
