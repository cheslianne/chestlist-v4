<script>
  import { saveNewPassword } from '../auth.js';
  import { errorMessage } from '../errors.js';
  import { PASSWORD_HINT, newPasswordProblem } from '../password.js';
  import { showToast } from '../state/toast.svelte.js';
  import Dialog from '../ui/Dialog.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';

  /** Opens after the link in a "Forgot password" email. */
  let { open, onclose } = $props();

  let password = $state('');
  let problem = $state(null);
  let failure = $state(null);
  let isBusy = $state(false);

  async function save(event) {
    event.preventDefault();
    failure = null;
    problem = newPasswordProblem(password);
    if (problem) return;
    isBusy = true;
    try {
      await saveNewPassword(password);
      showToast('New password saved. Your other devices are logged out.');
      onclose();
    } catch (error) {
      failure = errorMessage(error);
    } finally {
      isBusy = false;
    }
  }
</script>

<Dialog {open} {onclose} busy={isBusy} title="Choose a new password">
  <form class="ui-form" novalidate onsubmit={save}>
    {#if failure}<ErrorNote>{failure}</ErrorNote>{/if}
    <Field
      label="New password"
      type="password"
      autocomplete="new-password"
      hint={PASSWORD_HINT}
      error={problem}
      bind:value={password}
      data-autofocus
    />
    <KeycapButton type="submit" size="lg" block disabled={isBusy}>
      {isBusy ? 'Saving…' : 'Save password'}
    </KeycapButton>
  </form>
</Dialog>
