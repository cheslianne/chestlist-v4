<script>
  import { untrack } from 'svelte';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { saveDay } from '../stores/planner.svelte.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import TextArea from '../ui/TextArea.svelte';

  /** Notes and the end of the day. Mount it again for another day. */
  let { plan, date } = $props();

  const KEYS = ['dailyNotes', 'eodWin', 'eodGratitude', 'eodTomorrowPlan'];
  let draft = $state(
    untrack(() => Object.fromEntries(KEYS.map((key) => [key, plan?.[key] ?? ''])))
  );
  const isChanged = $derived(KEYS.some((key) => draft[key] !== (plan?.[key] ?? '')));
  let isSaving = $state(false);

  async function save(event) {
    event.preventDefault();
    if (isSaving) return;
    isSaving = true;
    if (await act(() => saveDay(date, { ...draft }))) showToast('Notes saved.');
    isSaving = false;
  }
</script>

<form class="sk-card at-card sect" onsubmit={save}>
  <h2 class="font-display sect__title">Notes and end of day</h2>
  <TextArea label="Notes" hand rows={4} maxlength={4000} bind:value={draft.dailyNotes} />
  <Field label="Today's win" maxlength={400} bind:value={draft.eodWin} />
  <Field label="Grateful for" maxlength={400} bind:value={draft.eodGratitude} />
  <Field label="First thing tomorrow" maxlength={500} bind:value={draft.eodTomorrowPlan} />
  <div>
    <KeycapButton type="submit" variant="porcelain" disabled={!isChanged || isSaving}>
      {isSaving ? 'Saving…' : 'Save notes'}
    </KeycapButton>
  </div>
</form>
