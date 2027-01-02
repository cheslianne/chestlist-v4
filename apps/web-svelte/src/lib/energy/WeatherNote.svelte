<script>
  import { WEATHER_OPTIONS } from '@chestlist/domain/energy';
  import { untrack } from 'svelte';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { saveEnergyDay } from '../stores/energy.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import TextArea from '../ui/TextArea.svelte';

  let { log, date } = $props();

  const MAX_NOTE = 600;
  let weather = $state(untrack(() => log?.weather ?? null));
  let note = $state(untrack(() => log?.moodReflection ?? ''));
  let isBusy = $state(false);
  const isChanged = $derived(
    weather !== (log?.weather ?? null) || note.trim() !== (log?.moodReflection ?? '')
  );

  async function save() {
    isBusy = true;
    const fields = { weather, moodReflection: note.trim() };
    if (await act(() => saveEnergyDay(date, fields))) showToast('Weather and note saved.');
    isBusy = false;
  }
</script>

<div class="sect">
  <div class="hero-text">
    <h3 class="ui-label">Weather outside</h3>
    <div class="ui-chips" role="group" aria-label="Weather">
      {#each WEATHER_OPTIONS as option (option)}
        <button
          type="button"
          class="ui-chip"
          aria-pressed={weather === option}
          onclick={() => (weather = weather === option ? null : option)}
        >
          {option}
        </button>
      {/each}
    </div>
  </div>
  <TextArea
    label="Short mood note"
    rows={2}
    maxlength={MAX_NOTE}
    placeholder="One line about how today feels"
    hint="Separate from your diary. Diary entries are never read here."
    hand
    bind:value={note}
  />
  <div class="sect__tools">
    <KeycapButton variant="porcelain" disabled={isBusy || !isChanged} onclick={save}>
      {isBusy ? 'Saving…' : 'Save weather and note'}
    </KeycapButton>
  </div>
</div>
