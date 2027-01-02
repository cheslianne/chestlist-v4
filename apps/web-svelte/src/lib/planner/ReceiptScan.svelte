<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { sumCentavos } from '@chestlist/domain/money';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { payingAccount } from '../finance/last-account.js';
  import { centavosToInput, formatPHP, typedCentavos } from '../money.js';
  import { peso } from '../state/peso.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** What was read from a receipt, to fix and then log as one expense (ADR-063). */
  let { scan, onlog, onclose } = $props();

  const ROUNDING = 100;

  let nextKey = 0;
  const line = (name = '', price = '') => ({ key: nextKey++, name, price });
  let lines = $state(
    untrack(() => scan.items.map((i) => line(i.name, centavosToInput(i.priceCentavos))))
  );
  let accountId = $state(payingAccount(money.activeAccounts)?.id);

  const bought = $derived(
    lines
      .map((l) => ({ name: l.name.trim(), centavos: typedCentavos(l.price) }))
      .filter((l) => l.name && l.centavos > 0)
  );
  const total = $derived(sumCentavos(bought.map((l) => l.centavos)));
  const isOff = $derived(
    scan.totalCentavos != null && Math.abs(scan.totalCentavos - total) >= ROUNDING
  );
  const date = $derived(scan.date && scan.date <= clock.today ? scan.date : clock.today);

  async function save() {
    if (bought.length === 0) throw new UserSafeError('Add at least one item with a price.');
    if (!accountId) throw new UserSafeError('Add an account first, in Finances.');
    await onlog({
      title: `Groceries${scan.store ? ` at ${scan.store}` : ''}`.slice(0, 120),
      amountCentavos: total,
      accountId,
      date,
      note: bought
        .map((l) => `${l.name} ${formatPHP(l.centavos)}`)
        .join('\n')
        .slice(0, 1000),
    });
  }
</script>

<Sheet
  wide
  title="Check the receipt"
  description="{scan.store ? `${scan.store}, ` : ''}{friendlyDate(
    date,
    'short'
  )}. Fix any line that looks wrong. The photo is not saved."
  submitLabel="Log {peso(total)}"
  canSubmit={bought.length > 0}
  {onclose}
  onsubmit={save}
>
  <ul class="scan">
    {#each lines as item, i (item.key)}
      <li class="scan__line">
        <input
          class="chest-input"
          aria-label="Item {i + 1}"
          maxlength={80}
          autocomplete="off"
          bind:value={item.name}
        />
        <input
          class="chest-input tabular"
          aria-label="Price of item {i + 1}"
          inputmode="decimal"
          autocomplete="off"
          bind:value={item.price}
        />
        <button
          type="button"
          class="ui-icon-button"
          aria-label="Remove {item.name || `item ${i + 1}`}"
          onclick={() => (lines = lines.filter((l) => l.key !== item.key))}
        >
          <X size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </li>
    {/each}
  </ul>
  <div>
    <button type="button" class="ui-link" onclick={() => lines.push(line())}>
      <Plus size={16} strokeWidth={1.75} aria-hidden="true" /> Add a line
    </button>
  </div>
  {#if isOff}
    <p class="at-note" data-tone="alert" role="status">
      The receipt says {peso(scan.totalCentavos)}. Check for a missing or misread line.
    </p>
  {/if}
  <SelectField
    label="Paid from"
    options={money.activeAccounts.map((a) => ({ value: a.id, label: a.nickname || a.name }))}
    bind:value={accountId}
  />
</Sheet>
