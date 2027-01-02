<script>
  import { taskDay } from '@chestlist/domain/taskList';
  import { clock } from '../stores/clock.svelte.js';
  import { day, plannerDay, setWater } from '../stores/planner.svelte.js';
  import Affirmation from '../ui/Affirmation.svelte';
  import DayPicker from '../ui/DayPicker.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import WaterGlass from '../ui/WaterGlass.svelte';
  import DayNotes from './DayNotes.svelte';
  import DayTasks from './DayTasks.svelte';
  import FocusCard from './FocusCard.svelte';
  import Routines from './Routines.svelte';
  import TimePlan from './TimePlan.svelte';

  const openOn = (date) =>
    (plannerDay.data?.tasks ?? []).filter((t) => t.status !== 'done' && taskDay(t) === date).length;
</script>

<DayPicker date={day.date} today={clock.today} onpick={day.pick} count={openOn} />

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
        {#key day.date}
          <DayNotes
            plan={data.dailyPlan}
            tasks={data.tasks}
            past={data.pastDayNotes ?? []}
            date={day.date}
          />
        {/key}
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
