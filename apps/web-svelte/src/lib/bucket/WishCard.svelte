<script>
  import { BUCKET_CATEGORY_LABEL } from '@chestlist/domain/pursuits';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { bucket } from '../api/bucket.js';
  import { peso } from '../state/peso.js';
  import { changeBucket } from '../stores/pursuits.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import { jarProgress } from './bucket.js';

  let { item, onedit, ondone } = $props();

  const jar = $derived(jarProgress(item, money.goals));
</script>

<article class="sk-card at-card wish">
  <div class="wish__head">
    <Stamp done={false} label="Done: {item.title}" onclick={ondone} />
    <div class="row__main">
      <h3 class="font-display">{item.title}</h3>
      <p class="quiet">
        {BUCKET_CATEGORY_LABEL[item.category]}{item.targetYear ? `, ${item.targetYear}` : ''}
      </p>
    </div>
  </div>
  {#if item.note}<p class="award__note">{item.note}</p>{/if}
  {#if jar}
    <div class="hero-text">
      <div class="split">
        <span>{jar.name}</span>
        <span class="tabular">{peso(jar.saved)} of {peso(jar.target)}</span>
      </div>
      <Meter
        percent={jar.percent}
        label="Saved for {item.title}"
        enamel="var(--c-secondary)"
        text="{Math.round(jar.percent)}%"
      />
    </div>
  {:else if item.costCentavos}
    <p class="quiet">About <span class="tabular">{peso(item.costCentavos)}</span></p>
  {/if}
  <div class="wish__tools">
    <button type="button" class="ui-icon-button" aria-label="Edit {item.title}" onclick={onedit}>
      <Pencil size={17} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <ConfirmButton
      label="Delete {item.title}"
      title="Delete this wish?"
      description="{item.title} is removed from your list for good."
      onconfirm={() => changeBucket(() => bucket.remove(item.id))}
    />
  </div>
</article>
