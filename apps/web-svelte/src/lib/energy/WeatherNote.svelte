<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { WEATHER_OPTIONS } from '@chestlist/domain/energy';
  import { tick, untrack } from 'svelte';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { saveEnergyDay } from '../stores/energy.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import TextArea from '../ui/TextArea.svelte';

  /** The day's weather and note. Once saved they read as text with Edit. */
  let { log, date } = $props();

  const MAX_NOTE = 600;
  let weather = $state(untrack(() => log?.weather ?? null));
  let note = $state(untrack(() => log?.moodReflection ?? ''));
  const isSaved = $derived(Boolean(log?.weather || log?.moodReflection));
  let isEditing = $state(untrack(() => !isSaved));
  let isBusy = $state(false);
  let editButton = $state();
  let form = $state();
  const isChanged = $derived(
    weather !== (log?.weather ?? null) || note.trim() !== (log?.moodReflection ?? '')
  );

  async function edit() {
    weather = log?.weather ?? null;
    note = log?.moodReflection ?? '';
    isEditing = true;
    await tick();
    form?.querySelector('textarea')?.focus();
  }

  async function close() {
    isEditing = !isSaved;
    await tick();
    editButton?.focus();
  }

  async function save() {
    isBusy = true;
    const fields = { weather, moodReflection: note.trim() };
    if (await act(() => saveEnergyDay(date, fields))) {
      showToast(
        fields.moodReflection ? 'Saved. It is listed under Your notes.' : 'Weather and note saved.'
      );
      await close();
    }
    isBusy = false;
  }
</script>

{#if isSaved && !isEditing}
  <div class="hero-text">
    <div class="split">
      <h3 class="ui-label">
        Saved for {friendlyDate(date)}{log.weather ? `, ${log.weather}` : ''}
      </h3>
      <KeycapButton
        variant="porcelain"
        aria-label="Edit weather and note"
        bind:element={editButton}
        onclick={edit}
      >
        Edit
      </KeycapButton>
    </div>
    {#if log.moodReflection}<p class="font-hand saved-note">{log.moodReflection}</p>{/if}
  </div>
{:else}
  <div class="sect" bind:this={form}>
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
      {#if isSaved}
        <KeycapButton variant="ghost" disabled={isBusy} onclick={close}>Cancel</KeycapButton>
      {/if}
    </div>
  </div>
{/if}
