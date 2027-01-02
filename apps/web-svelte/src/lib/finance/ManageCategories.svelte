<script>
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { CATEGORY_PRIVACY } from '../api/categorize.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { money } from '../stores/money.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import Switch from '../ui/Switch.svelte';
  import { CATEGORY_SWATCHES } from './category-seeds.js';
  import { ICON_CHOICES, clayIcon, medallionFor } from './categories.js';

  let { onclose } = $props();

  /** null is the list. Otherwise 'new' or the id of the category being looked at. */
  let openId = $state(null);
  const category = $derived(money.categories.find((c) => c.id === openId));
  const isOwn = $derived(openId === 'new' || Boolean(category?.userId));
  const used = $derived(money.expenses.filter((e) => e.categoryId === openId).length);
  const others = $derived(
    money.activeCategories
      .filter((c) => c.id !== openId)
      .map((c) => ({ value: c.id, label: c.label }))
  );
  const hidden = $derived(money.categories.filter((c) => c.isArchived));

  let label = $state('');
  let icon = $state(ICON_CHOICES[0]);
  let color = $state(CATEGORY_SWATCHES[0]);
  let moveTo = $state('');
  let newLabel = $state('');
  let isBusy = $state(false);

  function open(next) {
    openId = next?.id ?? 'new';
    label = next?.label ?? '';
    icon = next?.icon ?? ICON_CHOICES[0];
    color = next?.color ?? CATEGORY_SWATCHES[0];
    moveTo = money.activeCategories.find((c) => c.key === 'others' && c.id !== next?.id)?.id ?? '';
    newLabel = '';
  }

  async function run(change, message) {
    if (isBusy) return;
    isBusy = true;
    const isSaved = await act(change);
    isBusy = false;
    if (isSaved && message) showToast(message);
    return isSaved;
  }

  async function save(event) {
    event.preventDefault();
    const isNew = openId === 'new';
    const fields = { label, icon, color };
    if (
      await run(
        () => money.saveCategory(isNew ? null : category, fields),
        isNew ? 'Category added.' : 'Category updated.'
      )
    ) {
      openId = null;
    }
  }

  async function addLabel(event) {
    event.preventDefault();
    if (await run(() => money.addSubcategory(category, newLabel), 'Label added.')) newLabel = '';
  }

  const removeLabel = (sub) =>
    sub.userId
      ? run(() => money.removeSubcategory(sub), `${sub.label} deleted.`)
      : money.setHidden(sub.id, true);

  const nameOf = (rule) => {
    const owner = money.categories.find((c) => c.id === rule.categoryId);
    const sub = owner?.subcategories.find((s) => s.id === rule.subcategoryId);
    return [owner?.label ?? 'Others', sub?.label].filter(Boolean).join(', ');
  };
</script>

<Sheet
  wide
  title={openId === null ? 'Categories' : openId === 'new' ? 'New category' : category.label}
  {onclose}
