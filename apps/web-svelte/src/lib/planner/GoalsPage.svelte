<script>
  import { LIFE_AREA_META } from '@chestlist/domain/planner';
  import { MONTH_LABELS_SHORT } from '@chestlist/domain/habits';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Plus from '@lucide/svelte/icons/plus';
  import { vision } from '../api/goals.js';
  import { clock } from '../stores/clock.svelte.js';
  import { plannerDay } from '../stores/planner.svelte.js';
  import { goalYear, visionYear } from '../stores/year.svelte.js';
  import Field from '../ui/Field.svelte';
  import FutureLetter from '../ui/FutureLetter.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import Meter from '../ui/Meter.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import LifeCompass from './LifeCompass.svelte';
  import YearGoal from './YearGoal.svelte';
  import YearGoalSheet from './YearGoalSheet.svelte';

  const thisYear = $derived(Number(clock.today.slice(0, 4)));
  let picked = $state(null);
  const year = $derived(picked ?? thisYear);
  /** null shows the whole year, or a month from 1 to 12 */
  let month = $state(null);
  /** null, 'new', or the goal being edited */
  let editing = $state(null);

  $effect(() => void goalYear.load(year));

  const goals = $derived(goalYear.data?.goals ?? []);
  const shown = $derived(month === null ? goals : goals.filter((goal) => goal.month === month));
  const reached = $derived(goals.filter((goal) => goal.status === 'achieved').length);
  const projectsFor = (goal) =>
    (plannerDay.data?.projects ?? []).filter((project) => project.goalId === goal.id);
  const isNow = (number) => year === thisYear && number === Number(clock.today.slice(5, 7));

  let isChoosingWord = $state(false);
  let word = $state('');
  let focus = $state('');

  function chooseWord() {
    word = goalYear.data?.visionYear?.wordOfYear ?? '';
    focus = goalYear.data?.visionYear?.yearlyFocus ?? '';
    isChoosingWord = true;
  }

  async function saveWord() {
    await vision.save(year, { wordOfYear: word.trim(), yearlyFocus: focus.trim() });
    await Promise.all([goalYear.refresh(), visionYear.refresh()]);
  }

  function goToYear(next) {
    picked = next;
    month = null;
  }
</script>

<div class="sect__head">
  <div class="month-pick">
    <button
      type="button"
      class="ui-icon-button ui-icon-button--raised"
      aria-label="Previous year"
      onclick={() => goToYear(year - 1)}
    >
      <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
    <h2 class="font-display sect__title tabular" aria-live="polite">{year}</h2>
    <button
      type="button"
      class="ui-icon-button ui-icon-button--raised"
      aria-label="Next year"
      onclick={() => goToYear(year + 1)}
    >
      <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </div>
  <KeycapButton onclick={() => (editing = 'new')}>
    <Plus size={17} strokeWidth={2} aria-hidden="true" /> New goal
  </KeycapButton>
</div>

<Loaded
  data={goalYear.data}
  error={goalYear.error}
  retry={() => goalYear.refresh()}
  label="your goals"
>
  {#snippet children(data)}
    <section class="sk-card at-card year-word" aria-label="Word of {year}">
      <div class="hero-text">
        <p class="quiet">Word of {year}</p>
        {#if data.visionYear?.wordOfYear}
          <strong class="font-display year-word__word">{data.visionYear.wordOfYear}</strong>
          {#if data.visionYear.yearlyFocus}<p>{data.visionYear.yearlyFocus}</p>{/if}
        {:else}
          <p>Pick one word to come back to all year, like steady or brave.</p>
        {/if}
        <div>
          <button type="button" class="ui-link" onclick={chooseWord}>
            {data.visionYear?.wordOfYear ? 'Change it' : 'Choose a word'}
          </button>
        </div>
      </div>
      {#if goals.length > 0}
        <div class="sect">
          <p>{reached} of {goals.length} {goals.length === 1 ? 'goal' : 'goals'} reached</p>
          <Meter percent={(reached / goals.length) * 100} label="Goals reached in {year}" />
        </div>
      {/if}
    </section>

    <section class="sect" aria-labelledby="months-title">
      <div class="sect__head">
        <h2 id="months-title" class="font-display sect__title">
          {month === null ? 'The year' : `Goals for ${MONTH_LABELS_SHORT[month - 1]}`}
        </h2>
        {#if month !== null}
          <button type="button" class="ui-link" onclick={() => (month = null)}>
            Show the whole year
          </button>
        {/if}
      </div>
      <div class="year-boxes" role="group" aria-label="Show one month">
        {#each MONTH_LABELS_SHORT as name, i (name)}
          <button
            type="button"
            class="sk-card year-box"
            aria-pressed={month === i + 1}
            aria-current={isNow(i + 1) ? 'date' : undefined}
            onclick={() => (month = month === i + 1 ? null : i + 1)}
          >
            <strong class="font-display">{name}</strong>
            {@render boxGoals(goals.filter((goal) => goal.month === i + 1))}
          </button>
        {/each}
      </div>
      {#if shown.length > 0}
        <ul class="year-goals">
          {#each shown as goal (goal.id)}
            <YearGoal {goal} projects={projectsFor(goal)} onedit={(next) => (editing = next)} />
          {/each}
        </ul>
      {:else}
        <p class="sk-card at-card empty">
          {month === null
            ? `What do you want from ${year}? Add a goal, then break it into small steps.`
            : 'No goals for this month yet.'}
        </p>
      {/if}
    </section>

    <LifeCompass items={data.compassItems ?? []} />
    {#key year}<FutureLetter {year} />{/key}
  {/snippet}
</Loaded>

{#snippet boxGoals(list)}
  {#each list.slice(0, 2) as goal (goal.id)}
    <span class={['year-box__goal', goal.status === 'achieved' && 'is-done']}>
      <span
        class="task__dot"
        style:background-color={LIFE_AREA_META[goal.lifeArea].color}
        aria-hidden="true"
      ></span>
      <span>{goal.title}</span>
    </span>
  {:else}
    <span class="quiet">No goals</span>
  {/each}
  {#if list.length > 2}<span class="quiet">{list.length - 2} more</span>{/if}
{/snippet}

{#if editing}
  <YearGoalSheet
    goal={editing === 'new' ? null : editing}
    {year}
    {month}
    onclose={() => (editing = null)}
  />
{/if}
{#if isChoosingWord}
  <Sheet
    title="Word of {year}"
    submitLabel="Save word"
    onclose={() => (isChoosingWord = false)}
    onsubmit={saveWord}
  >
    <Field label="Your word" placeholder="Steady" maxlength={80} data-autofocus bind:value={word} />
    <TextArea
      label="What it means to you (optional)"
      rows={3}
      maxlength={260}
      bind:value={focus}
    />
  </Sheet>
{/if}
