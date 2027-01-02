<script>
  /** An on/off button with an icon that always shows its name. */
  let { on, onclick, label, icon: Icon } = $props();
</script>

<button type="button" class="sk-key sk-btn-porcelain ui-switch" aria-pressed={on} {onclick}>
  <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
  <span class="ui-switch__label">{label}</span>
</button>
