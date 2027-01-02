<script>
  import { parseBankOrWalletMessagePure } from '@chestlist/domain/smsParser';
  import { errorMessage } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { showToast } from '../state/toast.svelte.js';
  import { suggestCategory } from '../api/categorize.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { payingAccount } from './last-account.js';
  import AmountField from '../ui/AmountField.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import { resolveCategory } from './categories.js';

  /** Reads one bank or e-wallet message on this device, then asks before saving anything. */
  let { onclose } = $props();

  let text = $state('');
  let found = $state(null);
  let direction = $state('debit');
  let name = $state('');
  let amount = $state('');
  let accountId = $state('');
  let categoryId = $state('');
  let isBusy = $state(false);
  let error = $state(null);

  async function read() {
    error = null;
    found = null;
    const { parsed, error: problem } = parseBankOrWalletMessagePure({
      rawMessage: text,
      accounts: money.activeAccounts,
      knownReferences: money.references,
      suggestCategory: () => 'Others',
    });
    if (!parsed) {
      error = problem ?? 'No transaction found in this message.';
      return;
    }
    found = parsed;
    direction = parsed.direction;
    name = parsed.merchant;
    amount = centavosToInput(parsed.amountCentavos);
    accountId = (
      money.activeAccounts.find(
        (a) => a.id === parsed.suggestedAccountId || a.name === parsed.suggestedAccountName
      ) ?? payingAccount(money.activeAccounts)
    )?.id;
    categoryId = resolveCategory(money.categories, 'others').id;
    // Only the shop's name is sent for a suggestion, never the message.
    const suggested = await suggestCategory({
      description: parsed.merchant,
      amountCentavos: parsed.amountCentavos,
      categories: money.categories,
      expenses: money.expenses,
      rules: money.rules,
      useSubcategories: false,
    }).catch(() => null);
    if (suggested && found === parsed) categoryId = suggested.category.id;
  }

  async function save(close) {
    const amountCentavos = typedCentavos(amount);
    error = null;
    if (amountCentavos <= 0) error = 'Enter an amount greater than ₱0.';
    else if (!accountId) error = 'Add an account first.';
    if (error || isBusy) return;
    isBusy = true;
    try {
      const shared = {
        amountCentavos,
        accountId,
        reference: found.referenceNumber,
        date: clock.today,
      };
      if (direction === 'debit') {
        await money.addExpense({
          ...shared,
          title: name.trim() || found.merchant,
          category: money.categories.find((c) => c.id === categoryId),
          source: 'sms_paste',
          isCategoryChosen: true,
        });
        showToast('Added as an expense.');
      } else {
        await money.addDeposit({ ...shared, from: name.trim() || found.merchant });
        showToast('Added as a deposit.');
      }
      close();
    } catch (problem) {
      error = errorMessage(problem);
    } finally {
      isBusy = false;
    }
  }
</script>

<Sheet
  title="Paste a message"
  description="It is read on this device only. Codes and OTPs are removed."
  {onclose}
>
  {#snippet children(close)}
    <div class="ui-form">
      <TextArea
        label="Bank or e-wallet message"
        rows={4}
        placeholder="You have paid PHP 150.00 of GCash to Jollibee. Ref. No. 102938491."
        data-autofocus
        bind:value={text}
      />
      <div>
        <KeycapButton
          variant={found ? 'porcelain' : 'primary'}
          disabled={!text.trim()}
          onclick={read}
        >
          Read message
        </KeycapButton>
      </div>
      {#if found?.isDuplicate}
        <p class="sk-well note-box" role="status">
          This one was already added{found.referenceNumber ? ` (Ref. ${found.referenceNumber})` : ''}.
        </p>
      {:else if found}
        <Segmented
          block
          label="Kind"
          items={[
            { value: 'debit', label: 'Money out' },
            { value: 'credit', label: 'Money in' },
          ]}
          value={direction}
          onchange={(next) => (direction = next)}
        />
        <Field
          label={direction === 'debit' ? 'Paid to' : 'From'}
          maxlength={120}
          bind:value={name}
        />
        <div class="ui-pair">
          <AmountField label="Amount" bind:value={amount} />
          <SelectField
            label="Account"
            options={money.activeAccounts.map((a) => ({
              value: a.id,
              label: a.nickname || a.name,
            }))}
            bind:value={accountId}
          />
        </div>
        {#if direction === 'debit'}
          <SelectField
            label="Category"
            options={money.activeCategories.map((c) => ({ value: c.id, label: c.label }))}
            bind:value={categoryId}
          />
        {/if}
        <p class="quiet">Nothing is saved until you press the button below.</p>
        <KeycapButton block disabled={isBusy} onclick={() => save(close)}>
          {isBusy ? 'Saving…' : direction === 'debit' ? 'Add as expense' : 'Add as deposit'}
        </KeycapButton>
      {/if}
      {#if error}<ErrorNote>{error}</ErrorNote>{/if}
    </div>
  {/snippet}
</Sheet>
