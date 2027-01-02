<script>
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import { onDestroy } from 'svelte';
  import { buildSpotifySearchUrl } from '@chestlist/domain/songs';
  import { PREVIEW_SECONDS, clipWindow, clockText } from './clip.js';
  import { canPlayFull, player } from './player.svelte.js';
  import Vinyl from './Vinyl.svelte';

  /** The song kept with a diary entry. */
  let { song, id, onedit, onchange, onremove } = $props();

  const isPlaying = $derived(player.id === id);
  const isFull = $derived(song.clipSource === 'spotify' && canPlayFull());
  const clip = $derived(
    clipWindow(song, isFull ? song.durationMs / 1000 : PREVIEW_SECONDS, isFull)
  );
  const share = $derived(
    isPlaying ? Math.min(1, Math.max(0, (player.position - clip.start) / (clip.end - clip.start))) : 0
  );
  const style = $derived(song.clipStyle ?? 'card');

  onDestroy(() => isPlaying && player.stop());
</script>

<div class="song" data-style={style}>
  {#if style !== 'minimal'}<Vinyl {song} playing={isPlaying} />{/if}
  <div class="song__words">
    {#if style === 'lyric' && song.relatableLyric}
      <blockquote class="song__lyric font-display">{song.relatableLyric}</blockquote>
    {/if}
    <p><strong>{song.title}</strong></p>
    <p class="quiet">{song.artist}</p>
    <div class="song__play">
      <button
        type="button"
        class="sk-key sk-btn song__button"
        aria-label="{isPlaying ? 'Pause' : 'Play'} {song.title}"
        onclick={() => player.toggle(id, song)}
      >
        {#if isPlaying}
          <Pause size={18} strokeWidth={2} aria-hidden="true" />
        {:else}
          <Play size={18} strokeWidth={2} aria-hidden="true" />
        {/if}
      </button>
      <span class="chest-meter song__bar" aria-hidden="true">
        <span class="chest-meter__fill sk-enamel" style:--enamel="var(--c-primary)" style:inline-size="{share * 100}%"></span>
      </span>
      <span class="quiet tabular">{clockText(clip.end - clip.start)}</span>
    </div>
    <div class="song__tools">
      {#if onedit}<button type="button" class="ui-link" onclick={onedit}>Edit clip</button>{/if}
      {#if onchange}<button type="button" class="ui-link" onclick={onchange}>Change</button>{/if}
      <a
        class="ui-link"
        href={song.externalUrl ?? buildSpotifySearchUrl(song.title, song.artist)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open full <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
      </a>
      {#if onremove}
        <button type="button" class="ui-link ui-link--danger" onclick={onremove}>Remove</button>
      {/if}
    </div>
  </div>
</div>
