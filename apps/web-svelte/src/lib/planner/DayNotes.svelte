<script>
  import { DAY_NOTE_FIELDS, findFirstThingTask, hasDayNotes } from '@chestlist/domain/dayNotes';
  import { addCalendarDays, friendlyDate } from '@chestlist/domain/dates';
  import { tick, untrack } from 'svelte';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { day, listFirstThing, saveDayNotes } from '../stores/planner.svelte.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import NoteList from '../ui/NoteList.svelte';
  import TextArea from '../ui/TextArea.svelte';

  /**
   * Notes and the end of the day (ADR-092). Once saved they read as text with Edit, and the first
   * thing for tomorrow is a task on the next day. Mount it again for another day.
   */
  let { plan, tasks, past, date } = $props();

  const LABEL = {
    dailyNotes: 'Notes',
    eodWin: "Today's win",
    eodGratitude: 'Grateful for',
    eodTomorrowPlan: 'First thing tomorrow',
  };
  const PAST_LABEL = { ...LABEL, eodWin: 'Win', eodTomorrowPlan: 'First thing the next day' };

  const read = () => Object.fromEntries(DAY_NOTE_FIELDS.map((key) => [key, plan[key].trim()]));
  let before = $state.raw(untrack(read));
  let draft = $state(untrack(read));
  const isSaved = $derived(hasDayNotes(plan));
  let isEditing = $state(untrack(() => !isSaved));
  let isBusy = $state(false);
  let editButton = $state();
  let form = $state();

  const isChanged = $derived(DAY_NOTE_FIELDS.some((key) => draft[key].trim() !== before[key]));
  const nextDay = $derived(addCalendarDays(date, 1));
  const isNextDayOpen = $derived(nextDay >= clock.today);
  const firstThing = $derived(findFirstThingTask(tasks, nextDay, plan.eodTomorrowPlan));
  const written = (notes, labels) =>
    DAY_NOTE_FIELDS.filter((key) => notes[key].trim()).map((key) => ({
      label: labels[key],
      text: notes[key],
    }));
  const pastDays = $derived(
    past.map((notes) => ({ date: notes.planDate, lines: written(notes, PAST_LABEL) }))
  );

  async function edit() {
    before = read();
    draft = read();
    isEditing = true;
    await tick();
    form?.querySelector('textarea')?.focus();
  }

  async function close() {
    isEditing = !isSaved;
    await tick();
    editButton?.focus();
  }

  async function save(event) {
    event.preventDefault();
    if (isBusy || !isChanged) return;
    isBusy = true;
    const next = Object.fromEntries(DAY_NOTE_FIELDS.map((key) => [key, draft[key].trim()]));
    let message;
    if (await act(async () => (message = await saveDayNotes(date, before, next)))) {
      before = next;
      showToast(message);
      await close();
    }
    isBusy = false;
  }

  async function addFirstThing() {
    isBusy = true;
    if (await act(() => listFirstThing(date, '', plan.eodTomorrowPlan))) {
      showToast(`Added to your tasks for ${friendlyDate(nextDay, 'short')}.`);
    }
    isBusy = false;
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="day-notes-title">
  <div class="split">
    <div>
      <h2 id="day-notes-title" class="font-display sect__title">Notes and end of day</h2>
      {#if isSaved && !isEditing}<p class="quiet">Saved for {friendlyDate(date)}</p>{/if}
    </div>
    {#if isSaved && !isEditing}
      <KeycapButton
        variant="porcelain"
        aria-label="Edit notes and end of day"
        bind:element={editButton}
        onclick={edit}
      >
        Edit
      </KeycapButton>
    {/if}
  </div>

  {#if isSaved && !isEditing}
    <dl class="saved-notes">
      {#each written(plan, LABEL) as { label, text } (label)}
        <div>
          <dt class="row__sub">{label}</dt>
          <dd class="font-hand saved-note">{text}</dd>
        </div>
      {/each}
    </dl>
    {#if firstThing}
      <div>
        <button type="button" class="ui-link" onclick={() => day.pick(nextDay)}>
          In your tasks for {friendlyDate(nextDay)}
        </button>
      </div>
    {:else if plan.eodTomorrowPlan.trim() && isNextDayOpen}
      <div>
        <KeycapButton variant="porcelain" disabled={isBusy} onclick={addFirstThing}>
          {isBusy ? 'Adding…' : `Add to tasks for ${friendlyDate(nextDay, 'short')}`}
        </KeycapButton>
      </div>
    {/if}
  {:else}
    <form class="sect" onsubmit={save} bind:this={form}>
      <TextArea
        label={LABEL.dailyNotes}
        hand
        rows={4}
        maxlength={4000}
        bind:value={draft.dailyNotes}
      />
      <Field label={LABEL.eodWin} maxlength={400} bind:value={draft.eodWin} />
      <Field label={LABEL.eodGratitude} maxlength={400} bind:value={draft.eodGratitude} />
      <Field
        label={LABEL.eodTomorrowPlan}
        maxlength={500}
        hint={isNextDayOpen
          ? `Saving this adds it to your tasks for ${friendlyDate(nextDay)}.`
          : undefined}
        bind:value={draft.eodTomorrowPlan}
      />
      <div class="sect__tools">
        <KeycapButton type="submit" variant="porcelain" disabled={!isChanged || isBusy}>
          {isBusy ? 'Saving…' : 'Save notes'}
        </KeycapButton>
        {#if isSaved}
          <KeycapButton variant="ghost" disabled={isBusy} onclick={close}>Cancel</KeycapButton>
        {/if}
      </div>
    </form>
  {/if}

  <NoteList title="Earlier notes, last 30 days" days={pastDays} onpick={day.pick} />
</section>
