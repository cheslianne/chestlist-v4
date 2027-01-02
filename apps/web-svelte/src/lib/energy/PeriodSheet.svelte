<script>
  import { untrack } from 'svelte';
  import { cycle } from '../api/energy.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { energy } from '../stores/year.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { date, onclose } = $props();

  let periodStartDate = $state(untrack(() => date));
  let periodEndDate = $state('');
  let notes = $state('');

  async function save() {
    if (!periodStartDate) throw new UserSafeError('Choose the day it started.');
    if (periodEndDate && periodEndDate < periodStartDate) {
      throw new UserSafeError('The last day cannot be before the first day.');
    }
    await cycle.addLog({
      periodStartDate,
      periodEndDate: periodEndDate || null,
      notes: notes.trim() || null,
    });
    await energy.refresh();
    showToast('Period logged.');
  }
</script>

<Sheet title="Log a period" onsubmit={save} {onclose}>
  <div class="ui-pair">
    <Field label="First day" type="date" bind:value={periodStartDate} />
    <Field label="Last day (optional)" type="date" bind:value={periodEndDate} />
  </div>
  <Field
    label="Private note (optional)"
    maxlength="500"
    placeholder="Mild fatigue, drank a lot of water"
    hint="Notes are encrypted."
    bind:value={notes}
  />
</Sheet>
