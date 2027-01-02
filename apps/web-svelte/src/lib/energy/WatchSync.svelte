<script>
  import { huawei, intervals } from '../api/energy.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { huaweiStatus, intervalsStatus, refreshEnergy } from '../stores/energy.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import ExportSheet from './ExportSheet.svelte';

  /** Every way watch data comes in: Intervals.icu (ADR-069), Huawei Health and Huawei's export. */
  let busy = $state(null);
  let isImporting = $state(false);

  $effect(() => {
    void intervalsStatus.load();
    void huaweiStatus.load();
  });

  const watch = $derived(huaweiStatus.data);
  const isConnected = $derived(watch?.status === 'connected');
  const needsReconnect = $derived(watch?.status === 'reconnect_required');
  const when = (time) =>
    new Date(time).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const lastSync = (status) =>
    status?.lastSyncedAt ? `Last synced ${when(status.lastSyncedAt)}` : 'Not synced yet';

  async function run(name, task) {
    busy = name;
    await act(task);
    busy = null;
  }

  const syncIntervals = () =>
    run('intervals', async () => {
      const answer = await intervals.sync({ auto: false });
      await Promise.all([refreshEnergy(), intervalsStatus.refresh()]);
      const isNew = (answer.daysUpdated ?? 0) + (answer.workoutsAdded ?? 0) > 0;
      showToast(
        isNew
          ? `Synced. ${answer.daysUpdated} days updated, ${answer.workoutsAdded} workouts added.`
          : 'Already up to date.'
      );
    });

  const syncHuawei = () =>
    run('huawei', async () => {
      const answer = await huawei.sync({ date: clock.today, days: 7 });
      await Promise.all([refreshEnergy(), huaweiStatus.refresh()]);
      const count = answer.syncedDates?.length ?? 0;
      showToast(
        count
          ? `Synced ${count} ${count === 1 ? 'day' : 'days'} from Huawei Health.`
          : 'No new data yet.'
      );
    });

  const connect = () =>
    run('connect', async () => window.location.assign((await huawei.authUrl()).authUrl));

  async function disconnect() {
    await huawei.disconnect();
    await huaweiStatus.refresh();
    showToast('Huawei Health disconnected.');
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="sync-title">
  <header class="sect__head">
    <h2 id="sync-title" class="font-display sect__title">Watch sync</h2>
    <Medallion icon="cloud" />
  </header>
  <ul class="rows">
    <li class="row row--stack">
      <span class="row__main">
        <strong>Intervals.icu</strong>
        <span class="row__sub">
          {#if intervalsStatus.error}{intervalsStatus.error}
          {:else if !intervalsStatus.data}Checking…
          {:else if intervalsStatus.data.connected}{lastSync(intervalsStatus.data)}
          {:else}Not set up on this server{/if}
        </span>
      </span>
      {#if intervalsStatus.data?.connected}
        <KeycapButton variant="porcelain" disabled={busy !== null} onclick={syncIntervals}>
          {busy === 'intervals' ? 'Syncing…' : 'Sync now'}
        </KeycapButton>
      {/if}
    </li>
    <li class="row row--stack">
      <span class="row__main">
        <strong>Huawei Health</strong>
        <span class="row__sub">
          {#if huaweiStatus.error}{huaweiStatus.error}
          {:else if !watch}Checking…
          {:else if isConnected}{lastSync(watch)}
          {:else if needsReconnect}Your sign-in ran out. Connect it again.
          {:else if watch.oauthConfigured}Not connected. Chestlist only reads, and your sign-in is
            encrypted.
          {:else}Direct sync is not available yet. Use the export file instead.{/if}
        </span>
      </span>
      {#if isConnected}
        <span class="row__end">
          <KeycapButton variant="porcelain" disabled={busy !== null} onclick={syncHuawei}>
            {busy === 'huawei' ? 'Syncing…' : 'Sync now'}
          </KeycapButton>
          <ConfirmButton
            title="Disconnect Huawei Health?"
            description="What was already synced stays in Chestlist."
            confirmLabel="Disconnect"
            onconfirm={disconnect}
          >
            Disconnect
          </ConfirmButton>
        </span>
      {:else if watch?.oauthConfigured}
        <KeycapButton variant="porcelain" disabled={busy !== null} onclick={connect}>
          {needsReconnect ? 'Reconnect' : 'Connect'}
        </KeycapButton>
      {/if}
    </li>
    <li class="row row--stack">
      <span class="row__main">
        <strong>Huawei export file</strong>
        <span class="row__sub">Your full history of steps, sleep and workouts</span>
      </span>
      <KeycapButton variant="porcelain" onclick={() => (isImporting = true)}>Import</KeycapButton>
    </li>
  </ul>
</section>

{#if isImporting}<ExportSheet onclose={() => (isImporting = false)} />{/if}
