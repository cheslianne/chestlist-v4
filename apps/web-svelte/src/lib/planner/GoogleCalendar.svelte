<script>
  import { calendar as api } from '../api/planner.js';
  import { errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { plannerDay } from '../stores/planner.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Connects Google Calendar to read from it only (ADR-028, ADR-029). */
  let { onclose } = $props();

  const status = $derived(plannerDay.data?.googleCalendar);
  const isSignedIn = $derived(status?.method === 'api');
  const canSignIn = $derived(
    status?.apiConfigured && (!status.connected || !isSignedIn || status.needsReconnect)
  );
  let link = $state('');
  let busy = $state(null);
  let error = $state(null);

  const synced = $derived(
    status?.lastSyncedAt &&
      new Date(status.lastSyncedAt).toLocaleString('en-US', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
  );

  async function run(name, work) {
    if (busy) return;
    busy = name;
    error = null;
    try {
      await work();
    } catch (problem) {
      error = errorMessage(problem);
    }
    busy = null;
  }

  // Leaves for Google's own sign-in page, which sends the browser back here.
  const signIn = () => run('sign-in', async () => window.location.assign(await api.signInUrl()));

  const refresh = () =>
    run('refresh', async () => {
      const result = await api.sync();
      await plannerDay.refresh();
      showToast(result?.lastError ?? 'Google Calendar is up to date.');
    });

  function connect(event) {
    event.preventDefault();
    void run('connect', async () => {
      await api.connectLink(link.trim());
      link = '';
      await plannerDay.refresh();
      showToast('Google Calendar connected.');
    });
  }

  async function disconnect() {
    await api.disconnect();
    await plannerDay.refresh();
    showToast('Google Calendar disconnected.');
  }
</script>

<Sheet
  title="Google Calendar"
  description="Chestlist only reads your events. Change them in Google Calendar."
  {onclose}
>
  <div class="ui-form">
    {#if status?.connected}
      <p>
        {isSignedIn ? 'Connected with Google' : 'Connected by link'}{status.calendarName
          ? ` (${status.calendarName})`
          : ''}.
        {#if synced}<span class="quiet">Updated {synced}.</span>{/if}
      </p>
      {#if status.calendars?.length > 0}
        <ul class="ui-chips" aria-label="Calendars shown">
          {#each status.calendars as item (item.name)}<li class="day-chip">{item.name}</li>{/each}
        </ul>
      {/if}
      {#if status.lastError}<ErrorNote>{status.lastError}</ErrorNote>{/if}
    {/if}

    {#if canSignIn}
      <p class="quiet">
        Brings in every calendar you show in Google, with birthdays and holidays. Google may say the
        app is not verified: choose Advanced, go to Chestlist, and tick both calendar boxes.
      </p>
      <KeycapButton disabled={busy !== null} onclick={signIn}>
        {busy === 'sign-in' ? 'Opening Google…' : 'Sign in with Google'}
      </KeycapButton>
    {/if}

    {#if status?.connected}
      <div class="sect__tools">
        <KeycapButton variant="porcelain" disabled={busy !== null} onclick={refresh}>
          {busy === 'refresh' ? 'Refreshing…' : 'Refresh now'}
        </KeycapButton>
        <ConfirmButton
          title="Disconnect Google Calendar?"
          description="Its events leave your planner. Nothing changes in Google."
          confirmLabel="Disconnect"
          onconfirm={disconnect}
        >
          Disconnect
        </ConfirmButton>
      </div>
    {:else}
      <details class="fold" open={!status?.apiConfigured}>
        <summary>Use a calendar link</summary>
        <form class="ui-form" onsubmit={connect}>
          <ol class="steps">
            <li>On a computer, open Google Calendar, then Settings.</li>
            <li>Pick your calendar, then Integrate calendar.</li>
            <li>Copy the Secret address in iCal format and paste it here.</li>
          </ol>
          <Field
            label="Secret iCal address"
            autocomplete="off"
            spellcheck="false"
            hint="Anyone with this link can see your events. It is stored encrypted."
            bind:value={link}
          />
          <div>
            <KeycapButton
              type="submit"
              variant="porcelain"
              disabled={!link.trim() || busy !== null}
            >
              {busy === 'connect' ? 'Checking…' : 'Connect link'}
            </KeycapButton>
          </div>
        </form>
      </details>
    {/if}
    {#if error}<ErrorNote>{error}</ErrorNote>{/if}
  </div>
</Sheet>
