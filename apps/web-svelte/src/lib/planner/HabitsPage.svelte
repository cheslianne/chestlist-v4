<script>
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import { onDestroy } from 'svelte';
  import { habits as api } from '../api/habits.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { habitMonth, habitsDue, nextToHabitMonth, stampHabit } from '../stores/planner.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import Meter from '../ui/Meter.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import HabitGrid from './HabitGrid.svelte';
  import HabitSheet from './HabitSheet.svelte';
  import { weekDates } from './calendar.js';
  import { monthName, shiftMonth } from './choices.js';
  import { datesOfMonth, longerStamps } from './habit-dates.js';

  const thisMonth = $derived(clock.today.slice(0, 7));
  let picked = $state(null);
  const month = $derived(picked ?? thisMonth);
  let view = $state('week');
  const isWeek = $derived(view === 'week' && month === thisMonth);

  const week = $derived(weekDates(clock.today));
  const otherMonth = $derived(week.map((date) => date.slice(0, 7)).find((m) => m !== thisMonth));

  $effect(() => void habitMonth.load(month));
  $effect(() => {
    if (isWeek && otherMonth) void nextToHabitMonth.load(otherMonth);
  });
  // Overview reads the current month from the same place.
  onDestroy(() => void habitMonth.load(clock.today.slice(0, 7)));

  /** null, 'new', or the habit being edited */
  let editing = $state(null);

  const all = $derived(habitMonth.data?.habits ?? []);
  const active = $derived(all.filter((habit) => !habit.isArchived));
  const daily = $derived(active.filter((habit) => habit.cadence === 'daily'));
  const longer = $derived(active.filter((habit) => habit.cadence !== 'daily'));
  const archived = $derived(all.filter((habit) => habit.isArchived));
  const stamped = $derived(
    new Set(
      [...(habitMonth.data?.logs ?? []), ...(isWeek ? (nextToHabitMonth.data?.logs ?? []) : [])]
        .filter((log) => log.completed)
        .map((log) => `${log.habitId} ${log.logDate}`)
    )
  );
  const analytics = $derived(habitMonth.data?.analytics);
  const stats = $derived(new Map(analytics?.perHabit.map((row) => [row.habitId, row])));
  const dueToday = $derived(month === thisMonth ? habitsDue(habitMonth.data, clock.today) : []);
  const mostKept = $derived(analytics?.topHabits.filter((h) => h.doneDays > 0) ?? []);

  const go = (by) => (picked = shiftMonth(`${month}-01`, by).slice(0, 7));
  const restore = (habit) =>
    act(async () => {
      await api.update(habit.id, { isArchived: false });
      await habitMonth.refresh();
    });
</script>

<div class="sect__head">
  <div class="month-pick">
    <button
      type="button"
      class="ui-icon-button ui-icon-button--raised"
      aria-label="Previous month"
      onclick={() => go(-1)}
    >
      <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <h2 class="font-display sect__title" aria-live="polite">{monthName(month)}</h2>
    <button
      type="button"
      class="ui-icon-button ui-icon-button--raised"
      aria-label="Next month"
      disabled={month >= thisMonth}
      onclick={() => go(1)}
    >
      <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </div>
  <KeycapButton onclick={() => (editing = 'new')}>
    <Plus size={17} strokeWidth={2} aria-hidden="true" /> New habit
  </KeycapButton>
</div>

<Loaded
  data={habitMonth.data}
  error={habitMonth.error}
  retry={() => habitMonth.refresh()}
  label="your habits"
>
  <section class="sk-card at-card sect" aria-labelledby="daily-title">
    <div class="sect__head">
      <div>
        <h3 id="daily-title" class="font-display sect__title">Daily habits</h3>
        {#if dueToday.length > 0}
          <p class="quiet">
            {dueToday.filter((h) => h.isDone).length} of {dueToday.length} stamped today
          </p>
        {/if}
      </div>
      {#if month === thisMonth && daily.length > 0}
        <Segmented
          label="Days shown"
          items={[
            { value: 'week', label: 'This week' },
            { value: 'month', label: 'Whole month' },
          ]}
          value={view}
          onchange={(next) => (view = next)}
        />
      {/if}
    </div>
    {#if daily.length === 0}
      <p class="empty">Pick one small thing to do most days, then stamp it here.</p>
    {:else}
      {#key `${month} ${isWeek}`}
        <HabitGrid
          habits={daily}
          dates={isWeek ? week : datesOfMonth(month)}
          {stamped}
          {stats}
          onedit={(habit) => (editing = habit)}
        />
      {/key}
    {/if}
  </section>

  <div class="at-stack at-stack--pair">
    {#if longer.length > 0}
      <section class="sk-card at-card sect" aria-labelledby="longer-title">
        <h3 id="longer-title" class="font-display sect__title">Weekly, monthly and yearly</h3>
        <ul class="rows">
          {#each longer as habit (habit.id)}
            <li class="row longer">
              <span class="row__main"><strong>{habit.title}</strong></span>
              <button
                type="button"
                class="ui-icon-button"
                aria-label="Edit {habit.title}"
                onclick={() => (editing = habit)}
              >
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <ul class="longer__stamps">
                {#each longerStamps(habit.cadence, month) as { date, label } (date)}
                  <li>
                    <Stamp
                      done={stamped.has(`${habit.id} ${date}`)}
                      label="{habit.title}, {label}"
                      onclick={() => stampHabit(habit, date, !stamped.has(`${habit.id} ${date}`))}
                    />
                    <span aria-hidden="true">{label}</span>
                  </li>
                {/each}
              </ul>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if mostKept.length > 0}
      <section class="sk-card at-card sect" aria-labelledby="kept-title">
        <div>
          <h3 id="kept-title" class="font-display sect__title">Most kept</h3>
          <p class="quiet">{analytics.momentumRings.monthPct}% of this month's stamps so far</p>
        </div>
        <ul class="sect">
          {#each mostKept as habit (habit.habitId)}
            <li class="kept">
              <span class="split">
                <span>{habit.title}</span>
                <span class="quiet tabular">
                  {habit.doneDays}
                  {habit.doneDays === 1 ? 'day' : 'days'}, best run {habit.bestStreak}
                </span>
              </span>
              <Meter percent={habit.percentage} label="{habit.title} kept" />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>

  {#if archived.length > 0}
    <details class="sk-card at-card fold">
      <summary>Archived habits ({archived.length})</summary>
      <ul class="rows">
        {#each archived as habit (habit.id)}
          <li class="row">
            <span class="row__main">
              <strong>{habit.title}</strong>
              <span class="row__sub">{LIFE_AREA_META[habit.lifeArea]?.label}</span>
            </span>
            <button
              type="button"
              class="ui-link"
              aria-label="Bring back {habit.title}"
              onclick={() => restore(habit)}
            >
              Bring back
            </button>
            <ConfirmButton
              label="Delete {habit.title}"
              title="Delete {habit.title}?"
              description="Its stamps and history are deleted too."
              confirmLabel="Delete habit"
              onconfirm={async () => {
                await api.remove(habit.id);
                await habitMonth.refresh();
              }}
            />
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</Loaded>

{#if editing}
  <HabitSheet habit={editing === 'new' ? null : editing} onclose={() => (editing = null)} />
{/if}
