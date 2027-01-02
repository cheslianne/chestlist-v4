<script>
  /** A record half out of its sleeve. It turns, and the arm rests on it, only while a song plays. */
  let { song, playing = false, size = 132 } = $props();
</script>

<span class="vinyl" data-playing={playing} style:--vinyl="{size}px" aria-hidden="true">
  <span class="sk-sleeve vinyl__sleeve" style:--cover={song.coverColor}>
    {#if song.artworkUrl}
      <img src={song.artworkUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
    {/if}
  </span>
  <span class="vinyl__record">
    <span class={['sk-vinyl vinyl__disc', playing && 'chest-vinyl-spinning']}>
      <span class="vinyl__label" style:--cover={song.coverColor}>
        {#if song.artworkUrl}
          <img src={song.artworkUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
        {/if}
      </span>
      <span class="vinyl__hole"></span>
    </span>
    <span class="sk-vinyl-sheen vinyl__sheen"></span>
  </span>
  <svg class="vinyl__arm" viewBox="0 0 40 100" width="40" height="100">
    <circle cx="29" cy="11" r="8" />
    <path d="M29 11 L29 60 L17 84" />
    <path class="vinyl__needle" d="M20 78 L13 92" />
  </svg>
</span>
