<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { clock } from '../stores/clock.svelte.js';
  import { trackerYear } from '../stores/energy.svelte.js';
  import Loaded from '../ui/Loaded.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import { MONTHS, isRealDate, stripes, trackerGroups, trackerSummary } from './trackers.js';

  const DAYS = Array.from({ length: 31 }, (_, at) => at + 1);
  const uid = $props.id();

  const thisYear = $derived(Number(clock.today.slice(0, 4)));
  let shownYear = $state(null);
  let key = $state('emotions');
  let pickedDate = $state(null);
  const year = $derived(shownYear ?? thisYear);
  const picked = $derived(pickedDate?.startsWith(`${year}-`) ? pickedDate : null);

  $effect(() => void trackerYear.load(year));
</script>

<Loaded
  data={trackerYear.data}
  error={trackerYear.error}
  retry={() => trackerYear.refresh()}
  label="your trackers"
>
  {#snippet children(data)}
    {const groups = $derived(trackerGroups(data.habits ?? []))}
    {const tracker = $derived(groups.flatMap((g) => g.trackers).find((t) => t.key === key) ?? groups[0].trackers[0])}
    {const byDate = $derived(new Map(data.days.map((day) => [day.logDate, day])))}
    {const summary = $derived(trackerSummary(tracker, data.days))}
    <section class="sk-card at-card sect" aria-labelledby="tracker-title">
      <header class="sect__head">
        <h2 id="tracker-title" class="font-display sect__title">{tracker.label} in {year}</h2>
        <Medallion icon="calendar" />
      </header>
      <div class="tracker-tools">
        <div class="ui-field">
          <label class="ui-field__top" for="{uid}-kind">Tracker</label>
          <select id="{uid}-kind" class="chest-input" bind:value={key}>
            {#each groups as { group, trackers } (group)}
              <optgroup label={group}>
                {#each trackers as option (option.key)}
                  <option value={option.key}>
                    {option.label}{option.auto ? ' (from your watch)' : ''}
                  </option>
                {/each}
              </optgroup>
            {/each}
          </select>
        </div>
        <div class="tracker-year" role="group" aria-label="Year">
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Previous year"
            onclick={() => (shownYear = year - 1)}
          >
            <ChevronLeft size={19} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <strong class="tabular" aria-live="polite">{year}</strong>
          <button
            type="button"
            class="ui-icon-button"
            aria-label="Next year"
            disabled={year >= thisYear}
            onclick={() => (shownYear = year + 1)}
          >
            <ChevronRight size={19} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p>{summary ?? emptyText(tracker)}</p>
      <div class="tracker">
        <table class="tracker__grid">
          <caption class="sr-only">
            {tracker.label}, one square per day. Use "See a day" below to read one.
          </caption>
          <thead>
            <tr>
              <td></td>
              {#each MONTHS as month (month.number)}
                <th scope="col"><abbr title={month.short}>{month.letter}</abbr></th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each DAYS as number (number)}
              <tr>
                <th scope="row" class="tabular">{number}</th>
                {#each MONTHS as month (month.number)}
                  {const date = $derived(`${year}-${month.number}-${String(number).padStart(2, '0')}`)}
                  <td>
                    {#if isRealDate(date)}
                      {const entry = $derived(byDate.get(date))}
                      <!-- A mouse or finger shortcut. The date field below does the same by keyboard. -->
                      <button
                        type="button"
                        class="tracker__cell"
                        tabindex="-1"
                        data-picked={date === picked}
                        data-today={date === clock.today}
                        style:--stripes={entry && stripes(tracker.colorsFor(entry))}
                        aria-label="{friendlyDate(date, 'short')}: {(entry &&
                          tracker.describe(entry)) ??
                          'no entry'}"
                        onclick={() => (pickedDate = date)}
                      ></button>
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
        <div class="tracker__side">
          <ul class="legend legend--list" aria-label="Colors">
            {#each tracker.legend as item (item.label)}
              <li>
                <span class="legend__dot" style:background-color={item.color}></span>{item.label}
              </li>
            {/each}
          </ul>
          <div class="ui-field">
            <label class="ui-field__top" for="{uid}-day">See a day</label>
            <input
              id="{uid}-day"
              type="date"
              class="chest-input"
              min="{year}-01-01"
              max="{year}-12-31"
              value={picked ?? ''}
              onchange={(event) => (pickedDate = event.currentTarget.value || null)}
            />
          </div>
          <p aria-live="polite">
            {#if picked}
              {const entry = $derived(byDate.get(picked))}
              <strong>{friendlyDate(picked, 'short')}</strong>
              {(entry && tracker.describe(entry)) ?? 'Nothing logged'}
            {/if}
          </p>
        </div>
      </div>
    </section>
  {/snippet}
</Loaded>

<script module>
  const emptyText = (tracker) =>
    tracker.auto
      ? 'Nothing here yet. It fills in when your watch syncs.'
      : 'Nothing logged yet. It fills in from your check-ins and habits.';
</script>
