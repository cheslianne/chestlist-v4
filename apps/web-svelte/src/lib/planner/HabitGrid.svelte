<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { describeHabitDays, isHabitDueOn, WEEKDAY_SHORT, weekdayOf } from '@chestlist/domain/habits';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { clock } from '../stores/clock.svelte.js';
  import { stampHabit } from '../stores/planner.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import { activityIcon } from './activity-icon.js';

  /** Daily habits by day, one enamel stamp for each day a habit is due. */
  let { habits, dates, stamped, stats, onedit } = $props();

  let scroller = $state();

  // A whole month is wider than the card, so it opens at today.
  $effect(() => {
    const today = dates.includes(clock.today) && scroller?.querySelector('[data-today="true"]');
    if (today) scroller.scrollLeft = today.offsetLeft - scroller.clientWidth / 2;
  });

  const aim = (habit) =>
    habit.daysOfWeek?.length
      ? describeHabitDays(habit.daysOfWeek)
      : habit.weeklyGoalCount >= 7
        ? 'Every day'
        : `${habit.weeklyGoalCount} days a week`;
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="habit-grid"
  bind:this={scroller}
  role="region"
  aria-label="Habit stamps by day"
  tabindex="0"
>
  <table>
    <thead>
      <tr>
        <th scope="col">Habit</th>
        {#each dates as date (date)}
          <th scope="col" data-today={date === clock.today}>
            <span class="habit-grid__weekday">{WEEKDAY_SHORT[weekdayOf(date)]}</span>
            <span class="tabular">{Number(date.slice(8))}</span>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each habits as habit (habit.id)}
        <tr>
          <th scope="row">
            <div class="habit-grid__habit">
              <Medallion icon={activityIcon(habit)} size={38} color={habit.color} />
              <span class="row__main">
                <strong>{habit.title}</strong>
                <span class="row__sub">
                  {#if stats.get(habit.id)?.currentStreak > 0}
                    <ClayIcon name="flame" size={15} />
                    {stats.get(habit.id).currentStreak}
                    {stats.get(habit.id).currentStreak === 1 ? 'day' : 'days'} in a row
                  {:else}
                    {aim(habit)}
                  {/if}
                </span>
              </span>
              <button
                type="button"
                class="ui-icon-button"
                aria-label="Edit {habit.title}"
                onclick={() => onedit(habit)}
              >
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </th>
          {#each dates as date (date)}
            <td data-today={date === clock.today}>
              {#if stamped.has(`${habit.id} ${date}`) || isHabitDueOn(habit, date)}
                <Stamp
                  done={stamped.has(`${habit.id} ${date}`)}
                  disabled={date > clock.today}
                  label="{habit.title}, {friendlyDate(date, 'short')}"
                  onclick={() => stampHabit(habit, date, !stamped.has(`${habit.id} ${date}`))}
                />
              {:else}
                <span class="habit-grid__off"><span class="sr-only">Not due</span></span>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
