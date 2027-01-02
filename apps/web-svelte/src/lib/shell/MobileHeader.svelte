<script>
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Plus from '@lucide/svelte/icons/plus';
  import Settings from '@lucide/svelte/icons/settings-2';
  import { SPACES, spacePath } from '../spaces.js';
  import { openSettings } from '../state/settings.svelte.js';
  import { session } from '../state/session.svelte.js';
  import Crest from '../ui/Crest.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import LookSwitches from './LookSwitches.svelte';
  import ThemePicker from './ThemePicker.svelte';

  let { current, open, onadd, onlogout } = $props();

  let spacesMenu = $state();
  let settingsMenu = $state();
  let isSpacesOpen = $state(false);
  let isSettingsOpen = $state(false);
</script>

<!-- Native popovers: a tap outside or Esc closes them, and focus returns to the button. -->
<header class="phone-header">
  <button
    type="button"
    class="mobile-space-trigger"
    popovertarget="space-switcher"
    aria-expanded={isSpacesOpen}
  >
    <Crest size={32} />
    <span class="font-display phone-header__space">{current.short ?? current.label}</span>
    <ChevronDown class="phone-header__chevron" size={16} strokeWidth={1.75} aria-hidden="true" />
    <span class="sr-only">Switch space</span>
  </button>

  <button
    type="button"
    class="sk-btn phone-header__add"
    aria-label="Quick add: expense, task, check-in or diary"
    onclick={onadd}
  >
    <Plus size={20} strokeWidth={2} aria-hidden="true" />
  </button>

  <button
    type="button"
    class="ui-icon-button ui-icon-button--raised"
    popovertarget="phone-settings"
    aria-expanded={isSettingsOpen}
    aria-label="Look and account"
  >
    <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
  </button>

  <div
    bind:this={settingsMenu}
    id="phone-settings"
    popover="auto"
    class="chest-popover mobile-space-popover phone-settings"
    role="group"
    aria-label="Look and account"
    ontoggle={(event) => (isSettingsOpen = event.newState === 'open')}
  >
    <p class="phone-settings__name">{session.name}</p>
    <ThemePicker />
    <LookSwitches />
    <KeycapButton
      variant="porcelain"
      block
      onclick={() => {
        settingsMenu.hidePopover();
        openSettings();
      }}
    >
      All settings
    </KeycapButton>
    <KeycapButton
      variant="porcelain"
      block
      onclick={() => {
        settingsMenu.hidePopover();
        onlogout();
      }}
    >
      Log out
    </KeycapButton>
  </div>
</header>

<nav
  bind:this={spacesMenu}
  id="space-switcher"
  popover="auto"
  class="chest-popover mobile-space-popover"
  aria-label="All spaces"
  ontoggle={(event) => (isSpacesOpen = event.newState === 'open')}
>
  <div class="mobile-space-grid">
    {#each SPACES as space (space.id)}
      <a
        href={spacePath(space)}
        class="mobile-space-option"
        aria-current={current.id === space.id ? 'page' : undefined}
        onclick={(event) => {
          spacesMenu.hidePopover();
          open(space)(event);
        }}
      >
        <Medallion icon={space.icon} size={32} />
        {space.short ?? space.label}
      </a>
    {/each}
  </div>
</nav>
