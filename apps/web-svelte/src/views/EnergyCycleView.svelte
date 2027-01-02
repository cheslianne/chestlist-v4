<script>
  import DashboardPage from '../lib/energy/DashboardPage.svelte';
  import MoodPage from '../lib/energy/MoodPage.svelte';
  import TrackersPage from '../lib/energy/TrackersPage.svelte';
  import { day, plannerDay } from '../lib/stores/planner.svelte.js';
  import { energy } from '../lib/stores/year.svelte.js';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space, tab } = $props();

  const PAGES = { dashboard: DashboardPage, 'mood-patterns': MoodPage, trackers: TrackersPage };
  const Page = $derived(PAGES[tab]);

  $effect(() => {
    void energy.load(day.date);
    void plannerDay.load(day.date);
  });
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
