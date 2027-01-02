<script>
  import { sumCentavos } from '@chestlist/domain/money';
  import Camera from '@lucide/svelte/icons/camera';
  import X from '@lucide/svelte/icons/x';
  import { slide } from 'svelte/transition';
  import { meals as api } from '../api/planner.js';
  import { UserSafeError } from '../errors.js';
  import { resolveCategory } from '../finance/categories.js';
  import { payingAccount } from '../finance/last-account.js';
  import { isPesoAmount, typedCentavos } from '../money.js';
  import { compressPhoto } from '../photo.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { mealWeek } from '../stores/planner.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import { ms } from '../ui/motion.js';
  import ReceiptScan from './ReceiptScan.svelte';

  let { items } = $props();

  let name = $state('');
  let price = $state('');
  let isBusy = $state(false);
  let photoInput = $state();
  let isReading = $state(false);
  let scan = $state.raw(null);

  const bought = $derived(items.filter((item) => item.bought));
  const total = $derived(sumCentavos(bought.map((item) => item.priceCentavos)));

  async function change(save) {
    if (isBusy) return false;
    isBusy = true;
    const isSaved = await act(save);
    await mealWeek.refresh();
    isBusy = false;
    return isSaved;
  }

  async function add(event) {
    event.preventDefault();
    const isSaved = await change(() => {
      if (!isPesoAmount(price)) throw new UserSafeError('Type the price as a number, like 120.');
      return api.addGrocery(name.trim(), typedCentavos(price));
    });
    if (!isSaved) return;
    name = '';
    price = '';
  }

  const logExpense = (expense) =>
    money.addExpense({
      source: 'manual',
      category: resolveCategory(money.categories, 'groceries'),
      isCategoryChosen: true,
      categoryConfidence: 1,
      ...expense,
    });

  async function logBought() {
    const account = payingAccount(money.activeAccounts);
    // The list empties on success, so the amount is read before it does.
    const amountCentavos = total;
    const isSaved = await change(async () => {
      await logExpense({
        title: `Groceries: ${bought.map((item) => item.name).join(', ')}`.slice(0, 120),
        amountCentavos,
        accountId: account?.id ?? null,
        date: clock.today,
      });
      await api.clearBought();
    });
    if (isSaved) showToast(`Logged ${peso(amountCentavos)} as Groceries.`);
  }

  async function readPhoto(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    isReading = true;
    await act(async () => {
      // Made small and turned into WebP here first. The server reads it and does not keep it.
      const { dataUrl } = await compressPhoto(file);
      scan = await api.scanReceipt(dataUrl);
    });
    isReading = false;
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="groceries-title">
  <div class="sect__head">
    <div class="groceries__title">
      <Medallion icon="cart" size={42} />
      <h2 id="groceries-title" class="font-display sect__title">Grocery list</h2>
    </div>
    <KeycapButton variant="porcelain" disabled={isReading} onclick={() => photoInput.click()}>
      <Camera size={17} strokeWidth={1.75} aria-hidden="true" />
      {isReading ? 'Reading…' : 'Scan a receipt'}
    </KeycapButton>
    <input bind:this={photoInput} type="file" accept="image/*" hidden onchange={readPhoto} />
  </div>
  <form class="sk-well groceries__add" onsubmit={add}>
    <input
      class="chest-input"
      aria-label="Item"
      placeholder="Eggs, 1 tray"
      maxlength={60}
      autocomplete="off"
      bind:value={name}
    />
    <input
      class="chest-input tabular"
      aria-label="Price in pesos, optional"
      placeholder="₱0.00"
      inputmode="decimal"
      autocomplete="off"
      bind:value={price}
    />
    <KeycapButton type="submit" disabled={!name.trim() || isBusy}>Add</KeycapButton>
  </form>
  <ul class="rows">
    {#each items as item (item.id)}
      <li class="row task" transition:slide={{ duration: ms(180) }}>
        <Stamp
          done={item.bought}
          label="Bought: {item.name}"
          onclick={() => change(() => api.updateGrocery(item.id, { bought: !item.bought }))}
        />
        <span class={['row__main', item.bought && 'is-done']}>{item.name}</span>
        {#if item.priceCentavos > 0}
          <span class="row__amount tabular">{peso(item.priceCentavos)}</span>
        {/if}
        <button
          type="button"
          class="ui-icon-button"
          aria-label="Remove {item.name}"
          onclick={() => change(() => api.removeGrocery(item.id))}
        >
          <X size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </li>
    {:else}
      <li class="empty">Add what you need, then stamp it at the store.</li>
    {/each}
  </ul>
  {#if bought.length > 0}
    <div>
      <KeycapButton disabled={isBusy || total === 0} onclick={logBought}>
        {total > 0 ? `Log ${peso(total)} as Groceries` : 'Add prices to log what you bought'}
      </KeycapButton>
    </div>
  {/if}
</section>

{#if scan}
  <ReceiptScan
    {scan}
    onclose={() => (scan = null)}
    onlog={async (expense) => {
      await logExpense(expense);
      showToast(`Logged ${peso(expense.amountCentavos)} as Groceries.`);
    }}
  />
{/if}
