<script>
  import { UserSafeError } from '../errors.js';
  import { isPesoAmount, typedCentavos } from '../money.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import AmountField from '../ui/AmountField.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { ACCOUNT_TYPES } from './ledger.js';

  let { onclose } = $props();

  // Card and ink, each pair 4.5:1 or better
  const COLORS = [
    ['Rose', '#F7DFE2', '#531D28'],
    ['Sky', '#D9E8FA', '#153C66'],
    ['Mint', '#D9F3E5', '#134D31'],
    ['Seafoam', '#D6EFEA', '#134B42'],
    ['Peach', '#FCE3D0', '#5C3110'],
    ['Lavender', '#EAE3F7', '#3D275E'],
    ['Butter', '#FEF3CF', '#5A450F'],
    ['Linen', '#EFECE6', '#423C35'],
  ];

  let name = $state('');
  let nickname = $state('');
  let type = $state('ewallet');
  let last4 = $state('');
  let balance = $state('');
  let color = $state(COLORS[0]);

  async function save() {
    if (!name.trim()) throw new UserSafeError('Give the account a name, like GCash or BPI.');
    if (money.accounts.some((a) => a.name.toLowerCase() === name.trim().toLowerCase())) {
      throw new UserSafeError('You already have an account with that name.');
    }
    if (last4 && !/^\d{4}$/.test(last4)) throw new UserSafeError('Use only the last 4 digits.');
    if (!isPesoAmount(balance)) throw new UserSafeError('Type the balance as a number, like 500.');
    await money.addAccount({
      name: name.trim(),
      type,
      openingBalanceCentavos: typedCentavos(balance),
      cardColor: color[1],
      textColor: color[2],
      ...(nickname.trim() && { nickname: nickname.trim() }),
      ...(last4 && { last4 }),
    });
    showToast('Account added.');
  }
</script>

<Sheet
  title="Add an account"
  description="A bank, e-wallet or cash stash. Never your PIN, OTP or full card number."
  submitLabel="Add account"
  {onclose}
  onsubmit={save}
>
  <div class="ui-pair">
    <Field
      label="Name"
      placeholder="GCash, BPI, Baon jar"
      maxlength={60}
      data-autofocus
      bind:value={name}
    />
    <SelectField label="Kind" options={ACCOUNT_TYPES} bind:value={type} />
  </div>
  <AmountField label="Balance right now" bind:value={balance} />
  <div class="ui-pair">
    <Field label="Nickname (optional)" maxlength={40} bind:value={nickname} />
    <Field
      label="Last 4 digits (optional)"
      inputmode="numeric"
      maxlength={4}
      autocomplete="off"
      bind:value={last4}
    />
  </div>
  <fieldset>
    <legend>Card color</legend>
    <div class="swatches">
      {#each COLORS as choice (choice[0])}
        <button
          type="button"
          class="swatch"
          aria-pressed={color[0] === choice[0]}
          aria-label={choice[0]}
          onclick={() => (color = choice)}
        >
          <span class="swatch__color" style:background-color={choice[1]}></span>
        </button>
      {/each}
    </div>
  </fieldset>
</Sheet>
