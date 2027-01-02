<script>
  import { EMOTIONS, MAX_EMOTIONS_PER_DAY } from '@chestlist/domain/checkins';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { trackerYear } from '../stores/energy.svelte.js';
  import { checkin, energy, saveDayCheckin } from '../stores/year.svelte.js';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import { toggleMood } from './moods.js';

  /** Each tap saves straight into the day's check-in, as an edit (ADR-086). */
  let { date } = $props();

  let isSaving = $state(false);
  const emotions = $derived(checkin.data?.checkin.emotions ?? []);
  const isFull = $derived(emotions.length >= MAX_EMOTIONS_PER_DAY);

  const show = (next) =>
    checkin.patch((now) => ({ ...now, checkin: { ...now.checkin, emotions: next } }));

  async function tap(key) {
    if (isSaving) return;
    const before = emotions;
    const next = toggleMood(before, key);
    if (next === before) return;
    isSaving = true;
    show(next);
    const ok = await act(async () => {
      const saved = await saveDayCheckin({ date, part: 'edit', emotions: next });
      if (saved.queued) {
        showToast('Mood kept on this device. It is sent once you are back online.');
      } else void Promise.all([energy.refresh(), trackerYear.refresh()]);
    });
    if (!ok) show(before);
    isSaving = false;
  }
</script>

{#if date > clock.today}
  <p class="empty">This day has not come yet. Pick today or an earlier day to log a mood.</p>
{:else if checkin.error && !checkin.data}
  <ErrorNote>{checkin.error}</ErrorNote>
{:else}
  <div class="mood-tray" role="group" aria-label="Moods, up to {MAX_EMOTIONS_PER_DAY}">
    {#each EMOTIONS as mood (mood.key)}
      {const isOn = $derived(emotions.includes(mood.key))}
      <button
        type="button"
        class="ui-chip mood-chip"
        aria-pressed={isOn}
        disabled={!checkin.data || (isFull && !isOn)}
        onclick={() => tap(mood.key)}
      >
        <MoodSticker mood={mood.key} size={34} />
        {mood.label}
      </button>
    {/each}
  </div>
  <p class="quiet">
    {isFull ? 'Three picked. Tap one again to change it.' : 'Pick up to three. Each tap saves.'}
  </p>
{/if}
