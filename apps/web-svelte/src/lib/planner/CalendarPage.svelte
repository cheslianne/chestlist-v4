<script>
  import { addCalendarDays, friendlyDate } from '@chestlist/domain/dates';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { goTo } from '../state/router.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';
  import { day, plannerDay } from '../stores/planner.svelte.js';
  import { goalYear } from '../stores/year.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import CalendarItem from './CalendarItem.svelte';
  import GoogleCalendar from './GoogleCalendar.svelte';
  import OpenTasks from './OpenTasks.svelte';
  import Projects from './Projects.svelte';
  import { calendarItems, moneyDates, monthDates, weekDates } from './calendar.js';
  import { monthName, shiftMonth } from './choices.js';

  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const IN_A_BOX = 3;

  let view = $state('week');
  let hasMoney = $state(true);
  let isConnecting = $state(false);

  $effect(() => void goalYear.load(Number(day.date.slice(0, 4))));

  const markers = $derived(hasMoney ? moneyDates(money.activeDebts, money.goals) : []);
  const step = (by) =>
    day.pick(view === 'week' ? addCalendarDays(day.date, by * 7) : shiftMonth(day.date, by));
  const heading = $derived.by(() => {
    if (view === 'month') return monthName(day.date);
    const dates = weekDates(day.date);
    return `${friendlyDate(dates[0], 'short')} to ${friendlyDate(dates[6], 'short')}`;
  });

  function openDay(date) {
    day.pick(date);
    void goTo('/planner/today');
  }
</script>

<Loaded
  data={plannerDay.data}
  error={plannerDay.error}
  retry={() => plannerDay.refresh()}
  label="your calendar"
>
  {#snippet children(data)}
    {@render calendar({
      tasks: data.tasks,
      blocks: data.monthBlocks,
      events: data.googleEvents,
      markers,
    })}
    <div class="at-stack at-stack--pair">
      <OpenTasks {data} date={day.date} />
      <Projects projects={data.projects} />
    </div>
  {/snippet}
</Loaded>

{#snippet calendar(source)}
  <section class="sk-card calendar" aria-labelledby="calendar-title">
    <header class="sk-calendar-head calendar__head">
      <button
        type="button"
        class="ui-icon-button"
        aria-label="Previous {view}"
        onclick={() => step(-1)}
      >
        <ChevronLeft size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <h2 id="calendar-title" class="font-display" aria-live="polite">{heading}</h2>
      <button type="button" class="ui-icon-button" aria-label="Next {view}" onclick={() => step(1)}>
        <ChevronRight size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </header>
    <div class="calendar__tools">
      <Segmented
        label="Show"
        items={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
        value={view}
        onchange={(next) => (view = next)}
      />
      {#if !day.isToday}
        <KeycapButton variant="ghost" onclick={() => day.pick(clock.today)}>Today</KeycapButton>
      {/if}
      <label class="ui-check">
        <input type="checkbox" bind:checked={hasMoney} /> Debt and savings dates
      </label>
      <KeycapButton variant="porcelain" onclick={() => (isConnecting = true)}>
        Google Calendar
      </KeycapButton>
    </div>
    {#if view === 'week'}
      <ol class="cal-week">
        {#each weekDates(day.date) as date (date)}
          {@render weekDay(date, calendarItems(source, date))}
        {/each}
      </ol>
    {:else}
      <div class="cal-month">
        {#each WEEKDAYS as name (name)}
          <span class="cal-month__name" aria-hidden="true">{name}</span>
        {/each}
        {#each monthDates(day.date) as date (date)}
          {@render monthDay(date, calendarItems(source, date).items)}
        {/each}
      </div>
      <p class="quiet calendar__note">Pick a day to open it in Today.</p>
    {/if}
  </section>
{/snippet}

{#snippet weekDay(date, { items, hiddenCount })}
  <li class="cal-week__day" data-today={date === clock.today}>
    <div class="cal-week__head">
      <h3>{friendlyDate(date, 'short', date)}{date === clock.today ? ', today' : ''}</h3>
      <button
        type="button"
        class="ui-link"
        aria-label="Open {friendlyDate(date)}"
        onclick={() => openDay(date)}
      >
        Open
      </button>
    </div>
    {#if items.length > 0}
      <ul class="cal-week__items">
        {#each items as item (item.id)}<li><CalendarItem {item} /></li>{/each}
      </ul>
    {/if}
    {#if hiddenCount > 0}
      <p class="quiet">{hiddenCount} other {hiddenCount === 1 ? 'plan' : 'plans'} that day</p>
    {:else if items.length === 0}
      <p class="quiet">Free so far</p>
    {/if}
  </li>
{/snippet}

{#snippet monthDay(date, items)}
  <button
    type="button"
    class="cal-month__day"
    data-outside={date.slice(0, 7) !== day.date.slice(0, 7)}
    aria-current={date === clock.today ? 'date' : undefined}
    aria-label="{friendlyDate(date)}{items.length
      ? `: ${items.map((item) => item.title).join(', ')}`
      : ', nothing planned'}"
    onclick={() => openDay(date)}
  >
    <span class="cal-month__number tabular">{Number(date.slice(8))}</span>
    {#each items.slice(0, IN_A_BOX) as item (item.id)}
      <span class="cal-month__item" style:--tape={item.color}>{item.title}</span>
    {/each}
    {#if items.length > IN_A_BOX}
      <span class="cal-month__more">{items.length - IN_A_BOX} more</span>
    {/if}
  </button>
{/snippet}

{#if isConnecting}<GoogleCalendar onclose={() => (isConnecting = false)} />{/if}
