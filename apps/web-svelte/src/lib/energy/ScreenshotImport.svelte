<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { formatSleepDuration } from '@chestlist/domain/energy';
  import { huawei } from '../api/energy.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { saveEnergyDay } from '../stores/energy.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { readDataUrl } from '../photo.js';

  /** Reads sleep from a Huawei Health screenshot. Nothing is saved until the person confirms. */
  let { date } = $props();

  const MAX_BYTES = 3 * 1024 * 1024;
  const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  let input = $state();
  let isReading = $state(false);
  let found = $state(null);

  const facts = $derived(
    found
      ? [
          ['Sleep', found.sleepMinutes ? formatSleepDuration(found.sleepMinutes) : null],
          ['Score', found.sleepScore],
          ['Bedtime', found.bedtime],
          ['Wake-up', found.wakeTime],
          ['Deep sleep', found.sleepStages?.deepMin && `${found.sleepStages.deepMin} min`],
          ['REM sleep', found.sleepStages?.remMin && `${found.sleepStages.remMin} min`],
        ].filter(([, value]) => value)
      : []
  );

  async function read(event) {
    const [file] = event.currentTarget.files;
    event.currentTarget.value = '';
    if (!file) return;
    isReading = true;
    await act(async () => {
      if (!TYPES.includes(file.type)) {
        throw new UserSafeError('Choose a JPEG, PNG or WebP screenshot.');
      }
      if (file.size > MAX_BYTES) throw new UserSafeError('That screenshot is over 3 MB.');
      const { proposal } = await huawei.readScreenshot(await readDataUrl(file));
      found = proposal;
    });
    isReading = false;
  }

  async function save() {
    await saveEnergyDay(date, {
      sleepMinutes: found.sleepMinutes,
      sleepScore: found.sleepScore,
      bedtime: found.bedtime,
      wakeTime: found.wakeTime,
      sleepStages: found.sleepStages,
      source: 'huawei_screenshot',
    });
    showToast(`Huawei Health sleep saved to ${friendlyDate(date)}.`);
  }
</script>

<input
  bind:this={input}
  type="file"
  accept={TYPES.join(',')}
  class="sr-only"
  tabindex="-1"
  aria-hidden="true"
  onchange={read}
/>
<KeycapButton variant="ghost" disabled={isReading} onclick={() => input.click()}>
  {isReading ? 'Reading screenshot…' : 'Read a watch screenshot'}
</KeycapButton>

{#if found}
  <Sheet
    title="Is this right?"
    description="Read from your screenshot. The picture itself is not kept."
    submitLabel="Save to {friendlyDate(date, 'short')}"
    onsubmit={save}
    onclose={() => (found = null)}
  >
    <dl class="fact-grid">
      {#each facts as [name, value] (name)}
        <div>
          <dt>{name}</dt>
          <dd class="tabular">{value}</dd>
        </div>
      {/each}
    </dl>
    {#if found.summary}<p class="quiet">{found.summary}</p>{/if}
  </Sheet>
{/if}
