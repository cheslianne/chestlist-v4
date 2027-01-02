<script>
  import CourseCard from '../lib/learning/CourseCard.svelte';
  import CourseSheet from '../lib/learning/CourseSheet.svelte';
  import CourseTable from '../lib/learning/CourseTable.svelte';
  import { session } from '../lib/state/session.svelte.js';
  import { courses } from '../lib/stores/pursuits.svelte.js';
  import { studyTime } from '../lib/learning/courses.js';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';
  import Loaded from '../lib/ui/Loaded.svelte';
  import Medallion from '../lib/ui/Medallion.svelte';
  import Segmented from '../lib/ui/Segmented.svelte';
  import SpaceHeader from '../lib/ui/SpaceHeader.svelte';

  let { space } = $props();

  const LAYOUTS = [
    { value: 'cards', label: 'Cards' },
    { value: 'table', label: 'Table' },
  ];
  let layout = $state('cards');
  let isAdding = $state(false);
  void courses.load(session.userId);
</script>

<SpaceHeader {space} />

<div id="space-panel" class="space-panel">
  <Loaded
    data={courses.data}
    error={courses.error}
    retry={() => courses.refresh()}
    label="your courses"
  >
    {#snippet children(all)}
      {const active = $derived(all.filter((course) => course.status === 'in_progress'))}
      {const week = $derived(all.reduce((sum, course) => sum + course.minutesThisWeek, 0))}
      {#if all.length === 0}
        <section class="sk-card at-card space-empty">
          <Medallion icon={space.icon} size={88} />
          <h2 class="font-display">What are you learning?</h2>
          <p>Add a course or a topic, tick its lessons and see how far you are.</p>
          <KeycapButton onclick={() => (isAdding = true)}>Add a course</KeycapButton>
        </section>
      {:else}
        <div class="sect__head">
          <p>
            <strong class="tabular">{active.length}</strong> in progress,
            <strong class="tabular">{studyTime(week)}</strong> studied this week
          </p>
          <div class="sect__tools">
            <Segmented
              label="Layout"
              items={LAYOUTS}
              value={layout}
              onchange={(next) => (layout = next)}
            />
            <KeycapButton onclick={() => (isAdding = true)}>Add a course</KeycapButton>
          </div>
        </div>
        {#if layout === 'table'}
          <CourseTable courses={all} />
        {:else}
          <div class="courses">
            {#each all as course (course.id)}<CourseCard {course} />{/each}
          </div>
        {/if}
      {/if}
    {/snippet}
  </Loaded>
</div>

{#if isAdding}<CourseSheet onclose={() => (isAdding = false)} />{/if}
