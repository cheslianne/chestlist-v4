<script>
  import { clock } from '../stores/clock.svelte.js';
  import { day } from '../stores/planner.svelte.js';
  import { checkin, energy } from '../stores/year.svelte.js';
  import DayPicker from '../ui/DayPicker.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import NoteList from '../ui/NoteList.svelte';
  import DayPlanCard from './DayPlanCard.svelte';
  import MoodMonth from './MoodMonth.svelte';
  import MoodPicker from './MoodPicker.svelte';
  import { moodNotes } from './moods.js';
  import PatternsCard from './PatternsCard.svelte';
  import WeatherNote from './WeatherNote.svelte';

  $effect(() => void checkin.load(day.date));
</script>

<DayPicker date={day.date} today={clock.today} onpick={day.pick} />
<Loaded
  data={energy.data}
  error={energy.error}
  retry={() => energy.refresh()}
  label="your moods"
>
  {#snippet children(data)}
    <div class="energy-pair">
      <section class="sk-card at-card sect" aria-labelledby="mood-title">
        <header class="sect__head">
          <h2 id="mood-title" class="font-display sect__title">How do you feel?</h2>
          <Medallion icon="heart" />
        </header>
        <MoodPicker date={day.date} />
        <hr class="ui-rule" />
        {#key day.date}<WeatherNote log={data.dailyLog} date={day.date} />{/key}
      </section>
      <MoodMonth moodsByDate={data.moodsByDate ?? {}}>
        <NoteList
          title="Your notes, last 30 days"
          days={moodNotes(data.recentLogs ?? [])}
          empty="Notes you save with your mood are listed here."
          onpick={day.pick}
        />
      </MoodMonth>
    </div>
    <div class="energy-pair">
      <PatternsCard {data} date={day.date} />
      <DayPlanCard {data} date={day.date} />
    </div>
  {/snippet}
</Loaded>
