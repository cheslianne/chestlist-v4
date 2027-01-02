<script>
  import { spacePath } from '../spaces.js';
  import { goTo } from '../state/router.svelte.js';
  import InsetTabs from './InsetTabs.svelte';
  import Medallion from './Medallion.svelte';

  /** A space's name and its tabs. The page below it is `#space-panel`. */
  let { space, tab } = $props();

  // Pages slide the way the tabs are ordered.
  function open(next) {
    const at = (value) => space.tabs.findIndex((t) => t.value === value);
    void goTo(spacePath(space, next), { direction: at(next) >= at(tab) ? 'forward' : 'backward' });
  }
</script>

<header class="space-head">
  <Medallion icon={space.icon} size={56} />
  <div>
    <h1 class="font-display">{space.label}</h1>
    <p>{space.tagline}</p>
  </div>
</header>

{#if space.tabs.length > 0}
  <InsetTabs
    items={space.tabs}
    value={tab}
    label="{space.label} pages"
    panelId="space-panel"
    onchange={open}
  />
{/if}
