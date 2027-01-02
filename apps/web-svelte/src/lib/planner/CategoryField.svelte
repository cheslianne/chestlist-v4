<script>
  import { planner as api } from '../api/planner.js';
  import { act } from '../stores/act.js';
  import { activityCategories } from '../stores/planner.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import SelectField from '../ui/SelectField.svelte';

  /** An activity category by name. The last choice adds a new one. */
  let { value = $bindable(), none } = $props();

  const NEW = '+new';
  void activityCategories.load();

  let picked = $state('');
  let name = $state('');
  let isSaving = $state(false);

  const names = $derived([
    ...new Set(
      [
        value,
        ...(activityCategories.data ?? []).filter((c) => !c.isArchived).map((c) => c.name),
      ].filter(Boolean)
    ),
  ]);
  const options = $derived([
    ...(none ? [{ value: '', label: none }] : []),
    ...names.map((item) => ({ value: item, label: item })),
    { value: NEW, label: 'Add a new category' },
  ]);

  async function create() {
    isSaving = true;
    const isSaved = await act(async () => {
      await api.createCategory({ name: name.trim() });
      await activityCategories.refresh();
    });
    isSaving = false;
    if (!isSaved) return;
    value = name.trim();
    picked = '';
    name = '';
  }
</script>

<div class="ui-form">
  <SelectField
    label="Category"
    {options}
    bind:value={
      () => picked || value || '',
      (next) => {
        if (next === NEW) picked = NEW;
        else {
          picked = '';
          value = next || null;
        }
      }
    }
  />
  {#if picked === NEW}
    <div class="sk-well add-row">
      <input
        class="chest-input"
        aria-label="New category name"
        placeholder="New category"
        maxlength={40}
        bind:value={name}
      />
      <KeycapButton disabled={!name.trim() || isSaving} onclick={create}>Add</KeycapButton>
    </div>
  {/if}
</div>
