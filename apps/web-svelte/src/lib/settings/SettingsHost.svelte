<script>
  import ForgotPin from '../diary/ForgotPin.svelte';
  import { settings } from '../state/settings.svelte.js';
  import PasswordSheet from './PasswordSheet.svelte';
  import RemindersSheet from './RemindersSheet.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import SpotifySheet from './SpotifySheet.svelte';
  import TasteSheet from './TasteSheet.svelte';

  let { onlogout } = $props();

  const PAGES = {
    menu: SettingsSheet,
    reminders: RemindersSheet,
    password: PasswordSheet,
    pin: ForgotPin,
    taste: TasteSheet,
    spotify: SpotifySheet,
  };
  const Page = $derived(PAGES[settings.page]);
</script>

{#key settings.page}
  <Page {onlogout} onclose={() => (settings.page = null)} />
{/key}
