<script>
  import {
    affirmationDayFor,
    msUntilAffirmationReset,
    nextAffirmation,
    resolveDailyAffirmation,
  } from '@chestlist/domain/affirmations';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Shuffle from '@lucide/svelte/icons/shuffle';
  import { act } from '../stores/act.js';
  import { saveDay } from '../stores/planner.svelte.js';
  import Sheet from './Sheet.svelte';
  import TextArea from './TextArea.svelte';

  /** The day's affirmation on a sticky note. Without one of your own, a new one comes at 7:00 AM. */
  let { date, saved } = $props();

  let now = $state(Date.now());
  let isPinning = $state(false);
  let isEditing = $state(false);
  let draft = $state('');

  $effect(() => {
    const timer = setTimeout(() => (now = Date.now()), msUntilAffirmationReset(now) + 1000);
    return () => clearTimeout(timer);
  });

  const source = $derived(affirmationDayFor(date, now));
  const shown = $derived(resolveDailyAffirmation(saved, source));

  async function shuffle() {
    isPinning = true;
    await act(() => saveDay(date, { affirmation: nextAffirmation(source, shown.text) }));
    isPinning = false;
  }

  function edit() {
    draft = shown.isAuto ? '' : shown.text;
    isEditing = true;
  }
</script>

<section class="sk-sticky affirmation" aria-labelledby="affirmation-title">
  <span class="sk-washi affirmation__tape" aria-hidden="true"></span>
  <h2 id="affirmation-title" class="affirmation__title">Affirmation</h2>
  <p class="affirmation__text">{shown.text}</p>
  <div class="affirmation__tools">
    <button type="button" class="affirmation__tool" disabled={isPinning} onclick={shuffle}>
      <Shuffle size={16} strokeWidth={1.75} aria-hidden="true" /> New one
    </button>
    <button type="button" class="affirmation__tool" onclick={edit}>
      <Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Edit
    </button>
  </div>
</section>

{#if isEditing}
  <Sheet
    title="Your affirmation"
    submitLabel="Pin it"
    onclose={() => (isEditing = false)}
    onsubmit={() => saveDay(date, { affirmation: draft.trim() })}
  >
    <TextArea
      label="What do you want to remember?"
      bind:value={draft}
      maxlength={280}
      hint="Leave it empty to go back to the one Chestlist picks each morning."
      data-autofocus
    />
  </Sheet>
{/if}
