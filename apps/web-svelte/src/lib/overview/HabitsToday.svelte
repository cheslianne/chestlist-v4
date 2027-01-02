<script>
  import { follow } from '../state/router.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { habitMonth, habitsDue, stampHabit } from '../stores/planner.svelte.js';
  import Stamp from '../ui/Stamp.svelte';

  let { date } = $props();

  const habits = $derived(habitsDue(habitMonth.data, date));
  const done = $derived(habits.filter((habit) => habit.isDone).length);
  const isAhead = $derived(date > clock.today);
</script>

<section class="sk-card at-card sect" aria-labelledby="habits-today-title">
  <div class="sect__head">
    <h2 id="habits-today-title" class="font-display sect__title">
      {date === clock.today ? 'Habits today' : 'Habits that day'}
    </h2>
    {#if habits.length > 0}
      <span class="at-badge tabular" data-tone={done === habits.length ? 'good' : undefined}>
        {done} of {habits.length} stamped
      </span>
    {/if}
  </div>
  {#if !habitMonth.data}
    <p class="quiet" role="status">{habitMonth.error ?? 'Opening your habits…'}</p>
  {:else if habits.length === 0}
    <p class="empty">
      No daily habits for this day.
      <a class="ui-link" href="/planner/habits" onclick={follow()}>Add one in Planner</a>
    </p>
  {:else}
    <ul class="habit-stamps">
      {#each habits as habit (habit.id)}
        <li>
          <Stamp
            done={habit.isDone}
            disabled={isAhead}
            label={habit.title}
            onclick={() => stampHabit(habit, date, !habit.isDone)}
          />
          <span aria-hidden="true">{habit.title}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>
