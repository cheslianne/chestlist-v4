<script>
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Moon from '@lucide/svelte/icons/moon';
  import { look, toggleDiscrete, toggleMode } from '../state/look.svelte.js';
  import Switch from '../ui/Switch.svelte';
</script>

<div class="look-switches">
  <Switch label="Warm Dark" icon={Moon} on={look.mode === 'dark'} onclick={toggleMode} />
  <Switch
    label="Discrete"
    icon={look.discrete ? EyeOff : Eye}
    on={look.discrete}
    onclick={toggleDiscrete}
  />
</div>
