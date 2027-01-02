<script>
  import ImageUp from '@lucide/svelte/icons/image-up';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import { vision } from '../api/goals.js';
  import { errorMessage } from '../errors.js';
  import { compressPhoto } from '../photo.js';
  import { showToast } from '../state/toast.svelte.js';
  import { visionYear } from '../stores/year.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Your corkboard photo in a wooden frame (ADR-051). Its private link lasts an hour. */
  let { year } = $props();

  const REFRESH_MS = 45 * 60 * 1000;

  const photo = $derived(visionYear.data?.boardPhotoUrl);
  let input = $state();
  let isSending = $state(false);
  let isOpen = $state(false);
  let error = $state(null);

  $effect(() => {
    const timer = setInterval(() => visionYear.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  });

  async function send(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    isSending = true;
    error = null;
    try {
      const saved = await vision.savePhoto(year, await compressPhoto(file));
      visionYear.patch((board) => ({ ...board, ...saved }));
      showToast('Vision board updated.');
    } catch (problem) {
      error = errorMessage(problem);
    } finally {
      isSending = false;
    }
  }
</script>

<section class="vision" aria-labelledby="vision-title">
  <div class="sect__head">
    <h2 id="vision-title" class="font-display sect__title">{year} vision</h2>
    {#if photo}
      <div class="sect__tools">
        <KeycapButton variant="porcelain" disabled={isSending} onclick={() => input.click()}>
          <ImageUp size={17} strokeWidth={1.75} aria-hidden="true" />
          {isSending ? 'Uploading…' : 'Change photo'}
        </KeycapButton>
      </div>
    {/if}
  </div>
  <input bind:this={input} type="file" accept="image/*" hidden onchange={send} />

  <div class="vision__frame">
    {#if photo}
      <button type="button" class="vision__photo" onclick={() => (isOpen = true)}>
        <img src={photo} alt="My {year} vision board" />
        <span class="vision__open">
          <Maximize2 size={15} strokeWidth={2} aria-hidden="true" /> Open
        </span>
      </button>
    {:else}
      <div class="sk-cork vision__empty">
        <div class="sk-sticky vision__note">
          <ClayIcon name="pin" size={36} />
          <strong>Add your vision board</strong>
          <span>A photo of your corkboard or collage. Only you can see it.</span>
          <KeycapButton disabled={isSending} onclick={() => input.click()}>
            {isSending ? 'Uploading…' : 'Choose a photo'}
          </KeycapButton>
        </div>
      </div>
    {/if}
  </div>
  {#if error}<ErrorNote>{error}</ErrorNote>{/if}
</section>

{#if isOpen}
  <Sheet wide title="{year} vision board" onclose={() => (isOpen = false)}>
    <img class="vision__full" src={photo} alt="My {year} vision board" />
  </Sheet>
{/if}
