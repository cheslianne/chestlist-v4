<script>
  import { getSpotifyRedirectUri } from '@chestlist/domain/spotify';
  import {
    cancelSpotifyConnect,
    disconnectSpotify,
    getConfiguredSpotifyClientId,
    getSpotifySession,
    startSpotifyConnect,
    subscribeSpotifySession,
  } from '../songs/spotify.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** Optional. Without Spotify, songs play their 30-second preview. */
  let { onclose } = $props();

  const redirectUri = getSpotifyRedirectUri(window.location.origin);
  let account = $state.raw(getSpotifySession());
  let clientId = $state(getConfiguredSpotifyClientId());
  let isWaiting = $state(false);
  const needsId = !getConfiguredSpotifyClientId();

  $effect(() =>
    subscribeSpotifySession(() => {
      account = getSpotifySession();
      if (account) isWaiting = false;
    })
  );

  async function connect() {
    isWaiting = true;
    await act(() => startSpotifyConnect(needsId ? clientId : undefined));
    isWaiting = false;
  }

  function cancel() {
    cancelSpotifyConnect();
    isWaiting = false;
  }

  async function copyAddress() {
    await navigator.clipboard.writeText(redirectUri);
    showToast('Address copied.');
  }
</script>

<Sheet title="Spotify" {onclose}>
  {#if account}
    <p>
      Connected as <strong>{account.displayName || 'your Spotify account'}</strong>,
      {account.isPremium ? 'Premium' : 'Free'}.
    </p>
    <p class="quiet">
      {account.isPremium
        ? 'Diary songs can play any part of the whole song.'
        : 'Whole songs need Spotify Premium. Your songs play their 30-second preview.'}
    </p>
    <KeycapButton variant="porcelain" onclick={disconnectSpotify}>Disconnect</KeycapButton>
  {:else}
    <p>
      With Spotify Premium, a diary song can play any part of the whole song. Without it, songs play
      their 30-second preview.
    </p>
    {#if needsId}
      <Field
        label="Spotify Client ID"
        hint="Paste it once. It comes from your own app on the Spotify developer page."
        autocomplete="off"
        bind:value={clientId}
      />
      <div class="hero-text">
        <p class="quiet">In that Spotify app, set the Redirect URI to:</p>
        <code class="address">{redirectUri}</code>
        <div>
          <button type="button" class="ui-link" onclick={() => act(copyAddress)}>
            Copy address
          </button>
        </div>
      </div>
    {/if}
    <div class="sect__tools">
      <KeycapButton disabled={isWaiting || !clientId.trim()} onclick={connect}>
        {isWaiting ? 'Waiting for Spotify…' : 'Connect Spotify'}
      </KeycapButton>
      {#if isWaiting}<KeycapButton variant="ghost" onclick={cancel}>Cancel</KeycapButton>{/if}
    </div>
  {/if}
</Sheet>
