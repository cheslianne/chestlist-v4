<script>
  /** Porcelain card. With `href` or `onclick` it is one tappable tile that lifts and presses. */
  let { as = 'div', href, onclick, padded = true, class: extra, children, ...rest } = $props();

  const tag = $derived(href ? 'a' : onclick ? 'button' : as);
</script>

<svelte:element
  this={tag}
  {href}
  {onclick}
  type={tag === 'button' ? 'button' : undefined}
  role={undefined}
  class={['sk-card', padded && 'at-card', (href || onclick) && 'sk-press ui-tile', extra]}
  {...rest}
>
  {@render children?.()}
</svelte:element>
