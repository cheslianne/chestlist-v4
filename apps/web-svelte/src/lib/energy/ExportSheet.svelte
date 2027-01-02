<script>
  import { huawei } from '../api/energy.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { refreshEnergy } from '../stores/energy.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import { isZip, readHuaweiExport } from './huawei-export.js';

  let { onclose } = $props();

  const uid = $props.id();
  let files = $state.raw([]);
  let password = $state('');
  let progress = $state(null);
  const hasZip = $derived(files.some(isZip));
  const busyLabel = $derived(
    progress ? `Reading ${progress.done + 1}/${progress.total}…` : 'Importing…'
  );

  async function save() {
    if (files.length === 0) throw new UserSafeError('Choose the file Huawei sent you first.');
    const found = await readHuaweiExport(files, {
      password,
      onprogress: (now) => (progress = now),
    }).finally(() => (progress = null));
    const { importedCount = 0, activitiesImported = 0 } = await huawei.importExport(found);
    await refreshEnergy();
    showToast(`Imported ${importedCount} days and ${activitiesImported} workouts.`);
  }
</script>

<Sheet
  title="Import a Huawei export"
  description="The file is opened on this device. Only daily totals are sent to Chestlist."
  submitLabel="Import"
  {busyLabel}
  canSubmit={files.length > 0}
  onsubmit={save}
  {onclose}
>
  <ol class="steps">
    <li>In Huawei Health, tap Me, then your profile picture.</li>
    <li>Open Privacy Center, then Request Your Data.</li>
    <li>Choose Health and set a password.</li>
    <li>Huawei emails you a ZIP file. Choose it here.</li>
  </ol>
  <div class="ui-field">
    <label class="ui-field__top" for={uid}>ZIP or JSON file</label>
    <input
      id={uid}
      class="chest-input file-input"
      type="file"
      multiple
      accept=".zip,.json,application/zip,application/json"
      onchange={(event) => (files = [...event.currentTarget.files])}
    />
  </div>
  {#if hasZip}
    <Field
      label="ZIP password"
      type="password"
      autocomplete="off"
      hint="It is used on this device only and never saved."
      bind:value={password}
    />
  {/if}
</Sheet>
