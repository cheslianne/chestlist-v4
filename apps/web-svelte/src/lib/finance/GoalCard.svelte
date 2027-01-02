<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { peso } from '../state/peso.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import AlkansyaJar from './AlkansyaJar.svelte';
  import { goalStatus } from './ledger.js';

  /** One goal on its shelf. */
  let { goal, onopen, ondeposit } = $props();
  const status = $derived(goalStatus(goal, peso));
</script>

<li class="sk-card at-card goal-card">
  <div class="goal-card__shelf">
    <AlkansyaJar skin={goal.skin} percent={goal.percentage} size={104} />
    <div class="sk-shelf"></div>
  </div>
  <h3 class="font-display goal-card__title">{goal.title}</h3>
  <p class="split">
    <strong class="tabular">{peso(goal.savedCentavos)}</strong>
    <span class="quiet tabular">of {peso(goal.targetCentavos)}</span>
  </p>
  <Meter percent={goal.percentage} label="{goal.title} saved" enamel="var(--c-positive)" />
  <p class={['quiet', status.tone === 'alert' && 'is-alert', status.tone === 'good' && 'is-good']}>
    {status.text}{goal.isReached ? '' : `, by ${friendlyDate(goal.deadline, 'short')}`}
  </p>
  <div class="goal-card__buttons">
    <KeycapButton variant="save" aria-label="Deposit to {goal.title}" onclick={ondeposit}>
      Deposit
    </KeycapButton>
    <KeycapButton variant="porcelain" aria-label="Details of {goal.title}" onclick={onopen}>
      Details
    </KeycapButton>
  </div>
</li>
