<script>
  import Moon from '@lucide/svelte/icons/moon';
  import ThemePicker from '../shell/ThemePicker.svelte';
  import { look, toggleMode } from '../state/look.svelte.js';
</script>

<div class="look-bar">
  <ThemePicker />
  <button
    type="button"
    class="ui-icon-button ui-icon-button--raised"
    aria-label="Warm Dark"
    title="Warm Dark"
    aria-pressed={look.mode === 'dark'}
    onclick={toggleMode}
  >
    <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
  </button>
</div>
