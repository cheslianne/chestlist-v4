<script>
  import BudgetPage from '../lib/finance/BudgetPage.svelte';
  import CravingsPage from '../lib/finance/CravingsPage.svelte';
  import DebtWalletPage from '../lib/finance/DebtWalletPage.svelte';
  import SavingsPage from '../lib/finance/SavingsPage.svelte';
  import { look, toggleDiscrete } from '../lib/state/look.svelte.js';
  import { money } from '../lib/stores/money.svelte.js';
  import Loaded from '../lib/ui/Loaded.svelte';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space, tab } = $props();

  const PAGES = {
    budget: BudgetPage,
    savings: SavingsPage,
    'debt-wallet': DebtWalletPage,
    cravings: CravingsPage,
  };
  const Page = $derived(PAGES[tab]);
</script>

<SpaceHeader {space} {tab} />

<div
  id="space-panel"
  class="space-panel"
  role="tabpanel"
  aria-labelledby="space-panel-tab-{tab}"
  data-tab={tab}
>
  {#if look.discrete}
    <p class="sk-well note-box split">
      <span>Discrete Mode is hiding your amounts.</span>
      <button type="button" class="ui-link" onclick={toggleDiscrete}>Show them</button>
    </p>
  {/if}
  <Loaded
    data={money.status === 'ready'}
    error={money.status === 'failed' ? money.error : null}
    retry={money.retry}
    label="your money"
  >
    <Page />
  </Loaded>
</div>
