<script>
  import Heart from '@lucide/svelte/icons/heart';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import ThumbsDown from '@lucide/svelte/icons/thumbs-down';
  import { onDestroy, untrack } from 'svelte';
  import { errorMessage } from '../errors.js';
  import { act } from '../stores/act.js';
  import { rateSong, saveSongLanguage, taste } from '../stores/taste.svelte.js';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { SONG_LANGUAGES } from './languages.js';
  import { player } from './player.svelte.js';
  import { instantSongs, searchSongs, suggestSongs, toAttachedSong, trendingSongs } from './songs.js';

  /** Songs for one diary entry. Some show at once, and better ones follow from the server. */
  let { content, mood, reading, onpick, onclose } = $props();

  const LISTS = [
    { value: 'for-you', label: 'For you' },
    { value: 'trending', label: 'Trending in PH' },
  ];
  const SEARCH_AFTER_MS = 280;

  const entry = untrack(() => ({ content, mood, reading }));
  let list = $state('for-you');
  let language = $state(taste.data.language);
  let search = $state('');
  let songs = $state.raw([]);
  let isLoading = $state(false);
  let error = $state(null);
  let seen = [];
  let turn = 0;

  const liked = $derived(
    new Set(taste.data?.feedback.filter((f) => f.action === 'liked').map((f) => f.trackId))
  );

  async function show(read) {
    const mine = ++turn;
    isLoading = true;
    error = null;
    try {
      const found = await read();
      if (mine === turn) songs = found;
    } catch (problem) {
      if (mine === turn) error = errorMessage(problem);
    }
    if (mine === turn) isLoading = false;
  }

  function suggest({ isFresh = false } = {}) {
    if (!isFresh) songs = instantSongs({ ...entry, language, feedback: taste.data.feedback });
    else seen = [...seen, ...songs.map((song) => song.title)];
    return show(() => suggestSongs({ ...entry, language, taste: taste.data, exclude: seen }));
  }

  function openList(next) {
    list = next;
    search = '';
    player.stop();
    if (next === 'for-you') return suggest();
    songs = [];
    return show(trendingSongs);
  }

  function changeLanguage(next) {
    language = next;
    void act(() => saveSongLanguage(next));
    void suggest();
  }

  $effect(() => {
    const text = search.trim();
    if (!text) return undefined;
    const timer = setTimeout(() => show(() => searchSongs(text)), SEARCH_AFTER_MS);
    return () => clearTimeout(timer);
  });
  untrack(() => void suggest());
  onDestroy(() => player.stop());

  const rate = (song, action) =>
    act(async () => {
      await rateSong(song, action, entry.mood);
      if (action === 'disliked') songs = songs.filter((other) => other.id !== song.id);
    });

  function pick(song, close) {
    void act(() => rateSong(song, 'picked', entry.mood));
    onpick(toAttachedSong(song));
    close();
  }
</script>

<Sheet title="Find a song" wide {onclose}>
  {#snippet children(close)}
    <div class="ui-form">
      <Field
        label="Search"
        type="search"
        placeholder="Song or artist"
        autocomplete="off"
        bind:value={search}
        oninput={(event) => !event.currentTarget.value.trim() && openList(list)}
      />
      {#if !search.trim()}
        <div class="song-tools">
          <Segmented label="List" items={LISTS} value={list} onchange={openList} />
          {#if list === 'for-you'}
            <SelectField
              label="Language"
              quiet
              options={SONG_LANGUAGES}
              bind:value={() => language, changeLanguage}
            />
          {/if}
        </div>
      {/if}
      {#if error}<ErrorNote>{error}</ErrorNote>{/if}
      <ul class="rows" aria-busy={isLoading}>
        {#each songs as song (song.id)}
          {@render row(song, close)}
        {/each}
      </ul>
      {#if isLoading}
        <p class="quiet" role="status">Finding songs…</p>
      {:else if songs.length === 0 && !error}
        <p class="empty">No songs found. Try another name.</p>
      {/if}
      {#if list === 'for-you' && !search.trim()}
        <KeycapButton
          variant="porcelain"
          disabled={isLoading}
          onclick={() => suggest({ isFresh: true })}
        >
          Show other songs
        </KeycapButton>
      {/if}
    </div>
  {/snippet}
</Sheet>

{#snippet row(song, close)}
  <li class="row song-row">
    <button
      type="button"
      class="song-row__cover"
      style:--cover={song.coverColor}
      aria-label="{player.id === song.id ? 'Pause' : 'Play'} {song.title}"
      onclick={() => player.toggle(song.id, { ...song, clipStartSec: null })}
    >
      {#if song.artworkUrl}
        <img src={song.artworkUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
      {/if}
      <span class="song-row__play">
        {#if player.id === song.id}
          <Pause size={18} strokeWidth={2} aria-hidden="true" />
        {:else}
          <Play size={18} strokeWidth={2} aria-hidden="true" />
        {/if}
      </span>
    </button>
    <span class="row__main">
      <strong>{song.title}</strong>
      <span class="row__sub">{song.artist}</span>
      {#if song.whyItFits}<span class="row__sub">{song.whyItFits}</span>{/if}
    </span>
    <span class="row__end">
      <button
        type="button"
        class="ui-icon-button"
        aria-label="Love {song.title}"
        aria-pressed={liked.has(song.id)}
        onclick={() => rate(song, 'liked')}
      >
        <Heart
          size={18}
          strokeWidth={1.75}
          fill={liked.has(song.id) ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        class="ui-icon-button"
        aria-label="{song.title} is not for me"
        onclick={() => rate(song, 'disliked')}
      >
        <ThumbsDown size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <KeycapButton variant="porcelain" aria-label="Add {song.title}" onclick={() => pick(song, close)}>
        Add
      </KeycapButton>
    </span>
  </li>
{/snippet}
