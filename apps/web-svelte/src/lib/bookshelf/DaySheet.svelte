<script>
  import {
    BOOK_SPINE_COLORS,
    MAX_MEMORY_CAPTION_LENGTH,
    MAX_PHOTOS_PER_DAY,
    MEMORY_FRAME_STYLES,
    MEMORY_STICKERS,
  } from '@chestlist/domain/bookshelf';
  import { friendlyDate } from '@chestlist/domain/dates';
  import Star from '@lucide/svelte/icons/star';
  import { untrack } from 'svelte';
  import { bookshelf } from '../api/bookshelf.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { changeBook } from '../stores/bookshelf.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import PhotoButton from '../ui/PhotoButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import ColorDots from './ColorDots.svelte';
  import Lightbox from './Lightbox.svelte';
  import MemoryFrame from './MemoryFrame.svelte';

  /** One day of a photo book. Photos save at once; the words and the look save with the button. */
  let { date, day, onclose } = $props();

  const FRAMES = MEMORY_FRAME_STYLES.map(({ id, label }) => ({ value: id, label }));
  const STICKERS = MEMORY_STICKERS.map(({ key, label }) => ({ value: key, label }));
  const COLORS = BOOK_SPINE_COLORS.slice(0, 6);
  let form = $state(
    untrack(() => ({
      accentColor: day?.accentColor ?? COLORS[0].hex,
      stickerKey: day?.stickerKey ?? '',
      frameStyle: day?.frameStyle ?? 'instant_print',
      caption: day?.caption ?? '',
      isFavorite: day?.isFavorite ?? false,
    }))
  );
  let isUploading = $state(false);
  let shownPhoto = $state(null);

  const photos = $derived(day?.photos ?? []);
  const preview = $derived({ ...form, memoryDate: date });
  const fields = () => ({ ...$state.snapshot(form), caption: form.caption.trim() });
  const saveLook = () => bookshelf.saveDay(date, fields());

  async function addPhoto(file) {
    isUploading = true;
    await act(async () => {
      // The day's look is kept first, so a photo never lands on a day that lost its caption.
      await saveLook();
      await bookshelf.addPhoto(date, file);
      await changeBook(() => {});
      showToast('Photo tucked into your book.');
    });
    isUploading = false;
  }

  async function toggleStar() {
    form.isFavorite = !form.isFavorite;
    if (!(await act(() => changeBook(saveLook)))) form.isFavorite = !form.isFavorite;
  }

  async function save() {
    await changeBook(saveLook);
    showToast('Day saved.');
  }

  async function deleteDay(close) {
    await changeBook(() => bookshelf.deleteDay(date));
    close();
    showToast('Day removed from your book.');
  }
</script>

<Sheet
  title={friendlyDate(date)}
  wide
  submitLabel="Save day"
  onsubmit={save}
  {onclose}
>
  <div class="sect__tools">
    <PhotoButton disabled={isUploading || photos.length >= MAX_PHOTOS_PER_DAY} onpick={addPhoto}>
      {isUploading ? 'Adding…' : `Add photo (${photos.length}/${MAX_PHOTOS_PER_DAY})`}
    </PhotoButton>
    <KeycapButton variant="ghost" aria-pressed={form.isFavorite} onclick={toggleStar}>
      <Star
        size={17}
        strokeWidth={1.75}
        fill={form.isFavorite ? 'currentColor' : 'none'}
        aria-hidden="true"
      />
      {form.isFavorite ? 'Favorite' : 'Mark as favorite'}
    </KeycapButton>
  </div>
  {#if photos.length > 0}
    <ul class="photo-strip">
      {#each photos as photo, at (photo.id)}
        <li>
          <button
            type="button"
            class="photo-strip__open"
            aria-label="See photo {at + 1} larger"
            onclick={() => (shownPhoto = at)}
          >
            <MemoryFrame {photo} day={preview} index={at} />
          </button>
          <ConfirmButton
            label="Delete photo {at + 1}"
            title="Delete this photo?"
            description="It is removed from your book for good."
            onconfirm={() => changeBook(() => bookshelf.deletePhoto(photo.id))}
          />
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">No photos on this day yet.</p>
  {/if}
  <TextArea
    label="Caption"
    rows={2}
    hand
    maxlength={MAX_MEMORY_CAPTION_LENGTH}
    bind:value={form.caption}
  />
  <div class="hero-text">
    <h3 class="ui-label">Frame</h3>
    <Segmented
      label="Frame"
      items={FRAMES}
      value={form.frameStyle}
      onchange={(next) => (form.frameStyle = next)}
    />
  </div>
  <SelectField label="Sticker" options={STICKERS} bind:value={form.stickerKey} />
  <ColorDots label="Day color" options={COLORS} bind:value={form.accentColor} />
  {#snippet extra(close)}
    {#if day}
      <ConfirmButton
        title="Delete this day?"
        description="Its photos and caption are removed for good."
        onconfirm={() => deleteDay(close)}
      >
        Delete day
      </ConfirmButton>
    {/if}
  {/snippet}
</Sheet>

{#if shownPhoto !== null}
  <Lightbox {photos} day={preview} start={shownPhoto} onclose={() => (shownPhoto = null)} />
{/if}