>
  {#if openId === null}
    <div class="sect">
      <Switch
        on={money.useSubcategories}
        label="Use smaller labels, like Food and Lunch"
        onclick={() => run(() => money.setUseSubcategories(!money.useSubcategories))}
      />
      <ul class="rows">
        {#each money.activeCategories as item (item.id)}
          <li class="row">
            <Medallion {...medallionFor(item)} />
            <span class="row__main">
              <strong>{item.label}</strong>
              {#if money.useSubcategories && item.subcategories.some((s) => !s.isArchived)}
                <span class="row__sub">
                  {item.subcategories
                    .filter((s) => !s.isArchived)
                    .map((s) => s.label)
                    .join(', ')}
                </span>
              {/if}
            </span>
            <button
              type="button"
              class="ui-icon-button"
              aria-label="Change {item.label}"
              onclick={() => open(item)}
            >
              <Pencil size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </li>
        {/each}
      </ul>
      <div>
        <KeycapButton onclick={() => open(null)}>
          <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add category
        </KeycapButton>
      </div>

      {#if hidden.length > 0}
        <section>
          <h3 class="list-title">Hidden on this device</h3>
          <ul class="rows">
            {#each hidden as item (item.id)}
              <li class="row">
                <Medallion {...medallionFor(item)} />
                <span class="row__main">{item.label}</span>
                <button type="button" class="ui-link" onclick={() => money.setHidden(item.id, false)}>
                  Bring back
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if money.rules.length > 0}
        <section>
          <h3 class="list-title">Remembered from your choices</h3>
          <ul class="rows">
            {#each money.rules as rule (rule.id)}
              <li class="row">
                <span class="row__main">
                  <strong>{rule.keyword}</strong>
                  <span class="row__sub">{nameOf(rule)}</span>
                </span>
                <button
                  type="button"
                  class="ui-icon-button"
                  aria-label="Forget {rule.keyword}"
                  onclick={() => run(() => money.forgetRule(rule.id), 'Forgotten.')}
                >
                  <X size={17} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      <p class="quiet">{CATEGORY_PRIVACY}</p>
    </div>
  {:else}
    <div class="sect">
      <div>
        <button type="button" class="ui-link" onclick={() => (openId = null)}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All categories
        </button>
      </div>

      {#if isOwn}
        <form class="ui-form" onsubmit={save}>
          <div class="category-name">
            <Medallion {...clayIcon(icon)} {color} size={56} />
            <Field label="Name" maxlength={32} bind:value={label} />
          </div>
          <fieldset>
            <legend>Icon</legend>
            <div class="swatches">
              {#each ICON_CHOICES as choice (choice)}
                <button
                  type="button"
                  class="swatch"
                  aria-pressed={icon === choice}
                  aria-label={clayIcon(choice).icon}
                  onclick={() => (icon = choice)}
                >
                  <Medallion {...clayIcon(choice)} {color} size={38} />
                </button>
              {/each}
            </div>
          </fieldset>
          <fieldset>
            <legend>Color</legend>
            <div class="swatches">
              {#each CATEGORY_SWATCHES as choice, at (choice)}
                <button
                  type="button"
                  class="swatch"
                  aria-pressed={color === choice}
                  aria-label="Color {at + 1}"
                  onclick={() => (color = choice)}
                >
                  <span class="swatch__color" style:background-color={choice}></span>
                </button>
              {/each}
            </div>
          </fieldset>
          <div>
            <KeycapButton type="submit" disabled={isBusy || !label.trim()}>
              {isBusy ? 'Saving…' : openId === 'new' ? 'Add category' : 'Save changes'}
            </KeycapButton>
          </div>
        </form>
      {/if}

      {#if category}
        {#if money.useSubcategories}
          <section class="sect">
            <h3 class="list-title">Labels inside {category.label}</h3>
            <ul class="ui-chips">
              {#each category.subcategories as sub (sub.id)}
                <li class="label-chip">
                  {#if sub.isArchived}
                    <button
                      type="button"
                      class="ui-chip"
                      onclick={() => money.setHidden(sub.id, false)}
                    >
                      Bring back {sub.label}
                    </button>
                  {:else}
                    <span>{sub.label}</span>
                    <button
                      type="button"
                      class="ui-icon-button"
                      aria-label="{sub.userId ? 'Delete' : 'Hide'} {sub.label}"
                      onclick={() => removeLabel(sub)}
                    >
                      <X size={15} strokeWidth={2} aria-hidden="true" />
                    </button>
                  {/if}
                </li>
              {/each}
            </ul>
            <form class="sk-well add-row" onsubmit={addLabel}>
              <input
                class="chest-input"
                aria-label="New label"
                placeholder="New label"
                maxlength={24}
                bind:value={newLabel}
              />
              <KeycapButton
                type="submit"
                variant="porcelain"
                disabled={isBusy || !newLabel.trim()}
              >
                Add
              </KeycapButton>
            </form>
          </section>
        {/if}

        {#if category.userId}
          <section class="sect">
            {#if used > 0}
              <SelectField
                label="If you delete it, move its {used} {used === 1 ? 'expense' : 'expenses'} to"
                options={others}
                bind:value={moveTo}
              />
            {/if}
            <div>
              <ConfirmButton
                title="Delete {category.label}?"
                description={used > 0
                  ? `Its expenses move to ${others.find((o) => o.value === moveTo)?.label}. No amounts change.`
                  : 'No expenses use it.'}
                onconfirm={async () => {
                  const target = money.categories.find((c) => c.id === moveTo);
                  const gone = category;
                  openId = null;
                  await money.removeCategory(gone, target);
                  showToast('Category deleted.');
                }}
              >
                Delete this category
              </ConfirmButton>
            </div>
          </section>
        {:else if category.key !== 'others'}
          <div>
            <button
              type="button"
              class="ui-link"
              onclick={() => {
                money.setHidden(category.id, true);
                openId = null;
              }}
            >
              Hide {category.label} on this device
            </button>
            <p class="quiet">Expenses that use it stay as they are.</p>
          </div>
        {/if}
      {/if}
    </div>
  {/if}
</Sheet>
