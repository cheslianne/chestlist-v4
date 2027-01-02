<script>
  import {
    EMOTIONS,
    MAX_BOOK_TITLE_LENGTH,
    MAX_EMOTIONS_PER_DAY,
    MAX_POSITIVE_LENGTH,
    MAX_PRIORITY_LENGTH,
  } from '@chestlist/domain/checkins';
  import { untrack } from 'svelte';
  import { errorMessage } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { clock } from '../stores/clock.svelte.js';
  import { energy, saveDayCheckin } from '../stores/year.svelte.js';
  import { plannerDay, stampHabit } from '../stores/planner.svelte.js';
  import ErrorNote from '../ui/ErrorNote.svelte';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import MoodSticker from '../ui/MoodSticker.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Counter from './Counter.svelte';
  import ScalePicker from './ScalePicker.svelte';

  /** One half of the daily check-in. `part` is 'morning' or 'night'. */
  let { part, date, day, habits, onsaved } = $props();

  // The form starts from what is saved. Later reloads must not undo what is being typed.
  const { checkin, auto, lastBookTitle } = untrack(() => day);
  const screen = checkin.screenTimeMinutes;

  let sleepQuality = $state(checkin.sleepQuality);
  let energyLevel = $state(checkin.energy);
  let priorities = $state([0, 1, 2].map((at) => checkin.priorities[at]?.text ?? ''));

  let emotions = $state([...checkin.emotions]);
  let cried = $state(checkin.criedCount === null ? null : checkin.criedCount > 0 ? 'yes' : 'no');
  let criedCount = $state(Math.max(1, checkin.criedCount ?? 1));
  let positive = $state(checkin.positive);
  let prioritiesDone = $state(checkin.priorities.map((p) => p.done));
  let stamped = $state({});
  let water = $state(checkin.waterGlasses ?? auto.hydrationCups);
  let screenHours = $state(screen === null ? '' : String(Math.floor(screen / 60)));
  let screenMinutes = $state(screen === null ? '' : String(screen % 60));
  let bookTitle = $state(checkin.bookTitle || (checkin.nightDoneAt ? '' : (lastBookTitle ?? '')));
  let moments = $state({
    friends: Boolean(checkin.moments.friends),
    newPlace: Boolean(checkin.moments.newPlace),
    fastFood: Boolean(checkin.moments.fastFood),
  });

  let isBusy = $state(false);
  let error = $state(null);

  const MOMENTS = [
    ['friends', 'Saw friends'],
    ['newPlace', 'Went somewhere new'],
    ['fastFood', 'Had fast food'],
  ];

  function toggleEmotion(key) {
    if (emotions.includes(key)) emotions = emotions.filter((e) => e !== key);
    else if (emotions.length < MAX_EMOTIONS_PER_DAY) emotions = [...emotions, key];
  }

  const wasDone = (text, at) => checkin.priorities[at]?.text === text && checkin.priorities[at].done;

  const morning = () => ({
    sleepQuality,
    energy: energyLevel,
    priorities: priorities.map((text, at) => ({
      text: text.trim(),
      done: wasDone(text.trim(), at),
    })),
  });

  function night() {
    const hasScreenTime = screenHours !== '' || screenMinutes !== '';
    const minutes = Math.round(Number(screenHours) * 60 + Number(screenMinutes));
    return {
      emotions,
      criedCount: cried === null ? null : cried === 'yes' ? criedCount : 0,
      positive: positive.trim(),
      waterGlasses: water,
      screenTimeMinutes: hasScreenTime ? Math.min(1440, Math.max(0, minutes || 0)) : null,
      bookTitle: bookTitle.trim(),
      moments: { ...moments },
      priorities: checkin.priorities.map((p, at) => ({ text: p.text, done: prioritiesDone[at] })),
    };
  }

  async function save(event) {
    event.preventDefault();
    if (isBusy) return;
    isBusy = true;
    error = null;
    try {
      const saved = await saveDayCheckin({
        date,
        part: date === clock.today ? part : 'edit',
        ...(part === 'morning' ? morning() : night()),
      });
      for (const habit of habits) {
        if (stamped[habit.id] !== undefined && stamped[habit.id] !== habit.isDone) {
          await stampHabit(habit, date, stamped[habit.id]);
        }
      }
      if (saved.queued) showToast("Saved on this device. It is sent when you're back online.");
      else if (saved.starsAwarded) {
        showToast(
          `Night check-in done. Chesty earned ${saved.starsAwarded} stars, ${saved.streak.current}-day streak.`
        );
      } else showToast(part === 'morning' ? 'Morning check-in saved.' : 'Night check-in saved.');
      onsaved();
      // Priorities, water and energy are shared with the Planner and the Energy page.
      if (!saved.queued) void Promise.all([plannerDay.refresh(), energy.refresh()]);
    } catch (problem) {
      error = errorMessage(problem);
    } finally {
      isBusy = false;
    }
  }
