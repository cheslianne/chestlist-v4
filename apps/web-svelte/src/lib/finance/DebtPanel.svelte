<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { getChannelDisplayLabel } from '@chestlist/domain/debtChannels';
  import { sumCentavos } from '@chestlist/domain/money';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { money } from '../stores/money.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import ConfirmDialog from '../ui/ConfirmDialog.svelte';
  import CountUp from '../ui/CountUp.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import DebtCups from './DebtCups.svelte';
  import DebtSheet from './DebtSheet.svelte';
  import PayDebt from './PayDebt.svelte';
  import { dueLabel } from './ledger.js';

  const debts = $derived(money.activeDebts);
  const archived = $derived(money.debts.filter((d) => d.isArchived));
  const unpaid = $derived(debts.filter((d) => d.remainingCentavos > 0));
  const left = $derived(sumCentavos(debts.map((d) => d.remainingCentavos)));
  const total = $derived(sumCentavos(debts.map((d) => d.totalCentavos)));
  const paid = $derived(sumCentavos(debts.map((d) => d.paidCentavos)));
  const lastDue = $derived(unpaid.map((d) => d.dueDate).toSorted().at(-1));

  let filter = $state('');
  const payments = $derived(
    money.debts
      .filter((d) => !filter || d.id === filter)
      .flatMap((d) => d.payments)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  );

  /** null, 'new', or the debt being changed */
  let editing = $state(null);
  let payingId = $state(null);
  const paying = $derived(money.debts.find((d) => d.id === payingId));
  let settled = $state(null);
  let isArchiving = $state(false);

  function afterPayment(result) {
    if (result.isSettled) settled = result;
    else showToast('Payment logged.');
  }

  async function archiveSettled() {
    isArchiving = true;
    await act(() => money.archiveDebt(money.debts.find((d) => d.id === settled.id)));
    isArchiving = false;
    settled = null;
  }

  const tone = (debt) =>
    debt.status === 'paid' ? 'good' : debt.daysLeft <= 3 ? 'alert' : undefined;
</script>

