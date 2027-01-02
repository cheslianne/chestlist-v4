<script>
  import { money } from '../stores/money.svelte.js';
  import Segmented from '../ui/Segmented.svelte';
  import DebtPanel from './DebtPanel.svelte';
  import WalletPanel from './WalletPanel.svelte';

  let view = $state(money.activeDebts.some((d) => d.daysLeft <= 3) ? 'debts' : 'wallet');
  const items = $derived([
    { value: 'wallet', label: `Accounts (${money.activeAccounts.length})` },
    { value: 'debts', label: `Debts (${money.activeDebts.length})` },
  ]);
</script>

<Segmented label="Accounts or debts" {items} value={view} onchange={(next) => (view = next)} />
{#if view === 'wallet'}<WalletPanel />{:else}<DebtPanel />{/if}
