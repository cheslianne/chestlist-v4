<script>
  import Check from '@lucide/svelte/icons/check';
  import { tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { signUp } from '../lib/auth.js';
  import { errorMessage } from '../lib/errors.js';
  import FrontDoorFolio from '../lib/front-door/FrontDoorFolio.svelte';
  import OAuthButtons from '../lib/front-door/OAuthButtons.svelte';
  import { isPesoAmount, parsePesoToCentavos } from '../lib/money.js';
  import { PASSWORD_HINT, newPasswordProblem } from '../lib/password.js';
  import { look, setTheme } from '../lib/state/look.svelte.js';
  import { follow } from '../lib/state/router.svelte.js';
  import { THEMES } from '../lib/themes.js';
  import ErrorNote from '../lib/ui/ErrorNote.svelte';
  import Field from '../lib/ui/Field.svelte';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';
  import Medallion from '../lib/ui/Medallion.svelte';
  import { ms } from '../lib/ui/motion.js';

  const STYLES = ['I plan ahead', 'I spend as I go', 'I save first', "I'm still figuring it out"];
  const ACCOUNT_TYPES = [
    ['ewallet', 'E-wallet'],
    ['bank', 'Bank'],
    ['digital_bank', 'Digital bank'],
    ['cash_stash', 'Cash stash'],
  ];

  let step = $state(1);
  let form = $state({
    name: '',
    email: '',
    password: '',
    spendingStyle: STYLES[0],
    jarName: '',
    hasAccount: false,
    accountName: '',
    accountType: 'ewallet',
    balance: '',
  });
  let problems = $state({});
  let failure = $state(null);
  let isBusy = $state(false);
  let sentTo = $state(null);
  let heading = $state();

  const CHECKS = {
    1: () => ({
      name: form.name.trim() ? null : 'Please enter your name.',
      email: /^\S+@\S+\.\S+$/.test(form.email.trim()) ? null : 'Please enter a valid email address.',
      password: newPasswordProblem(form.password),
    }),
    2: () => ({
      jarName: form.jarName.trim() ? null : 'Please name your first jar.',
      accountName:
        form.hasAccount && !form.accountName.trim() ? 'Please name the account.' : null,
      balance:
        form.hasAccount && !isPesoAmount(form.balance)
          ? 'Use an amount such as 500 or 1,250.50.'
          : null,
    }),
    3: () => ({}),
  };

  async function show(next) {
    step = next;
    await tick();
    heading?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    problems = CHECKS[step]();
    if (Object.values(problems).some(Boolean)) return;
    if (step < 3) return show(step + 1);

    failure = null;
    isBusy = true;
    try {
      const { needsConfirmation } = await signUp({
        name: form.name,
        email: form.email,
        password: form.password,
        theme: look.theme,
        spendingStyle: form.spendingStyle,
        jarName: form.jarName,
        firstAccount: form.hasAccount
          ? {
              name: form.accountName.trim(),
              type: form.accountType,
              startingBalanceCentavos: parsePesoToCentavos(form.balance),
            }
          : null,
      });
      if (needsConfirmation) {
        sentTo = form.email.trim();
        await tick();
        heading?.focus();
      }
    } catch (error) {
      failure = errorMessage(error);
      if (failure.includes('already in use')) {
        problems = { email: failure };
        failure = null;
        await show(1);
      }
    } finally {
      isBusy = false;
    }
  }
</script>

{#snippet title(text, note)}
  <h1 bind:this={heading} tabindex="-1" class="font-display door__heading">{text}</h1>
  <p class="door__lead">{note}</p>
{/snippet}

<FrontDoorFolio title="Start your chest">
  {#if sentTo}
    <div class="door__sent">
      <Medallion icon="letter" size={72} />
      <h1 bind:this={heading} tabindex="-1" class="font-display door__heading">Check your inbox</h1>
      <p>
        We sent a link to <strong>{sentTo}</strong>. Open it to confirm your email, then log in.
      </p>
      <KeycapButton href="/login" size="lg" block onclick={follow({ focusMain: true })}>
        Go to Log in
      </KeycapButton>
    </div>
  {:else}
    <ol class="door-steps" aria-label="Step {step} of 3">
      {#each [1, 2, 3] as n (n)}
        <li
          class={['door-steps__dot', n <= step ? 'sk-enamel' : 'sk-well']}
          style:--enamel={n < step ? 'var(--c-positive)' : 'var(--c-primary-btn)'}
          data-done={n < step}
          aria-current={n === step ? 'step' : undefined}
        >
          {#if n < step}<Check size={15} strokeWidth={2.5} aria-label="Done" />{:else}{n}{/if}
        </li>
      {/each}
    </ol>

    <form class="ui-form" novalidate onsubmit={submit} oninput={() => (problems = {})}>
      {#if failure}<ErrorNote>{failure}</ErrorNote>{/if}

      {#key step}
        <div class="ui-form" in:fly={{ x: 16, duration: ms(240) }}>
          {#if step === 1}
            <div>
              {@render title('Create your account', 'Three short steps. You can change it all later.')}
            </div>
            <Field label="Your name" autocomplete="given-name" error={problems.name} bind:value={form.name} />
            <Field
              label="Email"
              type="email"
              autocomplete="email"
              placeholder="name@example.com"
              error={problems.email}
              bind:value={form.email}
            />
            <Field
              label="Password"
              type="password"
              autocomplete="new-password"
              hint={PASSWORD_HINT}
              error={problems.password}
              bind:value={form.password}
            />
          {:else if step === 2}
            <div>
              {@render title('About you', 'This sets up your first savings jar and account.')}
            </div>
            <fieldset class="ui-choices">
              <legend>How do you usually spend?</legend>
              {#each STYLES as style (style)}
                <label class="sk-btn-porcelain ui-choice">
                  <input type="radio" name="style" value={style} bind:group={form.spendingStyle} />
                  {style}
                </label>
              {/each}
            </fieldset>
            <Field
              label="Name your first savings jar"
              placeholder="Emergency Baon, Beach Trip"
              hint="It starts at ₱0 in Debt & Wallet."
              error={problems.jarName}
              bind:value={form.jarName}
            />
            <label class="ui-check">
              <input type="checkbox" bind:checked={form.hasAccount} />
              Add an account I already have
            </label>
            {#if form.hasAccount}
              <Field
                label="Account name"
                placeholder="GCash, BPI Savings"
                error={problems.accountName}
                bind:value={form.accountName}
              />
              <div class="ui-pair">
                <div class="ui-field">
                  <div class="ui-field__top"><label for="account-type">Type</label></div>
                  <select id="account-type" class="chest-input" bind:value={form.accountType}>
                    {#each ACCOUNT_TYPES as [value, label] (value)}<option {value}>{label}</option>{/each}
                  </select>
                </div>
                <Field
                  label="Balance now"
                  inputmode="decimal"
                  placeholder="₱0"
                  error={problems.balance}
                  bind:value={form.balance}
                />
              </div>
            {/if}
          {:else}
            <div>{@render title('Pick your look', 'Warm Dark is the moon button at the top.')}</div>
            <fieldset class="ui-choices">
              <legend class="sr-only">Theme</legend>
              {#each THEMES as theme (theme.id)}
                <label class="sk-btn-porcelain ui-choice ui-choice--theme">
                  <input
                    type="radio"
                    name="theme"
                    checked={look.theme === theme.id}
                    onchange={() => setTheme(theme.id)}
                  />
                  <span class="theme-chip" style:background-color={theme.canvas} aria-hidden="true">
                    <span class="sk-enamel" style:--enamel={theme.key}></span>
                    <span class="sk-enamel" style:--enamel={theme.primary}></span>
                    <span class="sk-enamel" style:--enamel={theme.accent}></span>
                  </span>
                  {theme.label}
                </label>
              {/each}
            </fieldset>
            <p class="door__lead">Your diary asks for its own PIN the first time you open it.</p>
          {/if}
        </div>
      {/key}

      <div class="door__actions">
        {#if step > 1}
          <KeycapButton variant="porcelain" size="lg" disabled={isBusy} onclick={() => show(step - 1)}>
            Back
          </KeycapButton>
        {/if}
        <KeycapButton type="submit" size="lg" block disabled={isBusy}>
          {step < 3 ? 'Next' : isBusy ? 'Creating…' : 'Create my Chestlist'}
        </KeycapButton>
      </div>
    </form>

    {#if step === 1}
      <OAuthButtons disabled={isBusy} onerror={(error) => (failure = errorMessage(error))} />
    {/if}
  {/if}

  <p class="door__swap">
    Already have an account?
    <a href="/login" class="ui-link" onclick={follow({ direction: 'backward', focusMain: true })}>Log in</a>
  </p>
</FrontDoorFolio>
