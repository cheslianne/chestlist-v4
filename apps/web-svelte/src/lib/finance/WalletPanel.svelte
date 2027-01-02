<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import Plus from '@lucide/svelte/icons/plus';
  import { flip } from 'svelte/animate';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { money } from '../stores/money.svelte.js';
  import CountUp from '../ui/CountUp.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import { ms } from '../ui/motion.js';
  import AddAccount from './AddAccount.svelte';
  import PasteMessage from './PasteMessage.svelte';
  import UpdateBalance from './UpdateBalance.svelte';
  import { accountTypeLabel, transactionLabel } from './ledger.js';

  const RECENT = 6;

  let pickedId = $state(null);
  let layout = $state('stacked');
  /** null | 'account' | 'paste' | 'balance' */
  let dialog = $state(null);
  const close = () => (dialog = null);

  const accounts = $derived(money.activeAccounts);
  const picked = $derived(accounts.find((a) => a.id === pickedId) ?? accounts[0]);
  /** The picked card is in front, whole. The others show their top edge above it. */
  const cards = $derived(
    layout === 'stacked' ? [...accounts.filter((a) => a !== picked), picked] : accounts
  );
  const kept = $derived(money.goals.filter((g) => g.backingAccount === picked?.name));
  const movable = $derived(money.goals.filter((g) => g.backingAccount !== picked?.name));

  const keepHere = (goalId) =>
    act(async () => {
      await money.editGoal(goalId, { backingAccount: picked.name });
      showToast(`Now kept in ${picked.nickname || picked.name}.`);
    });
</script>

{#if accounts.length === 0}
  <section class="sk-card at-card empty-jar">
    <p>
      Add your bank, GCash, Maya or cash stash yourself. Chestlist never asks for a bank login or
      an OTP.
    </p>
    <KeycapButton onclick={() => (dialog = 'account')}>Add account</KeycapButton>
  </section>
{:else}
  <section class="sk-card at-card past-banner" aria-label="All accounts">
    <div class="hero-text">
      <p class="quiet">
        In {accounts.length === 1 ? 'your account' : `all ${accounts.length} accounts`}
      </p>
      <strong class="figure figure--hero tabular">
        <CountUp centavos={money.totalBalanceCentavos} />
      </strong>
    </div>
    <div class="sect__tools">
      <KeycapButton variant="porcelain" onclick={() => (dialog = 'paste')}>
        Paste a message
      </KeycapButton>
      <KeycapButton variant="porcelain" onclick={() => (dialog = 'account')}>
        <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add account
      </KeycapButton>
    </div>
  </section>

  <div class="at-stack at-stack--pair">
    <section class="sect" aria-labelledby="cards-title">
      <div class="sect__head">
        <h2 id="cards-title" class="font-display sect__title">Accounts</h2>
        {#if accounts.length > 1}
          <Segmented
            label="How the cards lie"
            items={[
              { value: 'stacked', label: 'Stacked' },
              { value: 'spread', label: 'Spread out' },
            ]}
            value={layout}
            onchange={(next) => (layout = next)}
          />
        {/if}
      </div>
      <ul class="cards" data-layout={layout}>
        {#each cards as account (account.id)}
          <li animate:flip={{ duration: ms(300) }}>
            <button
              type="button"
              class="sk-wallet-card bank-card"
              style:--leather={account.color}
              style:--ink={account.textColor}
              aria-pressed={account === picked}
              onclick={() => (pickedId = account.id)}
            >
              <span class="bank-card__top">
                <strong>{account.nickname || account.name}</strong>
                <strong class="tabular">{peso(account.balanceCentavos)}</strong>
              </span>
              <span class="bank-card__chip" aria-hidden="true"></span>
              <span class="bank-card__foot">
                <span>{accountTypeLabel(account.type)}</span>
                {#if account.last4}
                  <span class="tabular">
                    <span aria-hidden="true">••••</span>
                    <span class="sr-only">ending in</span>
                    {account.last4}
                  </span>
                {/if}
                {#if account.isStale}<span class="bank-card__check">Check balance</span>{/if}
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>

    <section class="sk-card at-card sect" aria-labelledby="account-title">
      <div class="sect__head">
        <div>
          <h2 id="account-title" class="font-display sect__title">
            {picked.nickname || picked.name}
          </h2>
          <p class="quiet">Checked {friendlyDate(picked.checkedOn, 'short')}</p>
        </div>
        <KeycapButton
          variant={picked.isStale ? 'primary' : 'porcelain'}
          onclick={() => (dialog = 'balance')}
        >
          Update balance
        </KeycapButton>
      </div>
      <ul class="rows">
        {#each picked.entries.slice(0, RECENT) as entry (entry.id)}
          <li class="row">
            <span class="row__main">
              <strong>{entry.description || 'No description'}</strong>
              <span class="row__sub">
                {friendlyDate(entry.date, 'short')}, {transactionLabel(entry.type)}
              </span>
            </span>
            <span class={['row__amount tabular', entry.direction === 'inflow' && 'is-good']}>
              {entry.direction === 'inflow' ? '+' : '-'}{peso(entry.amountCentavos)}
            </span>
          </li>
        {:else}
          <li class="empty">Nothing has moved here yet.</li>
        {/each}
      </ul>
      <div class="sect">
        <h3 class="list-title">Savings goals kept here</h3>
        {#if kept.length > 0}
          <ul class="rows">
            {#each kept as goal (goal.id)}
              <li class="split kept-goal">
                <span>{goal.title}</span>
                <strong class="tabular">{peso(goal.savedCentavos)}</strong>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="quiet">None yet.</p>
        {/if}
        {#if movable.length > 0}
          <label class="ui-field">
            <span class="sr-only">Keep another goal here</span>
            <select
              class="chest-input"
              value=""
              onchange={(event) => {
                const { value } = event.currentTarget;
                event.currentTarget.value = '';
                if (value) void keepHere(value);
              }}
            >
              <option value="">Keep another goal here</option>
              {#each movable as goal (goal.id)}<option value={goal.id}>{goal.title}</option>{/each}
            </select>
          </label>
        {/if}
      </div>
    </section>
  </div>
{/if}

{#if dialog === 'account'}
  <AddAccount onclose={close} />
{:else if dialog === 'paste'}
  <PasteMessage onclose={close} />
{:else if dialog === 'balance'}
  <UpdateBalance account={picked} onclose={close} />
{/if}
