<script>
  import { describeHabitDays, WEEKDAY_SHORT } from '@chestlist/domain/habits';
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import { untrack } from 'svelte';
  import { habits as api } from '../api/habits.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { activityCategories, habitMonth } from '../stores/planner.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import CategoryField from './CategoryField.svelte';
  import { AREAS } from './choices.js';

  /** Adds a habit or changes one. Archive keeps its history, delete does not (ADR-080). */
  let { habit = null, onclose } = $props();

  const CADENCES = [
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
    { value: 'yearly', label: 'Yearly' },
  ];
  const HINTS = {
    weekly: 'You stamp it once for each week of the month.',
    monthly: 'You stamp it once a month.',
    yearly: 'You stamp it once each quarter.',
  };
  const WEEK_FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0];
  const GOALS = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    value: n,
    label: n === 7 ? 'Every day' : `${n} ${n === 1 ? 'day' : 'days'} a week`,
  }));

  const before = untrack(() => habit);
  let title = $state(before?.title ?? '');
  let cadence = $state(before?.cadence ?? 'daily');
  let days = $state(before?.daysOfWeek ?? []);
  let weeklyGoal = $state(before?.weeklyGoalCount || 5);
  let category = $state(before?.category ?? null);
  let lifeArea = $state(before?.lifeArea ?? 'growth');

  // A new habit takes the life area of its category.
  $effect(() => {
    const area = activityCategories.data?.find((c) => c.name === category)?.lifeArea;
    if (!before && area) lifeArea = area;
  });

  function toggleDay(number) {
    const next = days.includes(number) ? days.filter((d) => d !== number) : [...days, number];
    days = next.length === 7 ? [] : next.sort((a, b) => a - b);
  }

  async function save() {
    if (!title.trim()) throw new UserSafeError('Give the habit a name.');
    const hasDays = cadence === 'daily' && days.length > 0;
    const fields = {
      title: title.trim(),
      cadence,
      weeklyGoalCount: cadence !== 'daily' ? 1 : hasDays ? days.length : weeklyGoal,
      daysOfWeek: hasDays ? [...days] : null,
      lifeArea,
      category,
      color: LIFE_AREA_META[lifeArea].color,
    };
    await (before ? api.update(before.id, fields) : api.create(fields));
    await habitMonth.refresh();
    showToast(before ? 'Habit updated.' : 'Habit added.');
  }

  async function archive() {
    await api.update(before.id, { isArchived: true });
    await habitMonth.refresh();
    showToast('Habit archived. Its history stays.');
  }
</script>

<Sheet
  title={before ? 'Edit habit' : 'New habit'}
  description={before ? undefined : 'Start small. You can change it any time.'}
  submitLabel={before ? 'Save changes' : 'Add habit'}
  {onclose}
  onsubmit={save}
  extra={before ? remove : undefined}
>
  <Field
    label="Habit"
    placeholder="20 minute walk"
    maxlength={140}
    data-autofocus
    bind:value={title}
  />
  <Segmented
    block
    label="How often"
    items={CADENCES}
    value={cadence}
    onchange={(next) => (cadence = next)}
  />
  {#if HINTS[cadence]}
    <p class="quiet">{HINTS[cadence]}</p>
  {:else}
    <fieldset>
      <legend>Only on these days (optional)</legend>
      <div class="weekdays">
        {#each WEEK_FROM_MONDAY as number (number)}
          <button
            type="button"
            class="weekdays__day"
            aria-pressed={days.includes(number)}
            onclick={() => toggleDay(number)}
          >
            {WEEKDAY_SHORT[number]}
          </button>
        {/each}
      </div>
      <p class="quiet" aria-live="polite">{describeHabitDays(days.length ? days : null)}</p>
    </fieldset>
    {#if days.length === 0}
      <SelectField label="Aim for" options={GOALS} bind:value={weeklyGoal} />
    {/if}
  {/if}
  <CategoryField none="None" bind:value={category} />
  <SelectField label="Life area" options={AREAS} bind:value={lifeArea} />
</Sheet>

{#snippet remove(close)}
  <span class="sheet-delete">
    <ConfirmButton
      title="Delete {before.title}?"
      description="Its stamps and streak are deleted too. Archive it to keep them."
      confirmLabel="Delete habit"
      onconfirm={async () => {
        await api.remove(before.id);
        await habitMonth.refresh();
        showToast('Habit deleted.');
        close();
      }}
    >
      Delete
    </ConfirmButton>
    {#if !before.isArchived}
      <KeycapButton
        variant="ghost"
        onclick={async () => {
          if (await act(archive)) close();
        }}
      >
        Archive
      </KeycapButton>
    {/if}
  </span>
{/snippet}
