<script>
  import CircleAlert from '@lucide/svelte/icons/circle-alert';

  let { children } = $props();
</script>

<div class="ui-error" role="alert">
  <CircleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
  <span>{@render children()}</span>
</div>
