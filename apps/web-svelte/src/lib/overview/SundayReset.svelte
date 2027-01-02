<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { formatSleepDuration } from '@chestlist/domain/energy';
  import { PRIORITY_META } from '@chestlist/domain/planner';
  import { untrack } from 'svelte';
  import { awardStars } from '../api/companion.js';
  import { review } from '../api/planner.js';
  import { peso } from '../state/peso.js';
  import { showToast } from '../state/toast.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { habitMonth, plannerDay } from '../stores/planner.svelte.js';
  import { Resource } from '../stores/resource.svelte.js';
  import { weekReview } from '../stores/year.svelte.js';
  import Field from '../ui/Field.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';

  /** The Sunday Reset: a look back, then what happens to each open task (ADR-014). */
  let { date, onclose } = $props();

  const CHOICES = [
    { value: 'moved_next_week', label: 'Next week' },
    { value: 'inbox', label: 'No date' },
    { value: 'archived', label: 'Let go' },
  ];
  const KEPT_AS = {
    moved_next_week: 'moved to the next week',
    inbox: 'kept without a date',
    archived: 'let go',
  };

  const past = new Resource(review.past);
  const week = $derived(weekReview.data);
  const habitPct = $derived(
    Math.round(habitMonth.data?.analytics?.momentumRings?.last7DaysPct ?? 0)
  );

  let view = $state('week');
  let chosen = $state({});
  let focus = $state('');
  let reflection = $state('');

  untrack(() => {
    weekReview.clear();
    void weekReview.load(date);
    void past.load();
  });

  // An earlier answer for the same week can be changed.
  let isFilled = false;
  $effect(() => {
    if (!week || isFilled) return;
    isFilled = true;
    focus = week.existingReview?.nextWeekFocus ?? '';
    reflection = week.existingReview?.reflectionNote ?? '';
  });

  const tiles = $derived.by(() => {
    if (!week) return [];
    const done = week.completedTasks.length;
    const counts = new Map();
    for (const { category } of week.completedTasks) {
      if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    const [top] = [...counts].sort((a, b) => b[1] - a[1]);
    const left = money.week.leftCentavos;
    const budget = money.week.weeklyBudgetCentavos;
    return [
      { value: done, note: `tasks done, out of ${done + week.unaccomplishedTasks.length}` },
      {
        value: top?.[0] ?? 'Nothing yet',
        note: top ? 'had the most done tasks' : 'no finished tasks with a category',
      },
      {
        value: peso(money.week.spentCentavos),
        note: budget
          ? `spent, ${peso(Math.abs(left))} ${left < 0 ? 'over' : 'under'} your allowance`
          : 'spent',
      },
      {
        value: formatSleepDuration(week.energySummary.avgSleepMinutes),
        note: `average sleep, ${habitPct}% of habits done`,
      },
    ];
  });

  async function save() {
    await review.complete({
      weekDate: date,
      dispositions: Object.fromEntries(
        week.unaccomplishedTasks.map((task) => [task.id, chosen[task.id] ?? 'moved_next_week'])
      ),
      nextWeekFocus: focus.trim(),
      reflectionNote: reflection.trim(),
      totalSpentCentavos: money.week.spentCentavos,
      closingBalanceCentavos: money.totalBalanceCentavos,
      habitCompletionPct: habitPct,
    });
    const stars = await awardStars('sunday_reset', date);
    await plannerDay.refresh();
    showToast(`Sunday Reset saved.${stars ? ` Chesty earned ${stars} stars.` : ''}`);
  }
</script>

<Sheet
  wide
  {onclose}
  title="Sunday Reset"
  description="Close the week calmly. Nothing here is a grade."
  submitLabel="Save and start fresh"
  canSubmit={Boolean(week) && view === 'week'}
  onsubmit={save}
>
  <Segmented
    label="Which weeks"
    items={[
      { value: 'week', label: 'This week' },
      { value: 'past', label: 'Past weeks' },
    ]}
    value={view}
    onchange={(next) => (view = next)}
  />
  {#if view === 'week'}
    {#if !week}
      <p class="empty" role="status">{weekReview.error ?? 'Gathering your week…'}</p>
    {:else}
      <section class="wrapped" aria-labelledby="wrapped-title">
        <p>{friendlyDate(week.weekStart, 'short')} to {friendlyDate(week.resetDate, 'short')}</p>
        <h3 id="wrapped-title" class="font-display">Your week, wrapped</h3>
        <ul class="wrapped__tiles">
          {#each tiles as tile, at (at)}
            <li><strong class="tabular">{tile.value}</strong> <span>{tile.note}</span></li>
          {/each}
        </ul>
      </section>
      <p class="quiet">{week.financeTimingNote}</p>

      <section class="sect">
        <h3 class="list-title">
          {week.unaccomplishedTasks.length > 0
            ? `Still open (${week.unaccomplishedTasks.length})`
            : 'Nothing left open. You finished it all.'}
        </h3>
        <ul class="rows">
          {#each week.unaccomplishedTasks as task (task.id)}
            <li class="row reset-task">
              <span class="row__main">
                <strong>{task.title}</strong>
                <span class="row__sub">
                  {PRIORITY_META[task.priority].shortLabel}{task.scheduledDate
                    ? `, planned for ${friendlyDate(task.scheduledDate, 'short')}`
                    : ''}
                </span>
              </span>
              <Segmented
                label="What happens to {task.title}"
                items={CHOICES}
                value={chosen[task.id] ?? 'moved_next_week'}
                onchange={(next) => (chosen[task.id] = next)}
              />
            </li>
          {/each}
        </ul>
      </section>
      <Field label="Main focus for next week" maxlength={300} bind:value={focus} />
      <TextArea
        label="What felt good, or heavy? (optional)"
        maxlength={1500}
        rows={2}
        bind:value={reflection}
      />
    {/if}
  {:else if !past.data}
    <p class="empty" role="status">{past.error ?? 'Opening past weeks…'}</p>
  {:else if past.data.length === 0}
    <p class="empty">No saved weeks yet. Each Sunday Reset you save is kept here.</p>
  {:else}
    <ul class="rows">
      {#each past.data as saved (saved.id)}
        <li class="past-week">
          <strong>
            {friendlyDate(saved.weekStart, 'short')} to {friendlyDate(saved.resetDate, 'short')}
          </strong>
          <span class="quiet">
            {saved.tasksCompletedCount} done, {saved.tasksUnaccomplishedCount} left open, {peso(
              saved.totalSpentCentavos
            )} spent
          </span>
          {#if saved.nextWeekFocus}<span>Focus: {saved.nextWeekFocus}</span>{/if}
          {#if saved.reflectionNote}<span class="font-hand">{saved.reflectionNote}</span>{/if}
          {#each saved.unaccomplishedItems as item (item.taskId)}
            <span class="quiet">{item.title}, {KEPT_AS[item.disposition]}</span>
          {/each}
        </li>
      {/each}
    </ul>
  {/if}
</Sheet>
