<script>
  import { COMPASS_DIMENSIONS, LIFE_AREAS_ORDER } from '@chestlist/domain/goals';
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import Plus from '@lucide/svelte/icons/plus';
  import { goals as api } from '../api/goals.js';
  import { UserSafeError } from '../errors.js';
  import { goalYear } from '../stores/year.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import { AREAS } from './choices.js';

  /** Six pastel boxes, one for each part of life: where it is now and where you want it to go. */
  let { items } = $props();

  const LABEL = {
    current_reality: 'Where I am now',
    ideal_vision: 'Where I want to be',
    non_negotiable: 'What I protect',
    challenge: 'What gets in the way',
    opportunity: 'A small next step',
  };
  const KINDS = COMPASS_DIMENSIONS.map(({ key }) => ({ value: key, label: LABEL[key] }));

  let isAdding = $state(false);
  let lifeArea = $state('finances');
  let dimension = $state('ideal_vision');
  let title = $state('');
  let description = $state('');

  function add(area) {
    lifeArea = area;
    title = '';
    description = '';
    isAdding = true;
  }

  async function save() {
    if (!title.trim()) throw new UserSafeError('Write a short note first.');
    await api.addCompassItem({
      lifeArea,
      dimension,
      title: title.trim(),
      description: description.trim(),
    });
    await goalYear.refresh();
  }
</script>

<section class="sect" aria-labelledby="compass-title">
  <div>
    <h2 id="compass-title" class="font-display sect__title">Life compass</h2>
    <p class="quiet">Where each part of your life is now, and where you want it to go.</p>
  </div>
  <div class="compass">
    {#each LIFE_AREAS_ORDER as area (area)}
      <section
        class="compass__area"
        style:--tape={LIFE_AREA_META[area].color}
        aria-label={LIFE_AREA_META[area].label}
      >
        <div class="split">
          <h3 class="font-display">{LIFE_AREA_META[area].label}</h3>
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Add a note to {LIFE_AREA_META[area].label}"
            onclick={() => add(area)}
          >
            <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <ul>
          {#each items.filter((item) => item.lifeArea === area) as item (item.id)}
            <li class="compass__note">
              <span class="row__main">
                <span class="compass__kind">{LABEL[item.dimension]}</span>
                <strong>{item.title}</strong>
                {#if item.description}<span>{item.description}</span>{/if}
              </span>
              <ConfirmButton
                label="Delete the note {item.title}"
                title="Delete this note?"
                description="“{item.title}” leaves your compass."
                onconfirm={async () => {
                  await api.removeCompassItem(item.id);
                  await goalYear.refresh();
                }}
              />
            </li>
          {:else}
            <li class="compass__empty">No notes yet</li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</section>

{#if isAdding}
  <Sheet
    title="Add a compass note"
    submitLabel="Add note"
    onclose={() => (isAdding = false)}
    onsubmit={save}
  >
    <div class="ui-pair">
      <SelectField label="Life area" options={AREAS} bind:value={lifeArea} />
      <SelectField label="About" options={KINDS} bind:value={dimension} />
    </div>
    <Field
      label="Note"
      placeholder="No late fees this year"
      maxlength={160}
      data-autofocus
      bind:value={title}
    />
    <TextArea label="Detail (optional)" rows={2} maxlength={600} bind:value={description} />
  </Sheet>
{/if}
