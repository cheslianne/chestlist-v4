<script>
  import { findChorusStartSec, mapLyricTimeToPreviewSec } from '@chestlist/domain/lyrics';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import { onDestroy, untrack } from 'svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { CLIP_LENGTHS, PREVIEW_SECONDS, clipWindow, clockText, moveClip, waveform } from './clip.js';
  import { canPlayFull, player } from './player.svelte.js';
  import { songLyrics } from './songs.js';
  import { resolveSpotifyTrack } from './spotify.js';

  /** Picks the part of a song to keep: from the whole song with Premium, else from the preview. */
  let { song, onsave, onclose } = $props();

  const ID = 'clip-sheet';
  const MAX_LYRIC = 220;
  const STYLES = [
    { value: 'card', label: 'Record' },
    { value: 'lyric', label: 'Lyric' },
    { value: 'minimal', label: 'Small' },
  ];
  const original = untrack(() => song);
  const bars = waveform(`${original.title}${original.artist}`);

  let track = $state.raw(null);
  let lyrics = $state.raw(null);
  const isFull = $derived(track !== null);
  const total = $derived(isFull ? track.durationMs / 1000 : PREVIEW_SECONDS);
  const before = clipWindow(original, PREVIEW_SECONDS, false);
  let length = $state(original.clipStartSec == null ? 15 : Math.round(before.end - before.start));
  let start = $state(before.start);
  let lyric = $state(original.relatableLyric ?? null);
  let lyricTime = $state(original.lyricTimestampSec ?? null);
  let style = $state(original.clipStyle ?? 'card');

  const isPlaying = $derived(player.id === ID);
  const clip = $derived({
    ...original,
    previewUrl: original.previewUrl,
    ...(track && { spotifyUri: track.uri, durationMs: track.durationMs }),
    clipSource: isFull ? 'spotify' : 'preview',
    clipStartSec: start,
    clipEndSec: start + length,
    clipStyle: style,
    relatableLyric: lyric,
    lyricTimestampSec: lyricTime,
  });

  async function prepare() {
    const [found, words] = await Promise.all([
      canPlayFull() ? resolveSpotifyTrack(original.title, original.artist) : null,
      songLyrics(original),
    ]);
    if (found?.uri && found.durationMs) {
      track = found;
      const saved = original.clipSource === 'spotify' ? original.clipStartSec : null;
      start = moveClip(
        saved ?? findChorusStartSec(words.lines) ?? 0,
        length,
        found.durationMs / 1000
      );
    }
    lyrics = words;
  }
  void prepare();
  onDestroy(() => player.id === ID && player.stop());

  function move(next) {
    start = moveClip(next, length, total);
    if (isPlaying) player.stop();
  }

  function setLength(next) {
    length = next;
    move(start);
  }

  function pickLyric(line) {
    if (lyric === line.text) {
      lyric = null;
      lyricTime = null;
      return;
    }
    lyric = line.text.slice(0, MAX_LYRIC);
    lyricTime = line.timeSec;
    if (line.timeSec !== null) {
      move(isFull ? line.timeSec : mapLyricTimeToPreviewSec(line.timeSec, original.durationMs / 1000));
    }
  }

  async function save() {
    onsave($state.snapshot(clip));
  }
</script>

<Sheet
  title="Pick a part"
  description="{original.title}, {original.artist}"
  submitLabel="Keep this part"
  onsubmit={save}
  {onclose}
>
  <div class="scrub" style:--from="{(start / total) * 100}%" style:--size="{(length / total) * 100}%">
    <div class="scrub__bars" aria-hidden="true">
      {#each bars as height, at (at)}<span style:block-size="{height}%"></span>{/each}
    </div>
    <span class="scrub__window" aria-hidden="true"></span>
    <input
      type="range"
      class="scrub__range"
      aria-label="Where the clip starts"
      aria-valuetext="{clockText(start)} to {clockText(start + length)}"
      min="0"
      max={Math.max(0, total - length)}
      step="1"
      value={start}
      oninput={(event) => move(Number(event.currentTarget.value))}
    />
  </div>
  <div class="split">
    <KeycapButton variant="porcelain" onclick={() => player.toggle(ID, clip)}>
      {#if isPlaying}
        <Pause size={17} strokeWidth={2} aria-hidden="true" /> Pause
      {:else}
        <Play size={17} strokeWidth={2} aria-hidden="true" /> Listen
      {/if}
    </KeycapButton>
    <span class="tabular">{clockText(start)} to {clockText(start + length)}</span>
  </div>
  {#if !isFull}
    <p class="quiet">This is the 30-second preview. Spotify Premium can use the whole song.</p>
  {/if}
  <div class="hero-text">
    <h3 class="ui-label">Length</h3>
    <Segmented
      label="Clip length"
      items={CLIP_LENGTHS.map((value) => ({ value, label: `${value} sec` }))}
      value={length}
      onchange={setLength}
    />
  </div>
  <div class="hero-text">
    <h3 class="ui-label">Look</h3>
    <Segmented label="Look" items={STYLES} value={style} onchange={(next) => (style = next)} />
  </div>
  <div class="hero-text">
    <h3 class="ui-label">A line that fits</h3>
    {#if !lyrics}
      <p class="quiet" role="status">Looking for the words…</p>
    {:else if lyrics.lines.length === 0}
      <p class="quiet">The words of this song were not found.</p>
    {:else}
      <div class="lyrics scroll-box" role="group" aria-label="Lyrics">
        {#each lyrics.lines as line, at (at)}
          {#if line.text.trim()}
            <button
              type="button"
              class="lyrics__line"
              aria-pressed={lyric === line.text}
              onclick={() => pickLyric(line)}
            >
              {line.text}
            </button>
          {/if}
        {/each}
      </div>
    {/if}
  </div>
</Sheet>