{#if debts.length > 0}
  <section class="sk-card at-card sect" aria-label="All debts">
    <div class="past-banner">
      <div class="hero-text">
        <p class="quiet">Left to pay</p>
        <strong class="figure figure--hero tabular"><CountUp centavos={left} /></strong>
        <p>
          {#if unpaid.length > 0}
            Next is {unpaid[0].title}, {dueLabel(unpaid[0]).toLowerCase()}. Debt-free by {friendlyDate(
              lastDue
            )} if each one is paid on time.
          {:else}
            Everything here is paid. Well done.
          {/if}
        </p>
      </div>
      <KeycapButton variant="porcelain" onclick={() => (editing = 'new')}>
        <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add debt
      </KeycapButton>
    </div>
    <Meter percent={total ? (paid / total) * 100 : 0} label="All debts paid" />
    <p class="quiet tabular">{peso(paid)} paid of {peso(total)}</p>
  </section>
{:else}
  <section class="sk-card at-card empty-jar">
    <p>No debts here. Add one to see what is left and when it is due.</p>
    <KeycapButton onclick={() => (editing = 'new')}>Add debt</KeycapButton>
  </section>
{/if}

<div class="at-stack at-stack--pair">
  {#if debts.length > 0}
    <section class="sect" aria-labelledby="debts-title">
      <h2 id="debts-title" class="font-display sect__title">Debts</h2>
      <ul class="sect">
        {#each debts as debt (debt.id)}
          <li class="sk-card at-card debt">
            <div class="split debt__head">
              <h3 class="font-display">{debt.title}</h3>
              <span class="at-badge" data-tone={tone(debt)}>{dueLabel(debt)}</span>
            </div>
            <p class="split">
              <strong class="debt__left tabular">{peso(debt.remainingCentavos)}</strong>
              <span class="quiet tabular">left of {peso(debt.totalCentavos)}</span>
            </p>
            <Meter
              percent={(debt.paidCentavos / debt.totalCentavos) * 100}
              label="{debt.title} paid"
            />
            <DebtCups {debt} />
            {#if debt.notes}<p class="quiet">{debt.notes}</p>{/if}
            <div class="debt__buttons">
              {#if debt.remainingCentavos > 0}
                <KeycapButton onclick={() => (payingId = debt.id)}>
                  Log payment <span class="sr-only">for {debt.title}</span>
                </KeycapButton>
              {:else}
                <KeycapButton
                  variant="porcelain"
                  aria-label="Archive {debt.title}"
                  onclick={() => act(() => money.archiveDebt(debt))}
                >
                  Archive
                </KeycapButton>
              {/if}
              <span class="row__end">
                <button
                  type="button"
                  class="ui-icon-button"
                  aria-label="Edit {debt.title}"
                  onclick={() => (editing = debt)}
                >
                  <Pencil size={17} strokeWidth={1.75} aria-hidden="true" />
                </button>
                {@render remove(debt)}
              </span>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <div class="at-stack">
    {#if money.debts.some((d) => d.payments.length > 0)}
      <section class="sk-card at-card sect" aria-labelledby="payments-title">
        <div class="sect__head">
          <h2 id="payments-title" class="font-display sect__title">Payments</h2>
          {#if money.debts.length > 1}
            <label>
              <span class="sr-only">Show payments for</span>
              <select class="chest-input" bind:value={filter}>
                <option value="">All debts</option>
                {#each money.debts as debt (debt.id)}
                  <option value={debt.id}>{debt.title}</option>
                {/each}
              </select>
            </label>
          {/if}
        </div>
        <ul class="rows">
          {#each payments as payment (payment.id)}
            <li class="row">
              <span class="row__main">
                <strong>{payment.debtTitle}</strong>
                <span class="row__sub">
                  {friendlyDate(payment.date, 'short')}, {payment.account ||
                    getChannelDisplayLabel(payment.channel)}
                </span>
              </span>
              <span class="row__amount tabular">{peso(payment.amountCentavos)}</span>
              <ConfirmButton
                label="Delete the {friendlyDate(payment.date, 'short')} payment"
                title="Delete this payment?"
                description="{payment.debtTitle} goes back up by {peso(
                  payment.amountCentavos
                )}{payment.transactionId ? `, and the money returns to ${payment.account}` : ''}."
                onconfirm={() => money.removePayment(payment)}
              />
            </li>
          {:else}
            <li class="empty">No payments for this one yet.</li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if archived.length > 0}
      <section class="sk-card at-card sect" aria-labelledby="archived-title">
        <h2 id="archived-title" class="font-display sect__title">Put away</h2>
        <ul class="rows">
          {#each archived as debt (debt.id)}
            <li class="row">
              <span class="row__main">
                <strong>{debt.title}</strong>
                <span class="row__sub tabular">
                  {peso(debt.paidCentavos)} of {peso(debt.totalCentavos)} paid
                </span>
              </span>
              <button
                type="button"
                class="ui-link"
                onclick={() => act(() => money.restoreDebt(debt))}
              >
                Bring back
              </button>
              {@render remove(debt)}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
</div>

{#snippet remove(debt)}
  <ConfirmButton
    label="Delete {debt.title}"
    title="Delete {debt.title}?"
    description="The debt and its payment list are deleted. Money already paid stays out of your accounts."
    confirmLabel="Delete debt"
    onconfirm={() => money.removeDebt(debt)}
  />
{/snippet}

{#if editing}
  <DebtSheet debt={editing === 'new' ? null : editing} onclose={() => (editing = null)} />
{/if}
{#if paying}
  <PayDebt debt={paying} onclose={() => (payingId = null)} onsettled={afterPayment} />
{/if}
<ConfirmDialog
  open={settled !== null}
  onclose={() => (settled = null)}
  onconfirm={archiveSettled}
  busy={isArchiving}
  tone="default"
  title="{settled?.title ?? 'It'} is fully paid"
  description="That one is done. Put it away, or keep it in the list."
  confirmLabel="Put it away"
  cancelLabel="Keep it"
  busyLabel="Putting away…"
/>
