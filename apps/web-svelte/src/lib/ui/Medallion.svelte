<script>
  import ClayIcon from './ClayIcon.svelte';

  /** A clay icon on an enamel disc. `color` is any CSS color, such as `var(--cat-food)`. */
  let { icon, tone = 'primary', size = 40, color, square = false } = $props();
</script>

<span
  class={['sk-medallion', square && 'sk-medallion--square']}
  style:--medallion="{size}px"
  style:--cat={color}
  aria-hidden="true"
>
  <ClayIcon name={icon} {tone} size={Math.round(size * 0.64)} />
</span>
