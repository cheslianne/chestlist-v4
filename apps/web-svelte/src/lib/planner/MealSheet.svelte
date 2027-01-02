<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { MEAL_SLOT_LABEL, usualMeals } from '@chestlist/domain/meals';
  import { untrack } from 'svelte';
  import { meals as api } from '../api/planner.js';
  import { act } from '../stores/act.js';
  import { money } from '../stores/money.svelte.js';
  import { mealWeek } from '../stores/planner.svelte.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { cell, onclose } = $props();

  let title = $state(untrack(() => cell.planned?.title ?? ''));
  let isBusy = $state(false);
  const usual = $derived(usualMeals(cell.slot, money.expenses));

  async function save(text = title) {
    await api.plan(cell.date, cell.slot, text);
    await mealWeek.refresh();
  }

  async function saveNow(text, close) {
    isBusy = true;
    if (await act(() => save(text))) close();
    isBusy = false;
  }
</script>

<Sheet
  title="Plan {MEAL_SLOT_LABEL[cell.slot].toLowerCase()}"
  description={friendlyDate(cell.date)}
  submitLabel="Save meal"
  {onclose}
  onsubmit={() => save()}
  extra={cell.planned ? clear : undefined}
>
  {#snippet children(close)}
    <Field
      label="What will you eat?"
      placeholder="Tapsilog"
      maxlength={80}
      autocomplete="off"
      data-autofocus
      bind:value={title}
    />
    {#if usual.length > 0}
      <fieldset>
        <legend>Your usual</legend>
        <div class="ui-chips">
          {#each usual as meal (meal)}
            <button
              type="button"
              class="ui-chip"
              disabled={isBusy}
              onclick={() => saveNow(meal, close)}
            >
              {meal}
            </button>
          {/each}
        </div>
      </fieldset>
    {/if}
  {/snippet}
</Sheet>

{#snippet clear(close)}
  <KeycapButton variant="ghost" disabled={isBusy} onclick={() => saveNow('', close)}>
    Clear the plan
  </KeycapButton>
{/snippet}
