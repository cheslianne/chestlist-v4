<script>
  import LogOut from '@lucide/svelte/icons/log-out';
  import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
  import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
  import Plus from '@lucide/svelte/icons/plus';
  import Settings from '@lucide/svelte/icons/settings-2';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { DOCK_SPACES, EXTRA_SPACES, spacePath } from '../spaces.js';
  import { openSettings } from '../state/settings.svelte.js';
  import { session } from '../state/session.svelte.js';
  import Crest from '../ui/Crest.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import { createGlide } from '../ui/glide.svelte.js';
  import LookSwitches from './LookSwitches.svelte';
  import ThemePicker from './ThemePicker.svelte';

  /** `open(space)` returns the click handler for a space's link. */
  let { current, open, onadd, onlogout } = $props();

  // Tablets start folded. A choice made by hand wins until the page reloads.
  const isWide = new MediaQuery('(min-width: 1024px)', true);
  let choice = $state(null);
  const isFolded = $derived(choice ?? !isWide.current);

  let nav = $state();
  const pill = createGlide((el) => el.querySelector('[aria-current="page"]'));
  $effect(() => pill.watch(nav));
  $effect(() => {
    void current;
    untrack(() => pill.move(nav));
  });
</script>

{#snippet link(space)}
  <a
    href={spacePath(space)}
    class="folio-link"
    aria-current={current.id === space.id ? 'page' : undefined}
    title={isFolded ? space.label : undefined}
    onclick={open(space)}
  >
    <Medallion icon={space.icon} size={34} />
    <span class="folio-link__label">{space.label}</span>
  </a>
{/snippet}

<aside class="sk-folio-rail folio" data-folded={isFolded}>
  <div class="folio__brand">
    <Crest size={46} />
    <span class="font-display folio__name">Chestlist</span>
    <button
      type="button"
      class="ui-icon-button"
      aria-label={isFolded ? 'Expand sidebar' : 'Fold sidebar'}
      onclick={() => (choice = !isFolded)}
    >
      {#if isFolded}
        <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden="true" />
      {:else}
        <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden="true" />
      {/if}
    </button>
  </div>

  <KeycapButton
    block
    class="folio__add"
    aria-label="Quick add: expense, task, check-in or diary"
    title={isFolded ? 'Quick add' : undefined}
    onclick={onadd}
  >
    <Plus size={18} strokeWidth={2} aria-hidden="true" />
    <span class="folio-link__label">Quick add</span>
  </KeycapButton>

  <nav bind:this={nav} class="folio__nav" aria-label="Spaces">
    <span class="sk-tab-active folio__pill" style={pill.style} aria-hidden="true"></span>
    {#each DOCK_SPACES as space (space.id)}{@render link(space)}{/each}
    <hr class="folio__rule" />
    {#each EXTRA_SPACES as space (space.id)}{@render link(space)}{/each}
  </nav>

  <div class="folio__foot">
    <ThemePicker />
    <LookSwitches />
    <div class="folio__account">
      <span class="folio__person">{session.name}</span>
      <button
        type="button"
        class="ui-icon-button"
        aria-label="Settings"
        title="Settings"
        onclick={() => openSettings()}
      >
        <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button type="button" class="ui-icon-button" aria-label="Log out" title="Log out" onclick={onlogout}>
        <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  </div>
</aside>
