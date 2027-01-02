<script>
  import { untrack } from 'svelte';
  import { session } from '../state/session.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { diary } from '../stores/diary.svelte.js';
  import { taste } from '../stores/taste.svelte.js';
  import { checkin } from '../stores/year.svelte.js';
  import ConfirmDialog from '../ui/ConfirmDialog.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import DayPhotos from './DayPhotos.svelte';
  import DiaryGate from './DiaryGate.svelte';
  import DiaryPaper from './DiaryPaper.svelte';
  import EntryList from './EntryList.svelte';
  import YearShelf from './YearShelf.svelte';
  import { isUnsaved, newDraft } from './draft.js';

  void diary.check();

  let waiting = $state(null);
  let paper = $state();
  const entry = $derived(diary.entries?.find((other) => other.id === diary.draft?.id));

  $effect(() => {
    if (diary.status !== 'open') return;
    void taste.load(session.userId);
    untrack(() => {
      if (!diary.draft) startNew();
    });
  });

  function startNew() {
    const mood = checkin.key === clock.today ? checkin.data?.checkin.emotions[0] : undefined;
    diary.draft = newDraft(clock.today, mood);
  }

  /** Asks before a page with unsaved writing is put away. */
  function leaveFor(next) {
    const go = () => {
      next();
      // On phones the list sits under the paper, so the paper comes back into view.
      paper?.scrollIntoView({ block: 'start' });
    };
    if (isUnsaved($state.snapshot(diary.draft), entry)) waiting = go;
    else go();
  }

  async function remove() {
    await diary.remove(diary.draft.id);
    startNew();
    showToast('Entry deleted.');
  }
</script>

{#if diary.status !== 'open'}
  <DiaryGate />
{:else if diary.draft}
  <div class="diary-bar">
    <KeycapButton variant="porcelain" onclick={() => leaveFor(startNew)}>New entry</KeycapButton>
    <a class="sk-key ui-ghost diary-bar__jump" href="#diary-entries">See past entries</a>
    <KeycapButton variant="ghost" onclick={() => diary.lock()}>Lock diary</KeycapButton>
  </div>
  <div class="diary" bind:this={paper}>
    {#key diary.draft.id}
      <DiaryPaper {entry} ondeleted={remove} />
    {/key}
    <div class="diary__side">
      {#if diary.problem}
        <ErrorNote>{diary.problem}</ErrorNote>
        <KeycapButton variant="porcelain" onclick={() => diary.load()}>Try again</KeycapButton>
      {/if}
      {#if diary.entries}
        <EntryList
          entries={diary.entries}
          openId={diary.draft.id}
          onopen={(next) => leaveFor(() => diary.openEntry(next))}
        />
      {:else if !diary.problem}
        <p class="sk-card at-card" role="status">Opening your entries…</p>
      {/if}
      <DayPhotos date={diary.draft.date} />
    </div>
    {#if diary.entries?.length > 0}
      <YearShelf
        entries={diary.entries}
        onopen={(next) => leaveFor(() => diary.openEntry(next))}
      />
    {/if}
  </div>
{/if}

<ConfirmDialog
  open={waiting !== null}
  title="Leave without saving?"
  description="What you wrote on this page is not saved yet."
  confirmLabel="Leave"
  cancelLabel="Keep writing"
  onclose={() => (waiting = null)}
  onconfirm={() => {
    waiting();
    waiting = null;
  }}
/>
