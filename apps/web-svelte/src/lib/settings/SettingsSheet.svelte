<script>
  import LookSwitches from '../shell/LookSwitches.svelte';
  import ThemePicker from '../shell/ThemePicker.svelte';
  import { PRIVACY_NOTE, readsOnSave, setReadsOnSave } from '../diary/read-mood.js';
  import { SONG_LANGUAGES } from '../songs/languages.js';
  import { openSettings } from '../state/settings.svelte.js';
  import { session } from '../state/session.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { saveSongLanguage, taste } from '../stores/taste.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { downloadBackup } from './backup.js';

  let { onclose, onlogout } = $props();

  let reads = $state(readsOnSave(session.userId));
  let isExporting = $state(false);
  void taste.load(session.userId);

  async function exportData() {
    isExporting = true;
    if (await act(() => downloadBackup(session.userId))) showToast('Export file downloaded.');
    isExporting = false;
  }
</script>

{#snippet page(name, label)}
  <KeycapButton variant="porcelain" onclick={() => openSettings(name)}>{label}</KeycapButton>
{/snippet}

<Sheet title="Settings" {onclose}>
  {#snippet children(close)}
    <div class="ui-form">
      <section class="set">
        <h3 class="ui-label">Look</h3>
        <ThemePicker />
        <LookSwitches />
        <p class="quiet">Discrete hides peso amounts when someone is beside you.</p>
      </section>
      <section class="set">
        <h3 class="ui-label">Reminders</h3>
        <p class="quiet">Check-ins, water, bills and a Sunday summary on your phone.</p>
        <div class="sect__tools">{@render page('reminders', 'Set reminders')}</div>
      </section>
      <section class="set">
        <h3 class="ui-label">Diary</h3>
        <label class="ui-check">
          <input
            type="checkbox"
            bind:checked={() => reads,
            (isOn) => {
              reads = isOn;
              setReadsOnSave(session.userId, isOn);
            }}
          />
          Read my mood when I save an entry
        </label>
        <p class="quiet">
          {reads
            ? PRIVACY_NOTE
            : 'Entries are only sent when you tap Read my entry or Find songs. Saving uses a simple estimate made on this device.'}
        </p>
        <div class="sect__tools">{@render page('pin', 'Set a new diary PIN')}</div>
      </section>
      <section class="set">
        <h3 class="ui-label">Songs</h3>
        {#if taste.data}
          <SelectField
            label="Language"
            options={SONG_LANGUAGES}
            bind:value={
              () => taste.data.language, (language) => void act(() => saveSongLanguage(language))
            }
          />
        {/if}
        <div class="sect__tools">
          {#if taste.data}{@render page('taste', 'Song taste')}{/if}
          {@render page('spotify', 'Spotify')}
        </div>
      </section>
      <section class="set">
        <h3 class="ui-label">Account</h3>
        <div class="sect__tools">
          {@render page('password', 'Change password')}
          <KeycapButton variant="porcelain" disabled={isExporting} onclick={exportData}>
            {isExporting ? 'Preparing…' : 'Export my data'}
          </KeycapButton>
        </div>
        <p class="quiet">
          The export has everything you saved except your diary, which stays behind its PIN, and the
          photo files themselves.
        </p>
        <div class="sect__tools">
          <KeycapButton
            variant="ghost"
            onclick={() => {
              close();
              onlogout();
            }}
          >
            Log out
          </KeycapButton>
        </div>
      </section>
    </div>
  {/snippet}
</Sheet>
