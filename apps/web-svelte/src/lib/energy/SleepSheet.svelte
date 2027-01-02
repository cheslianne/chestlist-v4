<script>
  import { sleepMinutesBetween } from '@chestlist/domain/energy';
  import { untrack } from 'svelte';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { saveEnergyDay } from '../stores/energy.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { log, date, title, onclose } = $props();

  const start = untrack(() => log);
  const total = start?.sleepMinutes ?? null;
  let hours = $state(total === null ? '' : String(Math.floor(total / 60)));
  let minutes = $state(total === null ? '' : String(total % 60));
  let bedtime = $state(start?.bedtime ?? '');
  let wakeTime = $state(start?.wakeTime ?? '');

  /** Two times are enough: the hours fill themselves in and can still be changed. */
  function fillHours() {
    const between = bedtime && wakeTime ? sleepMinutesBetween(bedtime, wakeTime) : null;
    if (between === null) return;
    hours = String(Math.floor(between / 60));
    minutes = String(between % 60);
  }

  async function save() {
    const sleepMinutes = Math.round(Number(hours) * 60 + Number(minutes));
    if (!(sleepMinutes > 0)) throw new UserSafeError('Enter your sleep hours first.');
    if (sleepMinutes > 24 * 60) throw new UserSafeError('Sleep cannot be longer than 24 hours.');
    await saveEnergyDay(date, {
      sleepMinutes,
      bedtime: bedtime || null,
      wakeTime: wakeTime || null,
      source: 'manual',
    });
    showToast('Sleep saved.');
  }
</script>

<Sheet {title} {onclose} onsubmit={save}>
  <div class="ui-pair">
    <Field label="Bedtime" type="time" bind:value={bedtime} onchange={fillHours} />
    <Field label="Wake-up" type="time" bind:value={wakeTime} onchange={fillHours} />
  </div>
  <div class="ui-pair">
    <Field label="Hours" type="number" inputmode="numeric" min="0" max="24" bind:value={hours} />
    <Field label="Minutes" type="number" inputmode="numeric" min="0" max="59" bind:value={minutes} />
  </div>
</Sheet>
