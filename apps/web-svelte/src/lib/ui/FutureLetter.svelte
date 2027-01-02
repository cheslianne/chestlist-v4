<script>
  import {
    MAX_LETTER_LENGTH,
    canWriteLetterFor,
    countWords,
    letterOpensOn,
  } from '@chestlist/domain/achievementsCravings';
  import { letters } from '../api/goals.js';
  import { errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { letterYear } from '../stores/year.svelte.js';
  import ClayIcon from './ClayIcon.svelte';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import ErrorNote from './ErrorNote.svelte';
  import KeycapButton from './KeycapButton.svelte';
  import TextArea from './TextArea.svelte';

  /** A letter to yourself, sealed until December 1 (ADR-032). */
  let { year } = $props();

  $effect(() => void letterYear.load(year));

  const letter = $derived(letterYear.data);
  const canWrite = $derived(canWriteLetterFor(year, clock.today));
  const opens = $derived(longDate(letterOpensOn(year)));
  let isWriting = $state(false);
  let isSealing = $state(false);
  let isBusy = $state(false);
  let draft = $state('');
  let error = $state(null);

  function longDate(date) {
    return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
      timeZone: 'UTC',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }

  async function seal() {
    isBusy = true;
    error = null;
    try {
      await letters.save(year, draft.trim());
      draft = '';
      isWriting = false;
      showToast(`Letter sealed. It opens on ${opens}.`);
      await letterYear.refresh();
    } catch (problem) {
      error = errorMessage(problem);
    } finally {
      isBusy = false;
      isSealing = false;
    }
  }
</script>

<section class="sk-card at-card letter" aria-labelledby="letter-title">
  <ClayIcon name="letter" size={52} />
  <div class="sect">
    <h2 id="letter-title" class="font-display sect__title">Letter to future me, {year}</h2>
    {#if !letter}
      <p class="quiet" role="status">{letterYear.error ?? 'Opening…'}</p>
    {:else if letter.isOpen}
      {#if letter.written}
        <p class="quiet">Written on {longDate(letter.writtenOn)}</p>
        <p class="sk-lined-paper font-hand letter__body">{letter.body}</p>
      {:else}
        <p class="quiet">No letter was written for {year}. Next year's can be written this December.</p>
      {/if}
    {:else if isWriting}
      <TextArea
        hand
        rows={8}
        label="Dear future me"
        bind:value={draft}
        maxlength={MAX_LETTER_LENGTH}
        hint="{countWords(draft)} words"
      />
      {#if error}<ErrorNote>{error}</ErrorNote>{/if}
      <div class="sect__tools">
        <KeycapButton disabled={!draft.trim()} onclick={() => (isSealing = true)}>
          Seal letter
        </KeycapButton>
        <KeycapButton variant="ghost" onclick={() => (isWriting = false)}>Close</KeycapButton>
      </div>
    {:else}
      <p class="quiet">
        {letter.written
          ? `Sealed on ${longDate(letter.writtenOn)}. It opens on ${opens}, with your Wrapped.`
          : `Write to the person you will be in December. It stays sealed until ${opens}.`}
      </p>
      {#if canWrite}
        <div>
          <KeycapButton variant="porcelain" onclick={() => (isWriting = true)}>
            {letter.written ? 'Write a new one instead' : `Write my ${year} letter`}
          </KeycapButton>
        </div>
      {:else if !letter.written}
        <p class="quiet">You can write it from December {year - 1}.</p>
      {/if}
    {/if}
  </div>
</section>

<ConfirmDialog
  open={isSealing}
  onclose={() => (isSealing = false)}
  onconfirm={seal}
  busy={isBusy}
  tone="default"
  title="Seal this letter?"
  description="You cannot read it again until {opens}.{letter?.written
    ? ' It replaces the letter you sealed before.'
    : ''}"
  confirmLabel="Seal it"
  cancelLabel="Keep writing"
  busyLabel="Sealing…"
/>
