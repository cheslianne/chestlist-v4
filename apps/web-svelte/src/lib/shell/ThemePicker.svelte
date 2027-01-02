<script>
  import { look, setTheme } from '../state/look.svelte.js';
  import { THEMES } from '../themes.js';
</script>

<div class="sk-well theme-picker" role="group" aria-label="Color theme">
  {#each THEMES as theme (theme.id)}
    <button
      type="button"
      class={['theme-picker__swatch', look.theme === theme.id && 'sk-tab-active']}
      aria-label={theme.label}
      aria-pressed={look.theme === theme.id}
      title={theme.label}
      onclick={() => setTheme(theme.id)}
    >
      <span class="sk-enamel" style:--enamel={theme.primary} aria-hidden="true"></span>
    </button>
  {/each}
</div>
