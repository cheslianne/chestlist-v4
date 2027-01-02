<script>
  import { completeSpotifyCallback } from '../lib/songs/spotify.js';
  import Crest from '../lib/ui/Crest.svelte';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';

  /** Where Spotify's sign-in page comes back to. */
  const HOME_AFTER_MS = 900;
  const isPopup = Boolean(window.opener && !window.opener.closed);
  let result = $state.raw(null);

  const leave = () => (isPopup ? window.close() : window.location.replace('/'));

  void completeSpotifyCallback().then((answer) => {
    result = answer;
    if (answer.ok && !isPopup) setTimeout(leave, HOME_AFTER_MS);
  });
</script>

<main class="opening chest-app-canvas">
  <Crest size={72} />
  <div class="hero-text" role="status">
    {#if !result}
      <h1 class="font-display sect__title">Connecting Spotify…</h1>
    {:else if result.ok}
      <h1 class="font-display sect__title">Spotify is connected</h1>
      <p>
        Connected as {result.displayName || 'your Spotify account'}.
        {result.isPremium ? '' : 'Whole songs need Spotify Premium.'}
      </p>
    {:else}
      <h1 class="font-display sect__title">Spotify did not connect</h1>
      <p>{result.error || 'Could not finish Spotify sign-in.'}</p>
    {/if}
  </div>
  {#if result}
    <KeycapButton onclick={leave}>{isPopup ? 'Close window' : 'Back to Chestlist'}</KeycapButton>
  {/if}
</main>
