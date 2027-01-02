<script>
  import { readingStats } from '@chestlist/domain/pursuits';
  import { library } from '../api/library.js';
  import { UserSafeError } from '../errors.js';
  import { clock } from '../stores/clock.svelte.js';
  import { changeLibrary } from '../stores/library.svelte.js';
  import Field from '../ui/Field.svelte';
  import Meter from '../ui/Meter.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { data } = $props();

  const MAX_GOAL = 365;
  let isEditing = $state(false);
  let target = $state('');
  const stats = $derived(readingStats(data.year, data.books, data.logs, clock.today));
  const facts = $derived([
    { label: 'Pages this year', value: stats.pagesThisYear.toLocaleString('en-PH') },
    { label: 'Reading days', value: stats.readingDays },
    { label: 'Days in a row', value: stats.streak },
  ]);

  function edit() {
    target = String(data.goalBooks ?? 12);
    isEditing = true;
  }

  async function save() {
    const books = Number(target);
    if (!Number.isInteger(books) || books < 1 || books > MAX_GOAL) {
      throw new UserSafeError(`Pick a number from 1 to ${MAX_GOAL}.`);
    }
    await changeLibrary(() => library.saveGoal(data.year, books));
  }
</script>

<section class="sk-card at-card sect reading-goal" aria-labelledby="goal-title">
  <header class="sect__head">
    <h2 id="goal-title" class="font-display sect__title">Reading goal for {data.year}</h2>
    <button type="button" class="ui-link" onclick={edit}>
      {data.goalBooks ? 'Change goal' : 'Set a goal'}
    </button>
  </header>
  {#if data.goalBooks}
    <p>
      <strong class="figure tabular">{stats.booksFinished}</strong>
      of {data.goalBooks} {data.goalBooks === 1 ? 'book' : 'books'} finished
    </p>
    <Meter
      percent={(stats.booksFinished / data.goalBooks) * 100}
      label="Reading goal"
      text="{stats.booksFinished} of {data.goalBooks} books"
    />
  {:else}
    <p>
      <strong class="figure tabular">{stats.booksFinished}</strong>
      {stats.booksFinished === 1 ? 'book' : 'books'} finished this year
    </p>
  {/if}
  <dl class="fact-grid fact-grid--three">
    {#each facts as { label, value } (label)}
      <div>
        <dt>{label}</dt>
        <dd class="tabular">{value}</dd>
      </div>
    {/each}
  </dl>
</section>

{#if isEditing}
  <Sheet
    title="Reading goal"
    submitLabel="Save goal"
    onsubmit={save}
    onclose={() => (isEditing = false)}
  >
    <Field
      label="Books in {data.year}"
      type="number"
      inputmode="numeric"
      min="1"
      max={MAX_GOAL}
      bind:value={target}
    />
  </Sheet>
{/if}
