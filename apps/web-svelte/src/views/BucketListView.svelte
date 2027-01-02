<script>
  import { BUCKET_CATEGORY_LABEL } from '@chestlist/domain/pursuits';
  import { bucket } from '../lib/api/bucket.js';
  import { byYear } from '../lib/bucket/bucket.js';
  import BucketSheet from '../lib/bucket/BucketSheet.svelte';
  import DoneWish from '../lib/bucket/DoneWish.svelte';
  import WishCard from '../lib/bucket/WishCard.svelte';
  import { session } from '../lib/state/session.svelte.js';
  import { showToast } from '../lib/state/toast.svelte.js';
  import { act } from '../lib/stores/act.js';
  import { clock } from '../lib/stores/clock.svelte.js';
  import { bucketItems, changeBucket } from '../lib/stores/pursuits.svelte.js';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';
  import Loaded from '../lib/ui/Loaded.svelte';
  import Medallion from '../lib/ui/Medallion.svelte';
  import Meter from '../lib/ui/Meter.svelte';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space } = $props();

  let category = $state(null);
  /** The wish in the form, or an empty one for a new wish. */
  let editing = $state.raw(null);
  void bucketItems.load(session.userId);

  async function setDone(item, done) {
    const doneOn = done ? clock.today : null;
    const ok = await act(() => changeBucket(() => bucket.save(item.id, { done, doneOn })));
    if (ok && done) showToast(`You did it: ${item.title}. Add a photo when you're ready.`);
  }
</script>

<SpaceHeader {space} />

<div id="space-panel" class="space-panel">
  <Loaded
    data={bucketItems.data}
    error={bucketItems.error}
    retry={() => bucketItems.refresh()}
    label="your bucket list"
  >
    {#snippet children(all)}
      {const kinds = $derived([...new Set(all.map((item) => item.category))])}
      {const shown = $derived(all.filter((item) => !category || item.category === category))}
      {const open = $derived(byYear(shown.filter((item) => !item.done)))}
      {const done = $derived(
        shown
          .filter((item) => item.done)
          .sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? ''))
      )}
      {const doneCount = $derived(all.filter((item) => item.done).length)}
      {#if all.length === 0}
        <section class="sk-card at-card space-empty">
          <Medallion icon={space.icon} size={88} />
          <h2 class="font-display">What do you want to do one day?</h2>
          <p>A trip, a skill, a small dare. Big or small, write the first one down.</p>
          <KeycapButton onclick={() => (editing = {})}>Add to my list</KeycapButton>
        </section>
      {:else}
        <section class="sk-card at-card sect" aria-label="Progress">
          <div class="sect__head">
            <p>
              <strong class="figure tabular">{doneCount}</strong> of {all.length} done
            </p>
            <KeycapButton onclick={() => (editing = {})}>Add to my list</KeycapButton>
          </div>
          <Meter
            percent={(doneCount / all.length) * 100}
            label="Bucket list"
            text="{doneCount} of {all.length} done"
          />
          {#if kinds.length > 1}
            <div class="ui-chips" role="group" aria-label="Filter by kind">
              <button
                type="button"
                class="ui-chip"
                aria-pressed={category === null}
                onclick={() => (category = null)}
              >
                All
              </button>
              {#each kinds as kind (kind)}
                <button
                  type="button"
                  class="ui-chip"
                  aria-pressed={category === kind}
                  onclick={() => (category = category === kind ? null : kind)}
                >
                  {BUCKET_CATEGORY_LABEL[kind]}
                </button>
              {/each}
            </div>
          {/if}
        </section>

        {#if open.length > 0}
          <div class="wishes">
            {#each open as item (item.id)}
              <WishCard
                {item}
                onedit={() => (editing = item)}
                ondone={() => setDone(item, true)}
              />
            {/each}
          </div>
        {/if}
        {#if done.length > 0}
          <section class="sect" aria-labelledby="done-title">
            <h2 id="done-title" class="font-display sect__title">Done</h2>
            <div class="done-wishes">
              {#each done as item (item.id)}
                <DoneWish {item} onundo={() => setDone(item, false)} />
              {/each}
            </div>
          </section>
        {/if}
      {/if}
    {/snippet}
  </Loaded>
</div>

{#if editing}
  <BucketSheet item={editing.id ? editing : null} onclose={() => (editing = null)} />
{/if}
