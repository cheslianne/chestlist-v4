<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { bucket } from '../api/bucket.js';
  import { act } from '../stores/act.js';
  import { changeBucket } from '../stores/pursuits.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import PhotoButton from '../ui/PhotoButton.svelte';

  /** A wish that came true, as a print with room for its photo. */
  let { item, onundo } = $props();

  let isUploading = $state(false);

  async function addPhoto(file) {
    isUploading = true;
    await act(() => changeBucket(() => bucket.savePhoto(item.id, file)));
    isUploading = false;
  }
</script>

<article class="done-wish">
  <div class="sk-polaroid done-wish__print">
    <div class="sk-photo-well done-wish__photo">
      {#if item.photoUrl}
        <img src={item.photoUrl} alt={item.title} loading="lazy" />
      {:else}
        <ClayIcon name="star" size={64} />
      {/if}
    </div>
    <h3 class="font-display">{item.title}</h3>
    {#if item.doneOn}<p class="quiet">{friendlyDate(item.doneOn, 'short')}</p>{/if}
  </div>
  <div class="done-wish__tools">
    <PhotoButton disabled={isUploading} onpick={addPhoto}>
      {isUploading ? 'Adding…' : item.photoUrl ? 'Change photo' : 'Add photo'}
    </PhotoButton>
    <ConfirmButton
      label="Delete {item.title}"
      title="Delete this wish?"
      description="{item.title} and its photo are removed for good."
      onconfirm={() => changeBucket(() => bucket.remove(item.id))}
    />
    {#if item.photoUrl}
      <ConfirmButton
        title="Remove this photo?"
        description="The photo of {item.title} is removed for good."
        confirmLabel="Remove"
        onconfirm={() => changeBucket(() => bucket.removePhoto(item.id))}
      >
        Remove photo
      </ConfirmButton>
    {/if}
    <button type="button" class="ui-link" onclick={onundo}>Not done yet</button>
  </div>
</article>
