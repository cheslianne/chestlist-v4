<script>
  import { addCalendarDays, friendlyDate, getManilaWeekBounds } from '@chestlist/domain/dates';
  import { MEAL_SLOTS, MEAL_SLOT_LABEL, buildMealWeek, mealWeekSpent } from '@chestlist/domain/meals';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { MediaQuery } from 'svelte/reactivity';
  import { meals as api } from '../api/planner.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { day, lastMealWeek as lastWeek, mealWeek } from '../stores/planner.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import WeekStrip from '../ui/WeekStrip.svelte';
  import Groceries from './Groceries.svelte';
  import MealBox from './MealBox.svelte';
  import MealSheet from './MealSheet.svelte';
  import { copyableMeals, saveMeals } from './meal-copies.js';

  const isNarrow = new MediaQuery('(max-width: 1023.98px)');
  const weekStart = $derived(getManilaWeekBounds(day.date).weekStart);

  $effect(() => void mealWeek.load(weekStart));
  $effect(() => void lastWeek.load(addCalendarDays(weekStart, -7)));

  const week = $derived(buildMealWeek(weekStart, mealWeek.data?.meals ?? [], money.expenses));
  const slots = $derived(
    MEAL_SLOTS.map((slot, at) => ({ slot, cells: week.map((cells) => cells[at]) }))
  );
  const today = $derived(week.find((cells) => cells[0].date === day.date) ?? week[0]);
  // Both weeks must be here first, or a plan that has not loaded yet could be written over.
  const copyable = $derived(
    mealWeek.data && lastWeek.data
      ? copyableMeals({
          weekStart,
          thisWeek: mealWeek.data.meals,
          lastWeek: lastWeek.data.meals,
          expenses: money.expenses,
          today: clock.today,
        })
      : []
  );
  let isCopying = $state(false);
  let editing = $state.raw(null);

  const plural = (count) => `${count} ${count === 1 ? 'meal' : 'meals'}`;

  async function copy() {
    const meals = copyable;
    isCopying = true;
    const saved = await saveMeals(meals, api.plan);
    await mealWeek.refresh();
    isCopying = false;
    if (saved.length === 0) {
      showToast('Could not copy last week. Please try again.');
      return;
    }
    const missed = meals.length - saved.length;
    showToast(
      `Copied ${plural(saved.length)} from last week.${missed ? ` ${missed} did not save, so copy again.` : ''}`,
      { seconds: 10, actions: [{ label: 'Undo', onclick: () => undo(saved) }] }
    );
  }

  async function undo(copied) {
    const cleared = await saveMeals(
      copied.map((meal) => ({ ...meal, title: '' })),
      api.plan
    );
    await mealWeek.refresh();
    showToast(
      cleared.length === copied.length
        ? 'Copied meals removed.'
        : 'Some copied meals could not be removed.'
    );
  }
</script>

<Loaded
  data={mealWeek.data}
  error={mealWeek.error}
  retry={() => mealWeek.refresh()}
  label="your meals"
>
  {#snippet children(data)}
    <section class="sk-card at-card sect" aria-labelledby="meals-title">
      <div class="sect__head">
        <div>
          <h2 id="meals-title" class="font-display sect__title">
            {weekStart === getManilaWeekBounds(clock.today).weekStart
              ? "This week's meals"
              : `Meals from ${friendlyDate(weekStart, 'short')}`}
          </h2>
          <p class="quiet">{peso(mealWeekSpent(week))} spent. Food expenses fill in by themselves.</p>
        </div>
        <div class="sect__tools">
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Previous week"
            onclick={() => day.pick(addCalendarDays(day.date, -7))}
          >
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Next week"
            onclick={() => day.pick(addCalendarDays(day.date, 7))}
          >
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {#if copyable.length > 0 || isCopying}
            <KeycapButton variant="porcelain" disabled={isCopying} onclick={copy}>
              {isCopying ? 'Copying…' : `Copy last week (${plural(copyable.length)})`}
            </KeycapButton>
          {/if}
        </div>
      </div>

      {#if isNarrow.current}
        <WeekStrip date={day.date} today={clock.today} onpick={day.pick} />
        <ul class="rows">
          {#each today as cell (cell.slot)}
            <li class="meal-row">
              <span>{MEAL_SLOT_LABEL[cell.slot]}</span>
              <MealBox {cell} onedit={(next) => (editing = next)} />
            </li>
          {/each}
        </ul>
      {:else}
        <table class="meal-table">
          <caption class="sr-only">Meals planned and eaten this week</caption>
          <thead>
            <tr>
              <td></td>
              {#each week as [{ date }] (date)}
                <th scope="col" aria-current={date === clock.today ? 'date' : undefined}>
                  {friendlyDate(date, 'short', date)}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each slots as { slot, cells } (slot)}
              <tr>
                <th scope="row">{MEAL_SLOT_LABEL[slot]}</th>
                {#each cells as cell (cell.date)}
                  <td><MealBox {cell} onedit={(next) => (editing = next)} /></td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
    <Groceries items={data.groceries} />
  {/snippet}
</Loaded>

{#if editing}<MealSheet cell={editing} onclose={() => (editing = null)} />{/if}