</script>

<form class="ui-form" onsubmit={save}>
  {#if part === 'morning'}
    <div class="checkin-pair">
      <ScalePicker label="Sleep quality" bind:value={sleepQuality} low="awful" high="great" />
      <ScalePicker label="Energy" bind:value={energyLevel} low="empty" high="full" />
    </div>
    <fieldset class="ui-form checkin-lines">
      <legend>Top priorities today (up to 3)</legend>
      {#each priorities as _, at (at)}
        <input
          class="chest-input"
          aria-label="Priority {at + 1}"
          placeholder={at === 0 ? 'The one that matters most' : 'Another, if you want'}
          maxlength={MAX_PRIORITY_LENGTH}
          bind:value={priorities[at]}
        />
      {/each}
    </fieldset>
  {:else}
    <fieldset>
      <legend>How did today feel? (up to {MAX_EMOTIONS_PER_DAY})</legend>
      <div class="ui-chips">
        {#each EMOTIONS as emotion (emotion.key)}
          <button
            type="button"
            class="ui-chip mood-chip"
            aria-pressed={emotions.includes(emotion.key)}
            disabled={emotions.length >= MAX_EMOTIONS_PER_DAY && !emotions.includes(emotion.key)}
            onclick={() => toggleEmotion(emotion.key)}
          >
            <MoodSticker mood={emotion.key} size={28} />
            {emotion.label}
          </button>
        {/each}
      </div>
    </fieldset>

    <Field label="One good thing" maxlength={MAX_POSITIVE_LENGTH} bind:value={positive} />

    {#if checkin.priorities.length > 0}
      <fieldset>
        <legend>Priorities done</legend>
        {#each checkin.priorities as priority, at (at)}
          <label class="ui-check checkin-check">
            <input type="checkbox" bind:checked={prioritiesDone[at]} />
            {priority.text}
          </label>
        {/each}
      </fieldset>
    {/if}

    {#if habits.length > 0}
      <fieldset>
        <legend>Habits</legend>
        <div class="ui-chips">
          {#each habits as habit (habit.id)}
            <button
              type="button"
              class="ui-chip"
              aria-pressed={stamped[habit.id] ?? habit.isDone}
              onclick={() => (stamped[habit.id] = !(stamped[habit.id] ?? habit.isDone))}
            >
              {habit.title}
            </button>
          {/each}
        </div>
      </fieldset>
    {/if}

    <details class="checkin-more">
      <summary>More, if you want</summary>
      <div class="ui-form">
        <div class="counter">
          <span>Did you cry?</span>
          <Segmented
            label="Did you cry?"
            items={[
              { value: 'no', label: 'No' },
              { value: 'yes', label: 'Yes' },
            ]}
            value={cried}
            onchange={(next) => (cried = next)}
          />
        </div>
        {#if cried === 'yes'}<Counter label="How many times" bind:value={criedCount} min={1} />{/if}
        <Counter label="Glasses of water" bind:value={water} max={40} />
        <div class="ui-pair">
          <Field
            label="Screen time, hours"
            type="number"
            inputmode="numeric"
            min="0"
            max="24"
            bind:value={screenHours}
          />
          <Field
            label="and minutes"
            type="number"
            inputmode="numeric"
            min="0"
            max="59"
            bind:value={screenMinutes}
          />
        </div>
        <Field label="Currently reading" maxlength={MAX_BOOK_TITLE_LENGTH} bind:value={bookTitle} />
        <div class="ui-chips" role="group" aria-label="Moments">
          {#each MOMENTS as [key, label] (key)}
            <button
              type="button"
              class="ui-chip"
              aria-pressed={moments[key]}
              onclick={() => (moments[key] = !moments[key])}
            >
              {label}
            </button>
          {/each}
        </div>
      </div>
    </details>
  {/if}

  {#if error}<ErrorNote>{error}</ErrorNote>{/if}
  <div>
    <KeycapButton type="submit" disabled={isBusy}>
      {isBusy ? 'Saving…' : `Save ${part} check-in`}
    </KeycapButton>
  </div>
</form>
