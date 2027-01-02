<script>
  import { diaryTimesLabel } from '@chestlist/domain/diaryTimes';
  import { errorMessage } from '../errors.js';
  import { plainText } from '../plain-text.js';
  import { session } from '../state/session.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import ClipSheet from '../songs/ClipSheet.svelte';
  import SongCard from '../songs/SongCard.svelte';
  import SongPicker from '../songs/SongPicker.svelte';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { diary } from '../stores/diary.svelte.js';
  import { taste } from '../stores/taste.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import { DIARY_MOODS, DIARY_MOOD_STICKERS, countWords, estimateMood, hashText } from './moods.js';
  import { PRIVACY_NOTE, readMood, readsOnSave } from './read-mood.js';
  import StickerLayer from './StickerLayer.svelte';

  /** The page being written. Optional tools sit under the writing lines (ADR-085). */
  let { entry, ondeleted } = $props();

  const STICKERS = ['🌸', '☕', '🌿', '🌟', '🎀', '✨', '🧸', '🐱', '📖', '☁️', '🥪', '🎨'];
  const TOOLS = [
    { value: 'mood', label: 'Mood' },
    { value: 'song', label: 'Song' },
    { value: 'stickers', label: 'Stickers' },
    { value: 'place', label: 'Place' },
  ];
  const draft = $derived(diary.draft);
  let tool = $state(null);
  let isSaving = $state(false);
  let isReading = $state(false);
  let notice = $state(null);
  let sheet = $state(null);

  const words = $derived(countWords(draft.content));
  const times = $derived(entry && plainText(diaryTimesLabel(entry.createdAt, entry.updatedAt)));
  const summary = $derived(
    draft.reading?.hash === hashText(draft.content) ? draft.reading.summary : null
  );
  const reader = () => ({
    userId: session.userId,
    personalContext: taste.data?.profile.personalContext,
  });

  /** While typing, only a guess made on this device. Nothing is sent. */
  function onwrite() {
    notice = null;
    if (draft.moodSource === 'user') return;
    if (words >= 3) {
      draft.mood = estimateMood(draft.content);
      draft.moodSource = 'estimate';
    }
  }

  function applyReading({ mood, ...reading }) {
    draft.reading = reading;
    if (draft.moodSource === 'user') return;
    draft.mood = mood;
    draft.moodSource = 'ai';
  }

  async function read() {
    const id = draft.id;
    isReading = true;
    notice = null;
    try {
      const found = await readMood(draft.content, reader());
      if (diary.draft?.id === id) applyReading(found);
    } catch (problem) {
      notice = errorMessage(problem);
    }
    isReading = false;
  }

  function useReading() {
    draft.moodSource = 'auto';
    void read();
  }

  /** The entry is saved first. Its mood is read after, so a slow answer never holds up saving. */
  async function save() {
    if (isSaving || !draft.content.trim()) return;
    isSaving = true;
    const isNew = draft.isNew;
    let saved = null;
    const ok = await act(async () => {
      saved = await diary.save(draft);
    });
    isSaving = false;
    if (!ok) return;
    draft.isNew = false;
    showToast(isNew ? 'Entry saved.' : 'Entry updated.');
    const isRead = draft.reading?.hash === hashText(draft.content);
    if (isRead || draft.moodSource === 'user' || !readsOnSave(session.userId) || words < 3) return;
    await read();
    const isSame = diary.draft?.id === saved.id && diary.draft.content.trim() === saved.content;
    if (isSame && draft.moodSource === 'ai') await diary.save(draft).catch(() => {});
  }

  function pickMood(mood) {
    draft.mood = mood;
    draft.moodSource = 'user';
  }

  function addSticker(key) {
    const at = draft.stickers.length;
    draft.stickers = [
      ...draft.stickers,
      { id: crypto.randomUUID(), key, x: 72 - ((at * 17) % 50), y: 30 + ((at * 13) % 45), rotation: -5 },
    ];
  }

  async function findSongs() {
    await taste.load(session.userId);
    if (taste.data) sheet = 'songs';
    else showToast(taste.error);
  }

  function pickSong(song) {
    draft.attachedSong = song;
    tool = 'song';
    sheet = 'clip';
  }

  function keepClip(song) {
    draft.attachedSong = song;
    showToast('Save your entry to keep the song.');
  }
</script>

