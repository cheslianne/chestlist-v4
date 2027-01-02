<script>
  import { spacePath } from '../lib/spaces.js';
  import { goTo } from '../lib/state/router.svelte.js';
  import InsetTabs from '../lib/ui/InsetTabs.svelte';
  import Medallion from '../lib/ui/Medallion.svelte';
  import TactileCard from '../lib/ui/TactileCard.svelte';

  /** A space's header and tabs. Its pages arrive in later phases (ADR-090). */
  let { space, tab } = $props();

  const hasTabs = $derived(space.tabs.length > 0);
  const title = $derived(space.tabs.find((t) => t.value === tab)?.label ?? space.label);
</script>

<header class="space-head">
  <Medallion icon={space.icon} size={56} />
  <div>
    <h1 class="font-display">{space.label}</h1>
    <p>{space.tagline}</p>
  </div>
</header>

{#if hasTabs}
  <InsetTabs
    items={space.tabs}
    value={tab}
    label="{space.label} pages"
    panelId="space-panel"
    onchange={(next) => goTo(spacePath(space, next))}
  />
{/if}

<div
  id="space-panel"
  class="space-panel"
  role={hasTabs ? 'tabpanel' : undefined}
  aria-labelledby={hasTabs ? `space-panel-tab-${tab}` : undefined}
>
  <TactileCard class="space-empty">
    <Medallion icon={space.icon} size={88} />
    <h2 class="font-display">{title} is still being moved here</h2>
    <p>
      For now, open it in the current Chestlist. Both use the same account, so nothing you saved has
      to be copied.
    </p>
  </TactileCard>
</div>
