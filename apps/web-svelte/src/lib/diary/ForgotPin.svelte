<script>
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { diary } from '../stores/diary.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { onclose } = $props();

  let password = $state('');
  let pin = $state('');
  let repeat = $state('');
  const pinField = { type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off' };

  async function save() {
    if (!password) throw new UserSafeError('Please enter your account password.');
    if (!/^\d{4}$/.test(pin)) throw new UserSafeError('PIN must be exactly 4 digits.');
    if (pin !== repeat) throw new UserSafeError("The PINs don't match. Try again.");
    await diary.resetPin(password, pin);
    showToast('Your new PIN is set.');
  }
</script>

<Sheet
  title="Set a new PIN"
  description="Your diary entries will be kept safe. We check your account password first."
  submitLabel="Set new PIN"
  onsubmit={save}
  {onclose}
>
  <Field
    label="Account password"
    type="password"
    autocomplete="current-password"
    bind:value={password}
  />
  <div class="ui-pair">
    <Field label="New PIN" {...pinField} bind:value={pin} />
    <Field label="New PIN again" {...pinField} bind:value={repeat} />
  </div>
</Sheet>
