<script>
  import KeycapButton from './KeycapButton.svelte';
  import TactileCard from './TactileCard.svelte';

  /** Shows its content when `data` is here, a quiet placeholder while it loads, or what went wrong. */
  let { data, error, retry, label = 'this page', children } = $props();
</script>

{#if data}
  {@render children(data)}
{:else if error}
  <TactileCard class="load-problem" role="alert">
    <h2 class="font-display">Could not open {label}</h2>
    <p>{error}</p>
    <KeycapButton onclick={retry}>Try again</KeycapButton>
  </TactileCard>
{:else}
  <div class="load-wait" role="status">
    <span class="sr-only">Opening {label}…</span>
    <div class="sk-card load-wait__card" aria-hidden="true"></div>
    <div class="sk-card load-wait__card" aria-hidden="true"></div>
  </div>
{/if}
