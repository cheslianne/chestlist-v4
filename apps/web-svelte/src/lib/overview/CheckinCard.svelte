<script>
  import { emotionInfo, suggestedCheckinPart } from '@chestlist/domain/checkins';
  import { friendlyDate } from '@chestlist/domain/dates';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { slide } from 'svelte/transition';
  import { clock } from '../stores/clock.svelte.js';
  import { habitMonth, habitsDue } from '../stores/planner.svelte.js';
  import { checkin as store } from '../stores/year.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import { ms } from '../ui/motion.js';
  import CheckinForm from './CheckinForm.svelte';

  /** Morning and night, a minute each (ADR-030). Closed until it is asked for. */
  let { date } = $props();

  const day = $derived(store.data);
  const checkin = $derived(day?.checkin);
  const habits = $derived(habitsDue(habitMonth.data, date));
  const isDone = $derived({
    morning: Boolean(checkin?.morningDoneAt),
    night: Boolean(checkin?.nightDoneAt),
  });
  const suggested = $derived.by(() => {
    if (!checkin) return 'morning';
    const hour = date === clock.today ? Math.floor(clock.minute / 60) : 23;
    return suggestedCheckinPart(checkin, hour) === 'morning' ? 'morning' : 'night';
  });

  let isOpen = $state(false);
  let picked = $state(null);
  let isEditing = $state(false);
  const part = $derived(picked ?? suggested);

  const status = $derived.by(() => {
    if (!checkin) return store.error ?? 'Opening your check-in…';
    if (isDone.morning && isDone.night) return 'Morning and night are done.';
    if (isDone.morning) return 'Morning is done. Night is still open.';
    if (isDone.night) return 'Night is done. Morning is still open.';
    return 'A minute in the morning and a minute at night.';
  });
  const action = $derived(
    isDone.morning && isDone.night ? 'View' : suggested === 'morning' ? 'Morning check-in' : 'Night check-in'
  );
</script>

{#snippet dots(label, value)}
  <div class="split">
    <span>{label}</span>
    <span class="dot-scale" role="img" aria-label={value ? `${value} of 5` : 'Not answered'}>
      {#each [1, 2, 3, 4, 5] as step (step)}<span data-on={step <= (value ?? 0)}></span>{/each}
    </span>
  </div>
{/snippet}

<section class="sk-card at-card sect" aria-labelledby="checkin-title">
  <div class="checkin-head">
    <ClayIcon name="heart" size={40} />
    <div class="checkin-head__text">
      <h2 id="checkin-title" class="font-display sect__title">
        {date === clock.today ? 'Daily check-in' : `Check-in for ${friendlyDate(date, 'short')}`}
      </h2>
      <p class="quiet">
        {status}
        {#if day?.streak.current > 1}{day.streak.current}-day streak.{/if}
        {#if day?.offline}You're offline, so it is kept on this device for now.{/if}
      </p>
    </div>
    <KeycapButton
      id="daily-checkin"
      variant={isOpen || (isDone.morning && isDone.night) ? 'porcelain' : 'primary'}
      aria-expanded={isOpen}
      disabled={!checkin}
      onclick={() => (isOpen = !isOpen)}
    >
      {isOpen ? 'Close' : action}
      <ChevronDown class={['turn', isOpen && 'turn--up']} size={16} strokeWidth={2} aria-hidden="true" />
    </KeycapButton>
  </div>

  {#if isOpen && checkin}
    <div class="sect" transition:slide={{ duration: ms(220) }}>
      <Segmented
        block
        label="Part of the day"
        items={[
          { value: 'morning', label: isDone.morning ? 'Morning, done' : 'Morning' },
          { value: 'night', label: isDone.night ? 'Night, done' : 'Night' },
        ]}
        value={part}
        onchange={(next) => {
          picked = next;
          isEditing = false;
        }}
      />
      {#if !isDone[part] || isEditing}
        {#key `${date}-${part}`}
          <CheckinForm
            {part}
            {date}
            {day}
            {habits}
            onsaved={() => {
              picked = part;
              isEditing = false;
            }}
          />
        {/key}
      {:else}
        {#if part === 'morning'}
          {@render dots('Sleep quality', checkin.sleepQuality)}
          {@render dots('Energy', checkin.energy)}
        {:else if checkin.emotions.length > 0}
          <ul class="mood-list">
            {#each checkin.emotions as key (key)}
              <li><MoodSticker mood={key} size={36} /> {emotionInfo(key).label}</li>
            {/each}
          </ul>
        {/if}
        {#if part === 'night' && checkin.positive}
          <p class="font-hand checkin-good">{checkin.positive}</p>
        {/if}
        {#if checkin.priorities.length > 0}
          <ol class="checkin-priorities">
            {#each checkin.priorities as priority, at (at)}
              <li class={[priority.done && 'is-done']}>{priority.text}</li>
            {/each}
          </ol>
        {/if}
        <div>
          <KeycapButton variant="porcelain" onclick={() => (isEditing = true)}>
            Edit {part} check-in
          </KeycapButton>
        </div>
      {/if}
    </div>
  {/if}
</section>
