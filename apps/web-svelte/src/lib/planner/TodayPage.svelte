<script>
  import { addCalendarDays, friendlyDate } from '@chestlist/domain/dates';
  import { taskDay } from '@chestlist/domain/taskList';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { clock } from '../stores/clock.svelte.js';
  import { day, plannerDay, setWater } from '../stores/planner.svelte.js';
  import Affirmation from '../ui/Affirmation.svelte';
  import DateBlock from '../ui/DateBlock.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import WaterGlass from '../ui/WaterGlass.svelte';
  import WeekStrip from '../ui/WeekStrip.svelte';
  import DayNotes from './DayNotes.svelte';
  import DayTasks from './DayTasks.svelte';
  import FocusCard from './FocusCard.svelte';
  import Routines from './Routines.svelte';
  import TimePlan from './TimePlan.svelte';

  const openOn = (date) =>
    (plannerDay.data?.tasks ?? []).filter((t) => t.status !== 'done' && taskDay(t) === date).length;
</script>

<section class="sk-card at-card day-picker" aria-label="Day">
  <DateBlock date={day.date} />
  <div class="day-picker__name">
    <h2 class="font-display sect__title" aria-live="polite">{friendlyDate(day.date)}</h2>
    <div class="sect__tools">
      <input
        type="date"
        class="chest-input"
        aria-label="Go to a date"
        value={day.date}
        onchange={(event) => event.currentTarget.value && day.pick(event.currentTarget.value)}
      />
      {#if !day.isToday}
        <KeycapButton variant="porcelain" onclick={() => day.pick(clock.today)}>Today</KeycapButton>
      {/if}
    </div>
  </div>
  <div class="day-picker__week">
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Previous week"
      onclick={() => day.pick(addCalendarDays(day.date, -7))}
    >
      <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <WeekStrip date={day.date} today={clock.today} onpick={day.pick} count={openOn} />
    <button
      type="button"
      class="ui-icon-button"
      aria-label="Next week"
      onclick={() => day.pick(addCalendarDays(day.date, 7))}
    >
      <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </div>
</section>

<Loaded
  data={plannerDay.data}
  error={plannerDay.error}
  retry={() => plannerDay.refresh()}
  label="your day"
>
  {#snippet children(data)}
    <div class="at-stack at-stack--pair">
      <div class="at-stack">
        <DayTasks {data} date={day.date} />
        <Routines date={day.date} />
        <FocusCard {data} date={day.date} />
        {#key day.date}<DayNotes plan={data.dailyPlan} date={day.date} />{/key}
      </div>
      <div class="at-stack">
        <TimePlan {data} date={day.date} />
        <section class="sk-card at-card sect" aria-labelledby="water-title">
          <h2 id="water-title" class="font-display sect__title">Water</h2>
          <WaterGlass
            cups={data.dailyPlan.hydrationCups}
            target={data.dailyPlan.hydrationTarget || 8}
            onchange={(cups) => setWater(day.date, cups, data.dailyPlan.hydrationTarget || 8)}
          />
        </section>
        <Affirmation date={day.date} saved={data.dailyPlan.affirmation} />
      </div>
    </div>
  {/snippet}
</Loaded>
