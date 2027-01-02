<script>
  import { errorMessage } from '../errors.js';
  import { diary } from '../stores/diary.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import ForgotPin from './ForgotPin.svelte';
  import PinPad from './PinPad.svelte';

  /** The locked diary. It says it is locked, so it never looks like the entries are gone. */
  let first = $state(null);
  let error = $state(null);
  let isForgetting = $state(false);
  let now = $state(Date.now());

  const secondsLeft = $derived(Math.max(0, Math.ceil((diary.lockedUntil - now) / 1000)));
  $effect(() => {
    if (diary.lockedUntil <= Date.now()) return undefined;
    const timer = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(timer);
  });

  async function unlock(pin) {
    error = await diary.unlock(pin);
    now = Date.now();
    return error;
  }

  async function create(pin) {
    error = null;
    if (first === null) {
      first = pin;
      return null;
    }
    const isSame = first === pin;
    first = null;
    if (!isSame) {
      error = "The PINs don't match. Try again.";
      return error;
    }
    try {
      await diary.createPin(pin);
      return null;
    } catch (problem) {
      error = errorMessage(problem);
      return error;
    }
  }
</script>

<section class="sk-card at-card pin-card" aria-label="Diary lock">
  <Medallion icon="lock" size={56} />
  {#if diary.status === 'loading'}
    <p role="status">Checking the diary lock…</p>
  {:else if diary.status === 'error'}
    <div class="hero-text" role="alert">
      <h2 class="font-display sect__title">Could not reach your diary</h2>
      <p>{diary.problem}</p>
      <p class="quiet">Your entries are still saved.</p>
    </div>
    <KeycapButton onclick={() => diary.check()}>Try again</KeycapButton>
  {:else if diary.status === 'setup'}
    {#key first}
      <PinPad
        title={first === null ? 'Create your diary PIN' : 'Confirm your PIN'}
        note={first === null
          ? 'Four digits only you know. Your diary opens with it.'
          : 'Type the same four digits again.'}
        {error}
        onfull={create}
      />
    {/key}
  {:else}
    <PinPad
      title="Your diary is locked"
      note={secondsLeft > 0
        ? 'The keypad opens again when the countdown ends.'
        : 'Enter your PIN to open your diary.'}
      error={secondsLeft > 0 ? `Too many failed attempts. Locked for ${secondsLeft}s.` : error}
      disabled={secondsLeft > 0}
      onfull={unlock}
    >
      <button type="button" class="ui-link" onclick={() => (isForgetting = true)}>
        Forgot your PIN?
      </button>
    </PinPad>
  {/if}
</section>

{#if isForgetting}<ForgotPin onclose={() => (isForgetting = false)} />{/if}
