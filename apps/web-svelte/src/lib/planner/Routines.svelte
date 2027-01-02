<script>
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import { slide } from 'svelte/transition';
  import { routines } from '../stores/planner.svelte.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import Meter from '../ui/Meter.svelte';
  import { ms } from '../ui/motion.js';
  import RoutineSheet from './RoutineSheet.svelte';
  import RoutineSteps from './RoutineSteps.svelte';
  import { ROUTINE_ICONS } from './routine-icons.js';

  let { date } = $props();

  $effect(() => void routines.load(date));

  let openId = $state(null);
  /** null, 'new', or the routine being renamed */
  let editing = $state(null);

  const doneIn = (routine) => routine.items.filter((item) => item.done).length;
</script>

<section class="sk-card at-card sect" aria-labelledby="routines-title">
  <div class="sect__head">
    <h2 id="routines-title" class="font-display sect__title">Routines</h2>
    <KeycapButton variant="ghost" onclick={() => (editing = 'new')}>
      <Plus size={16} strokeWidth={2} aria-hidden="true" /> New routine
    </KeycapButton>
  </div>
  {#if routines.data}
    <ul class="rows">
      {#each routines.data as routine (routine.id)}
        <li class="routine">
          <div class="row routine__head">
            <button
              type="button"
              class="routine__open"
              aria-expanded={openId === routine.id}
              onclick={() => (openId = openId === routine.id ? null : routine.id)}
            >
              <Medallion icon={ROUTINE_ICONS[routine.icon] ?? 'star'} size={42} />
              <span class="row__main">
                <strong>{routine.name}</strong>
                <span class="row__sub">
                  {routine.items.length > 0
                    ? `${doneIn(routine)} of ${routine.items.length} steps`
                    : 'Add your first step'}
                </span>
                {#if routine.items.length > 0}
                  <Meter
                    percent={(doneIn(routine) / routine.items.length) * 100}
                    label="{routine.name} steps done"
                  />
                {/if}
              </span>
              <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              class="ui-icon-button"
              aria-label="Edit {routine.name}"
              onclick={() => (editing = routine)}
            >
              <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          {#if openId === routine.id}
            <div transition:slide={{ duration: ms(200) }}><RoutineSteps {routine} {date} /></div>
          {/if}
        </li>
      {:else}
        <li class="empty">A morning or night routine keeps small things together.</li>
      {/each}
    </ul>
  {:else if routines.error}
    <p class="quiet" role="alert">
      {routines.error}
      <button type="button" class="ui-link" onclick={() => routines.refresh()}>Try again</button>
    </p>
  {:else}
    <p class="quiet" role="status">Opening your routines…</p>
  {/if}
</section>

{#if editing}
  <RoutineSheet routine={editing === 'new' ? null : editing} onclose={() => (editing = null)} />
{/if}
