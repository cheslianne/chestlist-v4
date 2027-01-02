<script>
  import KeycapButton from './KeycapButton.svelte';

  /** A button that opens the photo chooser. `onpick(file)` gets the chosen photo. */
  let { onpick, variant = 'porcelain', children, ...rest } = $props();

  let input = $state();

  function choose(event) {
    const [file] = event.currentTarget.files;
    event.currentTarget.value = '';
    if (file) onpick(file);
  }
</script>

<input
  bind:this={input}
  type="file"
  accept="image/*"
  class="sr-only"
  tabindex="-1"
  aria-hidden="true"
  onchange={choose}
/>
<KeycapButton {variant} onclick={() => input.click()} {...rest}>{@render children()}</KeycapButton>
