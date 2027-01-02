<script>
  /**
   * variant: 'primary' (one per card), 'porcelain', 'ghost', 'danger', or 'save' (only for putting money
   * into savings, ADR-087)
   * With `href` it is a link that looks the same.
   */
  let {
    variant = 'primary',
    size = 'md',
    block = false,
    pill = false,
    href,
    type = 'button',
    element = $bindable(),
    class: extra,
    children,
    ...rest
  } = $props();

  const LOOK = {
    primary: 'sk-btn',
    porcelain: 'sk-btn-porcelain',
    ghost: 'ui-ghost',
    danger: 'sk-btn sk-btn--danger',
    save: 'sk-btn sk-btn--save',
  };
</script>

<svelte:element
  this={href ? 'a' : 'button'}
  bind:this={element}
  {href}
  type={href ? undefined : type}
  class={[
    'sk-key',
    LOOK[variant],
    size === 'lg' && 'sk-key--lg',
    block && 'sk-key--block',
    pill && 'sk-key--pill',
    extra,
  ]}
  {...rest}
>
  {@render children?.()}
</svelte:element>
