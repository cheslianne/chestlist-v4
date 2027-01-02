<script>
  import { sendPasswordReset } from '../auth.js';
  import { errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import Dialog from '../ui/Dialog.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';

  let { open, onclose, email = $bindable('') } = $props();

  let problem = $state(null);
  let failure = $state(null);
  let isBusy = $state(false);

  async function send(event) {
    event.preventDefault();
    failure = null;
    problem = /^\S+@\S+\.\S+$/.test(email.trim()) ? null : 'Please enter a valid email address.';
    if (problem) return;
    isBusy = true;
    try {
      await sendPasswordReset(email);
      showToast('If that email has an account, a reset link is on its way.', { seconds: 8 });
      onclose();
    } catch (error) {
      failure = errorMessage(error);
    } finally {
      isBusy = false;
    }
  }
</script>

<Dialog
  {open}
  {onclose}
  busy={isBusy}
  title="Reset your password"
  description="Enter your email and we’ll send you a reset link."
>
  <form class="ui-form" novalidate onsubmit={send}>
    {#if failure}<ErrorNote>{failure}</ErrorNote>{/if}
    <Field
      label="Email"
      type="email"
      autocomplete="email"
      placeholder="name@example.com"
      error={problem}
      bind:value={email}
      data-autofocus
    />
    <KeycapButton type="submit" size="lg" block disabled={isBusy}>
      {isBusy ? 'Sending…' : 'Send link'}
    </KeycapButton>
  </form>
</Dialog>
