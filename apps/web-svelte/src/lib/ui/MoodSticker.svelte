<script>
  /** The bunny sticker for a check-in mood. The mood's name is always written beside it. */
  let { mood, size = 30 } = $props();
</script>

<img
  class="mood-sticker"
  src="/moods/{mood}.webp"
  width={size}
  height={size}
  alt=""
  loading="lazy"
  decoding="async"
  draggable="false"
/>
