<script>
  import { addCalendarDays } from '@chestlist/domain/dates';
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { centavosToInput, typedCentavos } from '../money.js';
  import { showToast } from '../state/toast.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import AlkansyaJar from './AlkansyaJar.svelte';

  /** Starts a savings goal, or changes one. */
  let { goal = null, onclose } = $props();

  const SKINS = [
    { value: 'glass jar', label: 'Glass jar' },
    { value: 'bamboo', label: 'Bamboo' },
    { value: 'piggy bank', label: 'Piggy' },
  ];

  const before = untrack(() => goal);
  let title = $state(before?.title ?? '');
  let target = $state(centavosToInput(before?.targetCentavos));
  let deadline = $state(before?.deadline ?? '');
  let account = $state(before?.backingAccount ?? money.activeAccounts[0]?.name ?? '');
  let skin = $state(before?.skin ?? 'glass jar');
  let note = $state('');

  const accounts = $derived(
    [...new Set([before?.backingAccount, ...money.activeAccounts.map((a) => a.name)])]
      .filter(Boolean)
      .map((name) => ({ value: name, label: name }))
  );

  async function save() {
    const targetCentavos = typedCentavos(target);
    if (!title.trim()) throw new UserSafeError('Give your goal a name.');
    if (targetCentavos <= 0) throw new UserSafeError('Enter a target greater than ₱0.');
    if (!deadline) throw new UserSafeError('Pick a date to reach it by.');
    if (deadline <= clock.today && deadline !== before?.deadline) {
      throw new UserSafeError('Pick a date after today.');
    }
    if (!account) throw new UserSafeError('Add an account first, under Debt & Wallet.');
    const fields = { title: title.trim(), targetCentavos, deadline, backingAccount: account };
    if (before) {
      await money.editGoal(before.id, { ...fields, skin });
      showToast('Savings goal updated.');
    } else {
      await money.addGoal({
        ...fields,
        startDate: clock.today,
        containerSkin: skin,
        emoji: skin === 'piggy bank' ? '🐷' : '✨',
        ...(note.trim() && { note: note.trim() }),
      });
      showToast('New savings goal created.');
    }
  }
</script>

<Sheet
  title={before ? 'Edit goal' : 'New savings goal'}
  submitLabel={before ? 'Save changes' : 'Create goal'}
  {onclose}
  onsubmit={save}
>
  <Field label="What are you saving for?" maxlength={80} data-autofocus bind:value={title} />
  <div class="ui-pair">
    <AmountField label="Target" bind:value={target} />
    <Field
      label="Reach it by"
      type="date"
      min={addCalendarDays(clock.today, 1)}
      bind:value={deadline}
    />
  </div>
  <SelectField label="Where the money is kept" options={accounts} bind:value={account} />
  <fieldset>
    <legend>Alkansya</legend>
    <div class="skins">
      {#each SKINS as option (option.value)}
        <button
          type="button"
          class="skin"
          aria-pressed={skin === option.value}
          onclick={() => (skin = option.value)}
        >
          <AlkansyaJar skin={option.value} percent={35} size={58} />
          {option.label}
        </button>
      {/each}
    </div>
  </fieldset>
  {#if !before}<Field label="Note (optional)" maxlength={280} bind:value={note} />{/if}
</Sheet>
