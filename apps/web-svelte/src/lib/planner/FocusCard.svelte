<script>
  import {
    FOCUS_CATEGORIES,
    FOCUS_TIMER_PRESETS,
    focusCategoryLabel,
    formatFocusMinutes,
    formatTimerClock,
  } from '@chestlist/domain/focus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import { planner as api } from '../api/planner.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { focusTimer as timer } from '../stores/focus-timer.svelte.js';
  import { plannerDay } from '../stores/planner.svelte.js';
  import Field from '../ui/Field.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** A quiet timer without sounds (ADR-015), and the time logged that day. */
  let { data, date } = $props();

  let category = $state('studies');
  let linked = $state('');
  let isSaving = $state(false);
  let isTyping = $state(false);
  let typed = $state('');

  const blocks = $derived(data.todayBlocks);
  const tasks = $derived(data.tasks.filter((t) => t.status !== 'done' && t.scheduledDate === date));
  const links = $derived([
    { value: '', label: 'Nothing in particular' },
    ...blocks.map((b) => ({ value: `block:${b.id}`, label: b.title })),
    ...tasks
      .filter((t) => !blocks.some((b) => b.taskId === t.id))
      .map((t) => ({ value: `task:${t.id}`, label: t.title })),
  ]);

  async function log(seconds, startedAt) {
    const [kind, id] = linked.split(':');
    const block = kind === 'block' ? blocks.find((b) => b.id === id) : null;
    const task = kind === 'task' ? tasks.find((t) => t.id === id) : null;
    await api.logFocus({
      sessionDate: date,
      timeBlockId: block?.id ?? null,
      taskId: task?.id ?? block?.taskId ?? null,
      label: (block ?? task)?.title.slice(0, 140) ?? 'Focus',
      category,
      durationSeconds: seconds,
      ...(startedAt && { startedAt, endedAt: new Date().toISOString() }),
    });
    await plannerDay.refresh();
    showToast(
      `Saved ${formatFocusMinutes(Math.round(seconds / 60))} of ${focusCategoryLabel(category).toLowerCase()}.`
    );
  }

  async function logTimer() {
    isSaving = true;
    if (await act(() => log(timer.elapsed, timer.startedAt))) timer.reset();
    isSaving = false;
  }

  async function logTyped() {
    const minutes = Number(typed);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
      throw new UserSafeError('Enter between 1 and 240 minutes.');
    }
    await log(minutes * 60);
    typed = '';
  }
</script>

<section class="sk-card at-card sect" aria-labelledby="focus-title">
  <div class="sect__head">
    <h2 id="focus-title" class="font-display sect__title">Focus timer</h2>
    <Segmented
      label="Length"
      items={FOCUS_TIMER_PRESETS.map((p) => ({ value: p.minutes, label: p.label }))}
      value={timer.minutes}
      onchange={(minutes) => timer.reset(minutes)}
    />
  </div>
  <div class="focus">
    <strong class="figure tabular" role="timer">{formatTimerClock(timer.left)}</strong>
    <div class="sect__tools">
      <KeycapButton onclick={() => (timer.isRunning ? timer.pause() : timer.start())}>
        {timer.isRunning ? 'Pause' : timer.elapsed > 0 && !timer.isDone ? 'Resume' : 'Start'}
      </KeycapButton>
      {#if timer.elapsed > 0}
        <button
          type="button"
          class="ui-icon-button"
          aria-label="Reset the timer"
          onclick={() => timer.reset()}
        >
          <RotateCcw size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
      {/if}
    </div>
  </div>
  <Meter percent={(timer.elapsed / timer.total) * 100} label="Focus time passed" />
  {#if timer.canLog}
    <KeycapButton block disabled={isSaving} onclick={logTimer}>
      {isSaving ? 'Saving…' : `Log ${formatFocusMinutes(Math.round(timer.elapsed / 60))}`}
    </KeycapButton>
  {/if}
  <div class="ui-pair">
    <SelectField
      label="For"
      options={FOCUS_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
      bind:value={category}
    />
    <SelectField label="On" options={links} bind:value={linked} />
  </div>
  <div>
    <button type="button" class="ui-link" onclick={() => (isTyping = true)}>
      Forgot the timer? Add time
    </button>
  </div>
  {#if data.focusSessions.length > 0}
    <div>
      <p class="quiet">
        {formatFocusMinutes(data.plannedVsActual.actualMinutes)} focused, {formatFocusMinutes(
          data.plannedVsActual.plannedMinutes
        )} planned
      </p>
      <ul class="rows">
        {#each data.focusSessions as session (session.id)}
          <li class="row">
            <span class="row__main">
              {session.label}
              <span class="row__sub">
                {session.category ? `${focusCategoryLabel(session.category)}, ` : ''}{formatFocusMinutes(
                  Math.max(1, Math.round(session.durationSeconds / 60))
                )}
              </span>
            </span>
            <button
              type="button"
              class="ui-icon-button"
              aria-label="Remove focus time: {session.label}"
              onclick={() =>
                act(async () => {
                  await api.deleteFocus(session.id);
                  await plannerDay.refresh();
                })}
            >
              <X size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</section>

{#if isTyping}
  <Sheet
    title="Add focus time"
    description="For {focusCategoryLabel(category).toLowerCase()}."
    submitLabel="Add time"
    onclose={() => (isTyping = false)}
    onsubmit={logTyped}
  >
    <Field label="Minutes" inputmode="numeric" maxlength={3} data-autofocus bind:value={typed} />
  </Sheet>
{/if}
