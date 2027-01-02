<script>
  import CalendarPage from '../lib/planner/CalendarPage.svelte';
  import GoalsPage from '../lib/planner/GoalsPage.svelte';
  import HabitsPage from '../lib/planner/HabitsPage.svelte';
  import MealsPage from '../lib/planner/MealsPage.svelte';
  import TodayPage from '../lib/planner/TodayPage.svelte';
  import { day, plannerDay } from '../lib/stores/planner.svelte.js';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space, tab } = $props();

  const PAGES = {
    today: TodayPage,
    calendar: CalendarPage,
    habits: HabitsPage,
    goals: GoalsPage,
    meals: MealsPage,
  };
  const Page = $derived(PAGES[tab]);

  $effect(() => void plannerDay.load(day.date));
</script>

<SpaceHeader {space} {tab} />

<div
  id="space-panel"
  class="space-panel"
  role="tabpanel"
  aria-labelledby="space-panel-tab-{tab}"
  data-tab={tab}
>
  <Page />
</div>
