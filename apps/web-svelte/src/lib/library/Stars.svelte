<script>
  import Star from '@lucide/svelte/icons/star';

  /** One to five stars. Tapping the current number again clears it. */
  let { value, onpick } = $props();
</script>

<div class="stars" role="group" aria-label="Your rating">
  {#each [1, 2, 3, 4, 5] as count (count)}
    <button
      type="button"
      class="ui-icon-button"
      aria-label="{count} {count === 1 ? 'star' : 'stars'}"
      aria-pressed={value === count}
      onclick={() => onpick(value === count ? null : count)}
    >
      <Star
        size={22}
        strokeWidth={1.75}
        fill={count <= (value ?? 0) ? 'currentColor' : 'none'}
        aria-hidden="true"
      />
    </button>
  {/each}
</div>
