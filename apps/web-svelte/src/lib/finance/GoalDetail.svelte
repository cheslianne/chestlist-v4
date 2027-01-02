<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import AddSavings from './AddSavings.svelte';
  import AlkansyaJar from './AlkansyaJar.svelte';
  import GoalSheet from './GoalSheet.svelte';
  import WithdrawSavings from './WithdrawSavings.svelte';
  import { goalStatus } from './ledger.js';

  let { goal, onback } = $props();

  const status = $derived(goalStatus(goal, peso));
  /** null | 'deposit' | 'withdraw' | 'edit' */
  let dialog = $state(null);
  const close = () => (dialog = null);
</script>

<div>
  <button type="button" class="ui-link" onclick={onback}>
    <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All goals
  </button>
</div>

<div class="at-stack at-stack--pair">
  <section class="sk-card at-card goal-detail" aria-labelledby="goal-title">
    <AlkansyaJar skin={goal.skin} percent={goal.percentage} size={150} />
    <div class="sect">
      <div class="hero-text">
        <h2 id="goal-title" class="font-display goal-detail__title">{goal.title}</h2>
        <p>
          <strong class="figure tabular">{peso(goal.savedCentavos)}</strong>
          <span class="quiet">of {peso(goal.targetCentavos)}</span>
        </p>
      </div>
      <Meter percent={goal.percentage} label="{goal.title} saved" enamel="var(--c-positive)" />
      <p>
        <span class="at-badge" data-tone={status.tone}>{status.text}</span>
      </p>
      <dl class="facts">
        <div>
          <dt>Reach it by</dt>
          <dd>{friendlyDate(goal.deadline)}</dd>
        </div>
        <div>
          <dt>Kept in</dt>
          <dd>{goal.backingAccount}</dd>
        </div>
        {#if !goal.isReached}
          <div>
            <dt>Still to save</dt>
            <dd class="tabular">{peso(goal.remainingCentavos)}</dd>
          </div>
        {/if}
      </dl>
      {#if goal.note}<p class="font-hand goal-detail__note">{goal.note}</p>{/if}
      <div class="sect__tools">
        <KeycapButton variant="save" onclick={() => (dialog = 'deposit')}>Put money in</KeycapButton>
        <KeycapButton
          variant="porcelain"
          disabled={goal.savedCentavos <= 0}
          onclick={() => (dialog = 'withdraw')}
        >
          Take money out
        </KeycapButton>
        <KeycapButton variant="porcelain" onclick={() => (dialog = 'edit')}>Edit</KeycapButton>
      </div>
    </div>
  </section>

  <section class="sk-card at-card sect" aria-labelledby="goal-history-title">
    <h2 id="goal-history-title" class="font-display sect__title">History</h2>
    <ul class="rows">
      {#each goal.movements as move (move.id)}
        <li class="row">
          <span class="row__main">
            <strong>{move.amountCentavos < 0 ? 'Taken out' : 'Put in'}</strong>
            <span class="row__sub">{friendlyDate(move.date, 'short')}, {move.account}</span>
          </span>
          <span class={['row__amount tabular', move.amountCentavos > 0 && 'is-good']}>
            {move.amountCentavos > 0 ? '+' : ''}{peso(move.amountCentavos)}
          </span>
        </li>
      {:else}
        <li class="empty">Nothing in yet. Even ₱20 starts it.</li>
      {/each}
    </ul>
    <div>
      <ConfirmButton
        title="Delete {goal.title}?"
        description="The goal and its history are deleted. The money stays in your accounts as it is."
        confirmLabel="Delete goal"
        onconfirm={async () => {
          const { id } = goal;
          onback();
          await money.removeGoal(id);
          showToast('Savings goal deleted.');
        }}
      >
        Delete this goal
      </ConfirmButton>
    </div>
  </section>
</div>

{#if dialog === 'deposit'}
  <AddSavings {goal} onclose={close} />
{:else if dialog === 'withdraw'}
  <WithdrawSavings {goal} onclose={close} />
{:else if dialog === 'edit'}
  <GoalSheet {goal} onclose={close} />
{/if}