<section class="sk-card diary-page" aria-label={draft.isNew ? 'New entry' : 'Diary entry'}>
  <span class="sk-washi diary-page__tape" aria-hidden="true"></span>
  <div class="sk-lined-paper paper">
    <header class="paper__head">
      <input
        type="date"
        class="chest-input paper__date"
        aria-label="Date of this entry"
        max={clock.today}
        value={draft.date}
        onchange={(event) => (draft.date = event.currentTarget.value || draft.date)}
      />
      <button
        type="button"
        class="ui-chip mood-chip"
        aria-expanded={tool === 'mood'}
        onclick={() => (tool = tool === 'mood' ? null : 'mood')}
      >
        <MoodSticker mood={DIARY_MOOD_STICKERS[draft.mood]} size={32} />
        <span class="sr-only">Mood:</span>
        {draft.mood}
      </button>
    </header>
    <textarea
      class="paper__text font-hand"
      aria-label="Diary entry"
      placeholder="What happened today?"
      spellcheck="true"
      bind:value={draft.content}
      oninput={onwrite}
    ></textarea>
    {#if draft.location.trim()}<p class="paper__place font-hand">{draft.location}</p>{/if}
    <StickerLayer bind:stickers={draft.stickers} />
  </div>

  <div class="paper-tools">
    <div class="split quiet">
      <span class="tabular">{words} {words === 1 ? 'word' : 'words'}</span>
      <span>{times ?? ''}</span>
    </div>
    <div class="paper-tools__main">
      <KeycapButton disabled={isSaving || !draft.content.trim()} onclick={save}>
        {isSaving ? 'Saving…' : draft.isNew ? 'Save entry' : 'Update entry'}
      </KeycapButton>
      {#if !draft.isNew}
        <ConfirmButton
          title="Delete this entry?"
          description="It is removed for good and cannot be brought back."
          onconfirm={ondeleted}
        >
          Delete
        </ConfirmButton>
      {/if}
    </div>
    <div class="ui-chips" role="group" aria-label="Add to this entry">
      {#each TOOLS as option (option.value)}
        <button
          type="button"
          class="ui-chip"
          aria-expanded={tool === option.value}
          aria-pressed={tool === option.value}
          onclick={() => (tool = tool === option.value ? null : option.value)}
        >
          {option.label}
        </button>
      {/each}
    </div>

    {#if tool === 'mood'}
      <div class="mood-tray" role="group" aria-label="Mood of this entry">
        {#each DIARY_MOODS as { mood, sticker } (mood)}
          <button
            type="button"
            class="ui-chip mood-chip"
            aria-pressed={draft.mood === mood}
            onclick={() => pickMood(mood)}
          >
            <MoodSticker mood={sticker} size={32} />
            {mood}
          </button>
        {/each}
      </div>
      <div class="sect__tools">
        <KeycapButton variant="porcelain" disabled={isReading || words < 3} onclick={useReading}>
          {isReading ? 'Reading your entry…' : 'Read my entry'}
        </KeycapButton>
      </div>
      {#if summary}<p>{summary}</p>{/if}
      <p class="quiet">{PRIVACY_NOTE}</p>
    {:else if tool === 'stickers'}
      <div class="sticker-tray" role="group" aria-label="Stickers">
        {#each STICKERS as key (key)}
          <button
            type="button"
            class="sk-key sk-btn-porcelain"
            aria-label="Add {key} sticker"
            onclick={() => addSticker(key)}
          >
            {key}
          </button>
        {/each}
      </div>
      <p class="quiet">Drag a sticker to move it. Tap it to turn or remove it.</p>
    {:else if tool === 'place'}
      <Field
        label="Place"
        maxlength="80"
        placeholder="Where were you?"
        hint="Only what you type here. Chestlist never looks up where you are."
        bind:value={draft.location}
      />
    {:else if tool === 'song' && !draft.attachedSong}
      <div class="sect__tools">
        <KeycapButton variant="porcelain" disabled={taste.isLoading} onclick={findSongs}>
          Find songs for this entry
        </KeycapButton>
      </div>
      <p class="quiet">{PRIVACY_NOTE}</p>
    {/if}
    {#if notice}<p class="quiet" role="status">{notice}</p>{/if}

    {#if draft.attachedSong}
      <SongCard
        song={draft.attachedSong}
        id="entry-{draft.id}"
        onedit={() => (sheet = 'clip')}
        onchange={findSongs}
        onremove={() => (draft.attachedSong = null)}
      />
    {/if}
  </div>
</section>

{#if sheet === 'songs'}
  <SongPicker
    content={draft.content}
    mood={draft.mood}
    reading={draft.reading}
    onpick={pickSong}
    onclose={() => sheet === 'songs' && (sheet = null)}
  />
{:else if sheet === 'clip'}
  <ClipSheet song={draft.attachedSong} onsave={keepClip} onclose={() => (sheet = null)} />
{/if}
