<script>
  import { SIGNUPS_OPEN, lockoutSeconds, logIn } from '../lib/auth.js';
  import { errorMessage } from '../lib/errors.js';
  import ForgotPasswordDialog from '../lib/front-door/ForgotPasswordDialog.svelte';
  import FrontDoorFolio from '../lib/front-door/FrontDoorFolio.svelte';
  import OAuthButtons from '../lib/front-door/OAuthButtons.svelte';
  import { follow } from '../lib/state/router.svelte.js';
  import ErrorNote from '../lib/ui/ErrorNote.svelte';
  import Field from '../lib/ui/Field.svelte';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';

  let { isLinkExpired = false } = $props();

  let email = $state('');
  let password = $state('');
  let keepSignedIn = $state(false);
  let failure = $state(
    // svelte-ignore state_referenced_locally
    isLinkExpired ? 'That email link has expired. Press “Forgot password?” to get a new one.' : null
  );
  let isBusy = $state(false);
  let isForgotOpen = $state(false);
  let wait = $state(lockoutSeconds());

  $effect(() => {
    const timer = setInterval(() => (wait = lockoutSeconds()), 1000);
    return () => clearInterval(timer);
  });

  async function submit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      failure = 'Please enter both email and password.';
      return;
    }
    failure = null;
    isBusy = true;
    try {
      // The session listener opens the app once Supabase confirms the login.
      await logIn({ email, password, keepSignedIn });
    } catch (error) {
      failure = errorMessage(error);
      wait = lockoutSeconds();
      isBusy = false;
    }
  }
</script>

<FrontDoorFolio title="Open your chest">
  <h1 class="font-display door__heading">Log in</h1>

  <form class={['ui-form', failure && 'chest-pin-shake']} novalidate onsubmit={submit}>
    {#if wait > 0}
      <ErrorNote>Too many failed attempts. You can try again in a minute.</ErrorNote>
      <p class="door__wait" aria-hidden="true">
        <span class="tabular">{wait}</span> seconds left
      </p>
    {:else if failure}
      <ErrorNote>{failure}</ErrorNote>
    {/if}

    <Field
      label="Email"
      type="email"
      autocomplete="email"
      placeholder="name@example.com"
      disabled={wait > 0}
      bind:value={email}
    />
    <Field
      label="Password"
      type="password"
      autocomplete="current-password"
      disabled={wait > 0}
      bind:value={password}
    >
      {#snippet aside()}
        <button type="button" class="ui-link" onclick={() => (isForgotOpen = true)}>
          Forgot password?
        </button>
      {/snippet}
    </Field>

    <label class="ui-check">
      <input type="checkbox" bind:checked={keepSignedIn} />
      Keep me signed in on this device
    </label>

    <KeycapButton type="submit" size="lg" block disabled={isBusy || wait > 0}>
      {isBusy ? 'Logging in…' : 'Log in'}
    </KeycapButton>
  </form>

  <OAuthButtons
    {keepSignedIn}
    disabled={isBusy || wait > 0}
    onerror={(error) => (failure = errorMessage(error))}
  />

  {#if SIGNUPS_OPEN}
    <p class="door__swap">
      New to Chestlist?
      <a href="/signup" class="ui-link" onclick={follow({ focusMain: true })}>Create an account</a>
    </p>
  {/if}
</FrontDoorFolio>

<ForgotPasswordDialog open={isForgotOpen} onclose={() => (isForgotOpen = false)} bind:email />
