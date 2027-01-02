<script>
  import { addCalendarDays } from '@chestlist/domain/dates';
  import { clock } from '../stores/clock.svelte.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import { findEntries } from './draft.js';
  import { DIARY_MOODS, DIARY_MOOD_COLORS, DIARY_MOOD_STICKERS } from './moods.js';

  let { entries, openId, onopen } = $props();

  const PAGE = 8;
  const MOODS = [
    { value: '', label: 'Every mood' },
    ...DIARY_MOODS.map(({ mood }) => ({ value: mood, label: mood })),
  ];
  let text = $state('');
  let mood = $state('');
  let count = $state(PAGE);

  const found = $derived(findEntries(entries, { text, mood: mood || null }));
  const isFiltered = $derived(Boolean(text.trim() || mood));
  const week = $derived(
    entries.filter((entry) => entry.date > addCalendarDays(clock.today, -7)).reverse()
  );
</script>

<section id="diary-entries" class="sk-card at-card sect" aria-labelledby="entries-title" tabindex="-1">
  <header class="sect__head">
    <h2 id="entries-title" class="font-display sect__title">Past entries</h2>
    <span class="quiet tabular">{entries.length}</span>
  </header>
  {#if week.length > 0}
    <div class="hero-text">
      <h3 class="quiet">Moods in the last 7 days</h3>
      <div class="mood-strip" role="img" aria-label={week.map((entry) => entry.mood).join(', ')}>
        {#each week as entry (entry.id)}
          <span style:background-color={DIARY_MOOD_COLORS[entry.mood]}></span>
        {/each}
      </div>
    </div>
  {/if}
  {#if entries.length > 0}
    <div class="entry-search">
      <Field label="Search" type="search" placeholder="A word or a place" bind:value={text} />
      <SelectField label="Mood" options={MOODS} bind:value={mood} />
    </div>
    {#if isFiltered}
      <p class="quiet" role="status">
        {found.length}
        {found.length === 1 ? 'entry' : 'entries'} found across all years
      </p>
    {/if}
    <ul class="entries">
      {#each found.slice(0, count) as entry (entry.id)}
        <li>
          <button
            type="button"
            class="entry"
            aria-current={entry.id === openId}
            onclick={() => onopen(entry)}
          >
            <MoodSticker mood={DIARY_MOOD_STICKERS[entry.mood]} size={38} />
            <span class="row__main">
              <strong>{entry.formattedDate ?? entry.date}</strong>
              <span class="entry__text font-hand">{entry.content}</span>
              <span class="row__sub">
                {entry.mood}{entry.attachedSong ? `, ${entry.attachedSong.title}` : ''}
              </span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
    {#if found.length > count}
      <KeycapButton variant="porcelain" onclick={() => (count += PAGE)}>Show more</KeycapButton>
    {/if}
  {:else}
    <p class="empty">Nothing written yet. Your first page is open.</p>
  {/if}
</section>
