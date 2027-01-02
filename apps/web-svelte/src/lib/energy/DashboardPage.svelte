<script>
  import { clock } from '../stores/clock.svelte.js';
  import { movement } from '../stores/energy.svelte.js';
  import { day } from '../stores/planner.svelte.js';
  import { energy } from '../stores/year.svelte.js';
  import DayPicker from '../ui/DayPicker.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import PhoneFold from '../ui/PhoneFold.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import CycleCard from './CycleCard.svelte';
  import DayPlanCard from './DayPlanCard.svelte';
  import EnergyCard from './EnergyCard.svelte';
  import MovementCard from './MovementCard.svelte';
  import SleepCard from './SleepCard.svelte';
  import StatsCard from './StatsCard.svelte';
  import StreakCard from './StreakCard.svelte';
  import WatchSync from './WatchSync.svelte';

  /** Phones show one of these three at a time; wider screens show them all (ADR-086). */
  const CARDS = [
    { value: 'stats', label: 'Stats' },
    { value: 'streak', label: 'Streak' },
    { value: 'movement', label: 'Movement' },
  ];
  let card = $state('stats');

  $effect(() => void movement.load(day.date));
</script>

<DayPicker date={day.date} today={clock.today} onpick={day.pick} />
<Loaded
  data={energy.data}
  error={energy.error}
  retry={() => energy.refresh()}
  label="your energy page"
>
  {#snippet children(data)}
    <div class="energy-pair">
      <div class="energy-column">
        <EnergyCard {data} date={day.date} />
        <DayPlanCard {data} date={day.date} />
      </div>
      <SleepCard {data} date={day.date} />
    </div>
    <div class="energy-switch">
      <Segmented
        label="Show"
        block
        items={CARDS}
        value={card}
        onchange={(next) => (card = next)}
      />
    </div>
    <div class="energy-trio" data-shown={card}>
      <div data-card="stats"><StatsCard {data} date={day.date} /></div>
      <div data-card="streak"><StreakCard fitness={data.fitness} /></div>
      <div data-card="movement"><MovementCard data={movement.data} error={movement.error} /></div>
    </div>
    <PhoneFold label="Cycle"><CycleCard {data} date={day.date} /></PhoneFold>
    <PhoneFold label="Watch sync"><WatchSync /></PhoneFold>
  {/snippet}
</Loaded>
