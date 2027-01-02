<script>
  import { clampCycleLength, clampPeriodLength } from '@chestlist/domain/cycle';
  import { untrack } from 'svelte';
  import { cycle } from '../api/energy.js';
  import { showToast } from '../state/toast.svelte.js';
  import { energy } from '../stores/year.svelte.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { settings, onpause, onclose } = $props();

  let cycleDays = $state(String(untrack(() => settings.avgCycleLength)));
  let periodDays = $state(String(untrack(() => settings.avgPeriodLength)));

  async function save() {
    await cycle.saveSettings({
      trackingEnabled: true,
      avgCycleLength: clampCycleLength(Number(cycleDays)),
      avgPeriodLength: clampPeriodLength(Number(periodDays)),
    });
    await energy.refresh();
    showToast('Cycle settings saved.');
  }
</script>

<Sheet title="Cycle settings" onsubmit={save} {onclose}>
  <div class="ui-pair">
    <Field label="Usual cycle, in days" type="number" min="20" max="45" bind:value={cycleDays} />
    <Field label="Usual period, in days" type="number" min="2" max="10" bind:value={periodDays} />
  </div>
  {#snippet extra(close)}
    <KeycapButton
      variant="ghost"
      onclick={() => {
        close();
        onpause();
      }}
    >
      Pause tracking
    </KeycapButton>
  {/snippet}
</Sheet>
