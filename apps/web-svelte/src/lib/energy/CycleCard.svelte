<script>
  import { CYCLE_NON_MEDICAL_DISCLAIMER } from '@chestlist/domain/cycle';
  import { friendlyDate } from '@chestlist/domain/dates';
  import { cycle } from '../api/energy.js';
  import { plainText } from '../plain-text.js';
  import { look } from '../state/look.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { energy } from '../stores/year.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import CycleCalendar from './CycleCalendar.svelte';
  import CycleSettingsSheet from './CycleSettingsSheet.svelte';
  import PeriodSheet from './PeriodSheet.svelte';

  /** Opt-in cycle tracking. Cycle data is sensitive, so it starts off and asks first (ADR-023). */
  let { data, date } = $props();

  const SHOWN_LOGS = 5;
  let hasConsented = $state(false);
  let isBusy = $state(false);
  let sheet = $state(null);

  const settings = $derived(data.cycleSettings);
  const status = $derived(data.cycleStatus);
  const title = $derived(
    !status?.phase
      ? 'Ready for your first log'
      : look.discrete
        ? status.discreteLabel
        : `${status.phase}, day ${status.cycleDay}`
  );

  async function setTracking(trackingEnabled) {
    isBusy = true;
    const ok = await act(async () => {
      await cycle.saveSettings({
        trackingEnabled,
        avgCycleLength: settings?.avgCycleLength ?? 28,
        avgPeriodLength: settings?.avgPeriodLength ?? 5,
        ...(trackingEnabled && { consentAccepted: true }),
      });
      await energy.refresh();
    });
    if (ok) showToast(trackingEnabled ? 'Cycle tracking is on.' : 'Cycle tracking is paused.');
    isBusy = false;
  }

  async function deleteLog(log) {
    await cycle.deleteLog(log.id);
    await energy.refresh();
    showToast('Period log deleted.');
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="cycle-title">
  <header class="sect__head">
    <h2 id="cycle-title" class="font-display sect__title">Cycle</h2>
    <Medallion icon="flower" />
  </header>
  {#if !settings?.trackingEnabled}
    <p>
      Chestlist can estimate your cycle phases, so your focus budget stays kind on lower-energy days.
      It is optional. Your logs stay in your account, notes are encrypted, and you can pause or
      delete them anytime.
    </p>
    <label class="ui-check">
      <input type="checkbox" bind:checked={hasConsented} />
      I understand this is a personal planning tool, not medical advice, and I agree to keep my cycle
      dates privately in Chestlist.
    </label>
    <KeycapButton disabled={!hasConsented || isBusy} onclick={() => setTracking(true)}>
      Turn on cycle tracking
    </KeycapButton>
  {:else}
    <div class="cycle">
      <div class="sect">
        <div class="hero-text">
          <p class="font-display cycle__phase">{title}</p>
          {#if status?.phaseCue && !look.discrete}<p>{plainText(status.phaseCue)}</p>{/if}
          {#if status?.nextPeriodDate && !look.discrete}
            <p class="quiet">
              Next period expected around {friendlyDate(status.nextPeriodDate, 'short')}
            </p>
          {/if}
        </div>
        <div class="sect__tools">
          <KeycapButton onclick={() => (sheet = 'period')}>Log a period</KeycapButton>
          <KeycapButton variant="ghost" onclick={() => (sheet = 'settings')}>
            Cycle settings
          </KeycapButton>
        </div>
        {#if data.cycleLogs.length > 0 && !look.discrete}
          <ul class="rows">
            {#each data.cycleLogs.slice(0, SHOWN_LOGS) as log (log.id)}
              <li class="row">
                <span class="row__main">
                  <strong>
                    {friendlyDate(log.periodStartDate, 'short')}
                    {log.periodEndDate ? `to ${friendlyDate(log.periodEndDate, 'short')}` : ''}
                  </strong>
                  {#if log.notes}<span class="row__sub">{log.notes}</span>{/if}
                </span>
                <ConfirmButton
                  label="Delete the log from {friendlyDate(log.periodStartDate, 'short')}"
                  title="Delete this period log?"
                  description="Your estimates are worked out again without it."
                  onconfirm={() => deleteLog(log)}
                />
              </li>
            {/each}
          </ul>
        {/if}
      </div>
      <div class="sect">
        <CycleCalendar {settings} logs={data.cycleLogs} {date} />
      </div>
    </div>
  {/if}
  <p class="quiet">{plainText(CYCLE_NON_MEDICAL_DISCLAIMER)}</p>
</section>

{#if sheet === 'period'}
  <PeriodSheet {date} onclose={() => (sheet = null)} />
{:else if sheet === 'settings'}
  <CycleSettingsSheet {settings} onpause={() => setTracking(false)} onclose={() => (sheet = null)} />
{/if}
