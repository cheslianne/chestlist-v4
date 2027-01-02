<script>
  import {
    CURATED_ARTIST_SUGGESTIONS,
    CURATED_GENRE_SUGGESTIONS,
    parsePastedFavorites,
  } from '@chestlist/domain/songs';
  import { showToast } from '../state/toast.svelte.js';
  import { clearSongFeedback, saveTasteProfile, taste } from '../stores/taste.svelte.js';
  import { ratedSongs } from '../songs/songs.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';

  let { onclose } = $props();

  const LISTS = [
    {
      key: 'favoriteArtists',
      label: 'Artists you love',
      hint: 'One per line.',
      max: 30,
      ideas: CURATED_ARTIST_SUGGESTIONS,
    },
    {
      key: 'favoriteGenres',
      label: 'Kinds of music',
      hint: 'One per line.',
      max: 20,
      ideas: CURATED_GENRE_SUGGESTIONS,
    },
    { key: 'favoriteSongs', label: 'Songs on repeat', hint: 'You can paste a list.', max: 40 },
    { key: 'avoidVibes', label: 'What to skip', hint: 'Artists, genres or moods.', max: 20 },
  ];
  const IDEAS_SHOWN = 8;
  const { profile } = taste.data;
  let text = $state(Object.fromEntries(LISTS.map(({ key }) => [key, profile[key].join('\n')])));
  let personalContext = $state(profile.personalContext);

  const has = (key, idea) =>
    parsePastedFavorites(text[key], 99).some((item) => item.toLowerCase() === idea.toLowerCase());
  const add = (key, idea) => (text[key] = [text[key].trim(), idea].filter(Boolean).join('\n'));
  const liked = $derived(ratedSongs(taste.data.feedback, ['liked', 'picked'], 120).length);
  const disliked = $derived(ratedSongs(taste.data.feedback, ['disliked'], 120).length);

  async function save() {
    const lists = LISTS.map(({ key, max }) => [key, parsePastedFavorites(text[key], max)]);
    await saveTasteProfile({
      ...Object.fromEntries(lists),
      personalContext: personalContext.trim(),
    });
    showToast('Song taste saved.');
  }
</script>

<Sheet
  title="Song taste"
  description="Used to pick songs for your diary entries."
  submitLabel="Save taste"
  onsubmit={save}
  {onclose}
>
  {#each LISTS as { key, label, hint, ideas = [] } (key)}
    {const left = $derived(ideas.filter((idea) => !has(key, idea)).slice(0, IDEAS_SHOWN))}
    <div class="hero-text">
      <TextArea {label} {hint} rows={3} bind:value={text[key]} />
      {#if left.length > 0}
        <div class="ui-chips" role="group" aria-label="Ideas: {label}">
          {#each left as idea (idea)}
            <button type="button" class="ui-chip" onclick={() => add(key, idea)}>{idea}</button>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
  <TextArea
    label="Anything else?"
    hint="For example, that you like slow songs on rainy days."
    rows={2}
    maxlength="500"
    bind:value={personalContext}
  />
  {#if liked + disliked > 0}
    <div class="split">
      <span>{liked} liked, {disliked} not for you</span>
      <ConfirmButton
        title="Forget your song answers?"
        description="The songs you loved or skipped no longer shape new picks. Your lists above stay."
        confirmLabel="Forget them"
        onconfirm={clearSongFeedback}
      >
        Start over
      </ConfirmButton>
    </div>
  {/if}
</Sheet>
