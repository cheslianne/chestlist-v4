<script>
  import AchievementsPage from '../lib/achievements/AchievementsPage.svelte';
  import BookshelfPage from '../lib/bookshelf/BookshelfPage.svelte';
  import DiaryPage from '../lib/diary/DiaryPage.svelte';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space, tab } = $props();

  const PAGES = { diary: DiaryPage, bookshelf: BookshelfPage, achievements: AchievementsPage };
  const Page = $derived(PAGES[tab]);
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
