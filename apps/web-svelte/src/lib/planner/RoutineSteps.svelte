<script>
  import {
    DEFAULT_READING_PAGES,
    MAX_READING_PAGES,
    missingSuggestedSteps,
    routineKindOf,
  } from '@chestlist/domain/routineSuggestions';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { routines as api } from '../api/planner.js';
  import { act } from '../stores/act.js';
  import { routines } from '../stores/planner.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Stamp from '../ui/Stamp.svelte';

  /** An open routine: stamp its steps for the day, and add, remove or rename. */
  let { routine, date } = $props();

  let step = $state('');
  let pages = $state(String(DEFAULT_READING_PAGES));
  let isBusy = $state(false);

  const kind = $derived(routineKindOf(routine));
  const pageCount = $derived(
    Math.min(MAX_READING_PAGES, Math.max(1, Math.round(Number(pages)) || DEFAULT_READING_PAGES))
  );
  const suggested = $derived(
    kind
      ? missingSuggestedSteps(
          kind,
          routine.items.map((item) => item.title),
          pageCount
        )
      : []
  );

  async function change(save) {
    if (isBusy) return false;
    isBusy = true;
    const isSaved = await act(save);
    await routines.refresh();
    isBusy = false;
    return isSaved;
  }

  async function stamp(item) {
    const isDone = !item.done;
    routines.patch((list) =>
      list.map((r) =>
        r.id === routine.id
          ? { ...r, items: r.items.map((i) => (i.id === item.id ? { ...i, done: isDone } : i)) }
          : r
      )
    );
    if (!(await act(() => api.check(item.id, date, isDone)))) await routines.refresh();
  }

  async function addStep(event) {
    event.preventDefault();
    if (step.trim() && (await change(() => api.addStep(routine.id, step.trim())))) step = '';
  }

  /** One at a time keeps them in this order. */
  const addSuggested = () =>
    change(async () => {
      for (const title of suggested) await api.addStep(routine.id, title);
    });
</script>

<div class="sk-well routine__steps">
  {#if routine.items.length > 0}
    <ul class="rows">
      {#each routine.items as item (item.id)}
        <li class="row task">
          <Stamp done={item.done} label="Done: {item.title}" onclick={() => stamp(item)} />
          <span class={['row__main', item.done && 'is-done']}>{item.title}</span>
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Remove {item.title}"
            onclick={() => change(() => api.removeStep(item.id))}
          >
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if suggested.length > 0}
    <div class="routine__suggested">
      <h4 class="list-title">Suggested steps</h4>
      <p class="quiet">{suggested.join(', ')}</p>
      <div class="sect__tools">
        {#if suggested.some((title) => title.startsWith('Read a book'))}
          <label class="routine__pages">
            Pages to read
            <input
              class="chest-input tabular"
              inputmode="numeric"
              maxlength={3}
              bind:value={pages}
            />
          </label>
        {/if}
        <KeycapButton variant="porcelain" disabled={isBusy} onclick={addSuggested}>
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Add {suggested.length === 1 ? 'this step' : `these ${suggested.length}`}
        </KeycapButton>
      </div>
    </div>
  {/if}

  <form class="add-row routine__add" onsubmit={addStep}>
    <input
      class="chest-input"
      aria-label="New step for {routine.name}"
      placeholder="Add a step"
      maxlength={80}
      autocomplete="off"
      bind:value={step}
    />
    <KeycapButton type="submit" disabled={!step.trim() || isBusy}>Add</KeycapButton>
  </form>
  <div>
    <ConfirmButton
      title="Delete {routine.name}?"
      description="Its steps and past stamps are deleted too."
      confirmLabel="Delete routine"
      onconfirm={async () => {
        await api.remove(routine.id);
        await routines.refresh();
      }}
    >
      Delete routine
    </ConfirmButton>
  </div>
</div>
