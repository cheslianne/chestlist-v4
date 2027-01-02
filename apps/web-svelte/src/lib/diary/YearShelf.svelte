<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { buildShelf, shelfYears } from '@chestlist/domain/diaryShelf';
  import { emptyCloth } from '../keepsakes-cloth.js';
  import { clock } from '../stores/clock.svelte.js';
  import MonthGrid from '../ui/MonthGrid.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import { DIARY_MOOD_COLORS, DIARY_MOOD_STICKERS } from './moods.js';

  /** Each month of writing is a book. More entries make a taller one, with a band per mood. */
  let { entries, onopen } = $props();

  const SPINES = ['var(--c-primary)', 'var(--c-secondary)', 'var(--c-water)', 'var(--c-sticky-border)'];
  let month = $state(`${clock.today.slice(0, 7)}-01`);
  const year = $derived(Number(month.slice(0, 4)));
  const books = $derived(buildShelf(entries, year));
  const years = $derived(shelfYears(entries, Number(clock.today.slice(0, 4))));
  const byDate = $derived(Map.groupBy(entries, (entry) => entry.date));
  const height = (count) => (count === 0 ? 64 : Math.min(100, 74 + Math.min(count, 10) * 2.6));
  const dateOf = (number, inYear = year) => `${inYear}-${String(number).padStart(2, '0')}-01`;
</script>

<section class="sk-card at-card sect" aria-labelledby="year-title">
  <header class="sect__head">
    <h2 id="year-title" class="font-display sect__title">Your year in writing</h2>
    {#if years.length > 1}
      <SelectField
        label="Year"
        quiet
        options={years.map((value) => ({ value, label: String(value) }))}
        bind:value={() => year, (next) => (month = dateOf(Number(month.slice(5, 7)), next))}
      />
    {:else}
      <strong class="tabular">{year}</strong>
    {/if}
  </header>
  <div class="year-shelf">
    <div class="year-shelf__books">
      {#each books as book, at (book.month)}
        <button
          type="button"
          class={['sk-spine year-shelf__book', book.count === 0 && 'sk-spine--empty']}
          style:--spine={book.count > 0 ? SPINES[at % SPINES.length] : undefined}
          style:--cloth={emptyCloth(at)}
          style:block-size="{height(book.count)}%"
          aria-pressed={month.startsWith(dateOf(book.month).slice(0, 7))}
          aria-label="{book.name} {year}, {book.count} {book.count === 1 ? 'entry' : 'entries'}"
          onclick={() => (month = dateOf(book.month))}
        >
          <span class="year-shelf__bands" aria-hidden="true">
            {#each book.strip as mood, band (band)}
              <span style:background-color={DIARY_MOOD_COLORS[mood]}></span>
            {/each}
          </span>
          <span class="sk-spine-plate sk-spine-label year-shelf__name" aria-hidden="true">
            {book.name.slice(0, 3)}
          </span>
        </button>
      {/each}
    </div>
    <div class="sk-shelf" aria-hidden="true"></div>
  </div>
  <MonthGrid bind:month label="Entries by day" {cell} />
</section>

{#snippet cell(date)}
  {const written = $derived(byDate.get(date) ?? [])}
  <button
    type="button"
    class="month-day month-day--mood"
    aria-current={date === clock.today ? 'date' : undefined}
    aria-label="{friendlyDate(date, 'short')}: {written.map((entry) => entry.mood).join(', ') ||
      'nothing written'}"
    disabled={written.length === 0}
    onclick={() => onopen(written[0])}
  >
    <span class="tabular">{Number(date.slice(8))}</span>
    {#if written[0]}<MoodSticker mood={DIARY_MOOD_STICKERS[written[0].mood]} size={24} />{/if}
  </button>
{/snippet}
