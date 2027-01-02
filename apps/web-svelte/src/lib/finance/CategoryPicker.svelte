<script>
  import Check from '@lucide/svelte/icons/check';
  import { act } from '../stores/act.js';
  import { money } from '../stores/money.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import { medallionFor } from './categories.js';

  /** Pick a category, then its smaller label if it has one. */
  let { categoryId, subcategoryId, onpick } = $props();

  const category = $derived(money.activeCategories.find((c) => c.id === categoryId));
  const subcategories = $derived(
    money.useSubcategories ? (category?.subcategories.filter((s) => !s.isArchived) ?? []) : []
  );
  let isNaming = $state(false);
  let label = $state('');
  let isBusy = $state(false);

  async function addLabel() {
    if (!label.trim() || isBusy) return;
    isBusy = true;
    await act(async () => {
      onpick(categoryId, await money.addSubcategory(category, label));
      label = '';
      isNaming = false;
    });
    isBusy = false;
  }
</script>

<div class="picker">
  <ul class="picker__grid" aria-label="Category">
    {#each money.activeCategories as option (option.id)}
      <li>
        <button
          type="button"
          class="picker__item"
          aria-pressed={option.id === categoryId}
          onclick={() => onpick(option.id, null)}
        >
          <Medallion {...medallionFor(option)} size={42} />
          <span>{option.label}</span>
          {#if option.id === categoryId}
            <Check class="picker__tick" size={14} strokeWidth={3} aria-hidden="true" />
          {/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if category && money.useSubcategories}
    <div class="ui-chips" role="group" aria-label="Inside {category.label}">
      {#each subcategories as sub (sub.id)}
        <button
          type="button"
          class="ui-chip"
          aria-pressed={sub.id === subcategoryId}
          onclick={() => onpick(categoryId, sub.id === subcategoryId ? null : sub.id)}
        >
          {sub.label}
        </button>
      {/each}
      {#if !isNaming}
        <button type="button" class="ui-chip" onclick={() => (isNaming = true)}>Add one</button>
      {/if}
    </div>
    {#if isNaming}
      <div class="sk-well add-row">
        <input
          class="chest-input"
          aria-label="New label inside {category.label}"
          placeholder="e.g. Coffee"
          maxlength={24}
          bind:value={label}
          onkeydown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void addLabel();
          }}
        />
        <KeycapButton variant="porcelain" disabled={isBusy || !label.trim()} onclick={addLabel}>
          Add
        </KeycapButton>
      </div>
    {/if}
  {/if}
</div>
