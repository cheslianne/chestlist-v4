<script>
  import {
    ACHIEVEMENT_KINDS,
    MAX_ACHIEVEMENT_NOTE,
    MAX_ACHIEVEMENT_TITLE,
    normalizeProofUrl,
  } from '@chestlist/domain/achievementsCravings';
  import { untrack } from 'svelte';
  import { achievementsApi } from '../api/achievements.js';
  import { UserSafeError, errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { achievements } from '../stores/achievements.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import Field from '../ui/Field.svelte';
  import PhotoButton from '../ui/PhotoButton.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';

  let { item, onsaved, onclose } = $props();

  const KINDS = ACHIEVEMENT_KINDS.map(({ key, label }) => ({ value: key, label }));
  let form = $state(
    untrack(() => ({
      title: item?.title ?? '',
      kind: item?.kind ?? 'certificate',
      achievedOn: item?.achievedOn ?? clock.today,
      proofUrl: item?.proofUrl ?? '',
      note: item?.note ?? '',
    }))
  );
  let photo = $state.raw(null);
  let isPhotoRemoved = $state(false);
  const hasPhoto = $derived(Boolean(item?.proofPhotoUrl) && !isPhotoRemoved);

  async function save() {
    const title = form.title.trim();
    if (!title) throw new UserSafeError('Give it a name, like "Google UX Certificate".');
    const proofUrl = normalizeProofUrl(form.proofUrl);
    if (proofUrl === 'invalid') throw new UserSafeError('The link must start with https://');
    const saved = await achievementsApi.save(item?.id, {
      ...form,
      title,
      proofUrl,
      note: form.note.trim() || null,
    });
    let message = item ? 'Achievement updated.' : 'It is on your shelf. Well done!';
    try {
      if (photo) await achievementsApi.savePhoto(saved.id, photo);
      else if (isPhotoRemoved) await achievementsApi.removePhoto(saved.id);
    } catch (error) {
      message = `Saved, but the photo didn't upload. ${errorMessage(error)}`;
    }
    await achievements.refresh();
    onsaved(saved);
    showToast(message);
  }
</script>

<Sheet
  title={item ? 'Edit achievement' : 'Add an achievement'}
  submitLabel={item ? 'Save changes' : 'Put it on the shelf'}
  onsubmit={save}
  {onclose}
>
  <Field label="What did you achieve?" maxlength={MAX_ACHIEVEMENT_TITLE} bind:value={form.title} />
  <div class="ui-pair">
    <SelectField label="Kind" options={KINDS} bind:value={form.kind} />
    <Field label="Date" type="date" max={clock.today} bind:value={form.achievedOn} />
  </div>
  <Field
    label="Link to proof"
    type="url"
    inputmode="url"
    placeholder="https://"
    hint="Optional. It must start with https://"
    bind:value={form.proofUrl}
  />
  <TextArea label="Note" rows={3} maxlength={MAX_ACHIEVEMENT_NOTE} bind:value={form.note} />
  <div class="sect__tools">
    <PhotoButton onpick={(file) => (photo = file)}>
      {photo || hasPhoto ? 'Change photo' : 'Add a photo'}
    </PhotoButton>
    {#if photo}
      <span class="quiet">{photo.name}</span>
    {:else if hasPhoto}
      <button type="button" class="ui-link ui-link--danger" onclick={() => (isPhotoRemoved = true)}>
        Remove photo
      </button>
    {/if}
  </div>
</Sheet>
