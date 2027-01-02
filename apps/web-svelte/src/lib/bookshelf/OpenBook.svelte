<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import Star from '@lucide/svelte/icons/star';
  import { untrack } from 'svelte';
  import { clock } from '../stores/clock.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import { WEEKDAYS, monthCells } from '../ui/month-cells.js';
  import Segmented from '../ui/Segmented.svelte';
  import BookSheet from './BookSheet.svelte';
  import DaySheet from './DaySheet.svelte';
  import FlipBook from './FlipBook.svelte';

  /** The book taken from the shelf: a calendar of photos, or pages to turn. */
  let { book, days, month } = $props();

  const VIEWS = [
    { value: 'calendar', label: 'Photo calendar' },
    { value: 'pages', label: 'Flip book' },
  ];
  let view = $state('calendar');
  let editing = $state(null);
  let isCustomizing = $state(false);

  const grid = monthCells(`${untrack(() => month)}-01`);
  const byDate = $derived(new Map(days.map((day) => [day.memoryDate, day])));
  const photoDays = $derived(days.filter((day) => day.photos.length > 0));
</script>

<section class="sk-card at-card sect" aria-labelledby="book-title">
  <header class="sect__head">
    <div class="hero-text">
      <h2 id="book-title" class="font-display sect__title">{book.title}</h2>
      {#if book.favoriteQuote}<p class="font-hand book-quote">{book.favoriteQuote}</p>{/if}
    </div>
    <div class="sect__tools">
      <Segmented label="Show" items={VIEWS} value={view} onchange={(next) => (view = next)} />
      <KeycapButton variant="ghost" onclick={() => (isCustomizing = true)}>Customize book</KeycapButton>
    </div>
  </header>
  {#if view === 'calendar'}
    <div class="month-grid">
      <div class="month-grid__days photo-month">
        {#each WEEKDAYS as name (name)}
          <span class="month-grid__name" aria-hidden="true">{name}</span>
        {/each}
        {#each grid.dates as date, at (date)}
          {const day = $derived(byDate.get(date))}
          <button
            type="button"
            class="photo-day"
            style:grid-column-start={at === 0 ? grid.before + 1 : undefined}
            style:--accent={day?.accentColor}
            data-marked={Boolean(day)}
            aria-current={date === clock.today ? 'date' : undefined}
            aria-label="{friendlyDate(date, 'short')}: {day
              ? `${day.photos.length} photos${day.isFavorite ? ', favorite' : ''}`
              : 'add a memory'}"
            disabled={date > clock.today}
            onclick={() => (editing = date)}
          >
            {#if day?.photos[0]}
              <img src={day.photos[0].thumbUrl ?? day.photos[0].imageUrl} alt="" loading="lazy" />
            {/if}
            <span class="photo-day__number tabular">{Number(date.slice(8))}</span>
            {#if day?.isFavorite}
              <Star
                class="photo-day__star"
                size={14}
                strokeWidth={2}
                fill="currentColor"
                aria-hidden="true"
              />
            {/if}
          </button>
        {/each}
      </div>
    </div>
    {#if photoDays.length === 0}<p class="empty">Pick a day to add its first photo.</p>{/if}
  {:else}
    <FlipBook {book} {days} onedit={(date) => (editing = date)} />
  {/if}
</section>

{#if editing}
  <DaySheet date={editing} day={byDate.get(editing)} onclose={() => (editing = null)} />
{/if}
{#if isCustomizing}<BookSheet {book} {month} onclose={() => (isCustomizing = false)} />{/if}
