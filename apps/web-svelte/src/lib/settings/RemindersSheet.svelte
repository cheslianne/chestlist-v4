<script>
  import { normalizeReminderSettings } from '@chestlist/domain/reminders';
  import { reminders } from '../api/reminders.js';
  import { UserSafeError, errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { isDeviceOn, pushSupport, turnDeviceOff, turnDeviceOn } from './push.js';

  let { onclose } = $props();

  const BILL_DAYS = [
    { value: 3, label: '3 days before' },
    { value: 1, label: '1 day before' },
    { value: 0, label: 'On the due date' },
  ];
  let form = $state(null);
  let publicKey = $state(null);
  let problem = $state(null);
  let support = $state(pushSupport());
  let isOn = $state(false);
  let isBusy = $state(false);

  async function load() {
    problem = null;
    try {
      const [info, on] = await Promise.all([reminders.read(), isDeviceOn()]);
      form = normalizeReminderSettings(info.settings);
      ({ publicKey } = info);
      isOn = on;
    } catch (error) {
      problem = errorMessage(error);
    }
  }
  void load();

  const toggleBillDay = (days) =>
    (form.billDaysBefore = form.billDaysBefore.includes(days)
      ? form.billDaysBefore.filter((other) => other !== days)
      : [...form.billDaysBefore, days]);

  async function run(change) {
    isBusy = true;
    await act(change);
    support = pushSupport();
    isBusy = false;
  }

  const toggleDevice = () =>
    run(async () => {
      if (isOn) await turnDeviceOff();
      else if (publicKey) await turnDeviceOn(publicKey);
      else throw new UserSafeError('Reminders are not ready on the server yet.');
      isOn = !isOn;
      showToast(isOn ? 'Reminders are on for this phone.' : 'Reminders are off on this phone.');
    });

  const sendTest = () =>
    run(async () => {
      const { delivered } = await reminders.test();
      showToast(
        delivered > 0
          ? 'Test sent. It should appear on your phone in a few seconds.'
          : 'No phone received it. Turn reminders on for this phone first.'
      );
    });

  async function save() {
    form = await reminders.save(normalizeReminderSettings($state.snapshot(form)));
    showToast('Reminder settings saved.');
  }
</script>

{#snippet toggle(key, label, note)}
  <div>
    <label class="ui-check">
      <input type="checkbox" bind:checked={form[key]} />
      {label}
    </label>
    <p class="quiet">{note}</p>
  </div>
{/snippet}

<Sheet title="Reminders" submitLabel="Save reminders" canSubmit={form !== null} onsubmit={save} {onclose}>
  {#if problem}
    <ErrorNote>{problem}</ErrorNote>
    <KeycapButton variant="porcelain" onclick={load}>Try again</KeycapButton>
  {:else if !form}
    <p role="status">Loading reminders…</p>
  {:else}
    <section class="set">
      <h3 class="ui-label">This phone</h3>
      <p>
        {#if support === 'unsupported'}
          This browser cannot show notifications. On an iPhone, install Chestlist to the home screen
          first.
        {:else if support === 'denied'}
          Notifications are blocked for Chestlist. Allow them in your phone settings first.
        {:else if isOn}
          Reminders are on for this phone.
        {:else}
          Turn reminders on, then allow notifications when your phone asks.
        {/if}
      </p>
      {#if support !== 'unsupported'}
        <div class="sect__tools">
          <KeycapButton
            variant="porcelain"
            disabled={isBusy || support === 'denied'}
            onclick={toggleDevice}
          >
            {isOn ? 'Turn off on this phone' : 'Turn on for this phone'}
          </KeycapButton>
          {#if isOn}
            <KeycapButton variant="ghost" disabled={isBusy} onclick={sendTest}>
              Send a test
            </KeycapButton>
          {/if}
        </div>
      {/if}
    </section>
    <section class="set">
      {@render toggle('checkins', 'Check-ins', 'Only if that check-in is not done yet.')}
      {#if form.checkins}
        <div class="ui-pair">
          <Field label="Morning check-in" type="time" bind:value={form.morningTime} />
          <Field label="Night check-in" type="time" bind:value={form.nightTime} />
        </div>
      {/if}
    </section>
    <section class="set">
      {@render toggle(
        'water',
        'Water',
        'Every 2 hours from 9 AM to 7 PM, skipped when you are on track.'
      )}
    </section>
    <section class="set">
      {@render toggle(
        'bills',
        'Bills and debts',
        'With the amount left to pay. Sent between 9 AM and 9 PM.'
      )}
      {#if form.bills}
        <div class="ui-chips" role="group" aria-label="When to remind about bills">
          {#each BILL_DAYS as { value, label } (value)}
            <button
              type="button"
              class="ui-chip"
              aria-pressed={form.billDaysBefore.includes(value)}
              onclick={() => toggleBillDay(value)}
            >
              {label}
            </button>
          {/each}
        </div>
      {/if}
    </section>
    <section class="set">
      {@render toggle(
        'sunday',
        'Sunday summary',
        'Spent against your budget, check-in streak and steps, before Sunday Reset.'
      )}
      {#if form.sunday}
        <Field label="Every Sunday at" type="time" bind:value={form.sundayTime} />
      {/if}
    </section>
  {/if}
</Sheet>
