<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { plainText } from '../plain-text.js';
  import Medallion from '../ui/Medallion.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import ScreenshotImport from './ScreenshotImport.svelte';
  import SleepDial from './SleepDial.svelte';
  import SleepSheet from './SleepSheet.svelte';

  let { data, date } = $props();

  let isEditing = $state(false);
  const log = $derived(data.dailyLog);
  const quality = $derived(data.sleepQuality);
  const isNap = $derived(log?.source === 'huawei_api' && log.sleepMinutes != null && !log.bedtime);
</script>

<section class="sk-card at-card sect" aria-labelledby="sleep-title">
  <header class="sect__head">
    <h2 id="sleep-title" class="font-display sect__title">Sleep</h2>
    <Medallion icon="moon" />
  </header>
  <SleepDial bedtime={log?.bedtime} wakeTime={log?.wakeTime} minutes={log?.sleepMinutes} />
  {#if log?.sleepMinutes}
    <p class="sleep-note" data-tone={quality.tone}>
      <strong>{quality.label}</strong>
      <span>{plainText(quality.shortHint)}</span>
    </p>
    {#if log.sleepScore}<p class="quiet tabular">Sleep score {log.sleepScore}</p>{/if}
  {/if}
  {#if isNap}
    <p class="quiet">
      Your watch sent a total but no bedtime, so this may leave out part of the night. You can type
      the right hours.
    </p>
  {/if}
  <div class="sect__tools">
    <KeycapButton variant={log?.sleepMinutes ? 'porcelain' : 'primary'} onclick={() => (isEditing = true)}>
      {log?.sleepMinutes ? 'Edit sleep' : 'Log sleep'}
    </KeycapButton>
    <ScreenshotImport {date} />
  </div>
</section>

{#if isEditing}
  <SleepSheet {log} {date} title="Sleep for {friendlyDate(date)}" onclose={() => (isEditing = false)} />
{/if}
