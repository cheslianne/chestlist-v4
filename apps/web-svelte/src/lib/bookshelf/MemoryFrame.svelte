<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { MEMORY_STICKERS } from '@chestlist/domain/bookshelf';
  import ClayIcon from '../ui/ClayIcon.svelte';

  /** A photo as an instant print, a postage stamp or a plain print. */
  let { photo, day, size = 'md', index = 0 } = $props();

  const LEAN = [-1.6, 1.2, -0.7, 1.8, -1.1];
  const style = $derived(day.frameStyle ?? 'instant_print');
  const sticker = $derived(MEMORY_STICKERS.find((s) => s.key === day.stickerKey)?.icon);
  const date = $derived(friendlyDate(day.memoryDate, 'short'));
  const alt = $derived(day.caption || `Photo from ${date}`);
  const source = $derived(size === 'lg' ? photo.imageUrl : (photo.thumbUrl ?? photo.imageUrl));
</script>

{#snippet picture()}
  <img src={source} {alt} loading="lazy" decoding="async" draggable="false" />
{/snippet}

<span class="memory" data-frame={style} data-size={size} style:--lean="{LEAN[index % LEAN.length]}deg">
  {#if style === 'postage_stamp'}
    <span class="sk-stamp-wrap">
      <span class="sk-stamp memory__stamp">
        {@render picture()}
        <span class="memory__stamp-date">{date}</span>
      </span>
    </span>
    {#if size === 'lg'}
      <svg class="memory__postmark" viewBox="0 0 90 60" aria-hidden="true">
        <circle cx="28" cy="30" r="23" /><circle cx="28" cy="30" r="17" />
        <path d="M50 18 q8 -6 16 0 t16 0 M50 30 q8 -6 16 0 t16 0 M50 42 q8 -6 16 0 t16 0" />
      </svg>
    {/if}
  {:else if style === 'clean_minimal'}
    <span class="memory__clean">{@render picture()}</span>
  {:else}
    <span class="sk-polaroid memory__print">
      {#if size === 'lg'}<span class="sk-washi memory__tape" aria-hidden="true"></span>{/if}
      <span class="sk-photo-well">{@render picture()}</span>
      <span class="memory__chin font-hand">{size === 'sm' ? '' : day.caption || date}</span>
    </span>
  {/if}
  {#if sticker}
    <span class="memory__sticker" aria-hidden="true">
      <ClayIcon name={sticker} size={size === 'sm' ? 18 : 30} />
    </span>
  {/if}
</span>
