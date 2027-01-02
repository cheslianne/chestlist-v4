<script>
  import Plus from '@lucide/svelte/icons/plus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Check from '@lucide/svelte/icons/check';
  import { flip } from 'svelte/animate';
  import { cubicOut } from 'svelte/easing';
  import { Spring, Tween, prefersReducedMotion } from 'svelte/motion';
  import { fly, scale } from 'svelte/transition';
  import { formatPHP } from '../money.js';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import TactileCard from '../ui/TactileCard.svelte';
  import { ms } from '../ui/motion.js';
  import { ALLOWANCE, CATEGORIES, DAYS, TODAY, TO_ADD, WEEK, summarize } from './sample-week.js';

  /** A working sample week: adding an expense moves the amount, the gauge and the bars together. */
  let { footer } = $props();

  let expenses = $state.raw(WEEK);
  let tasks = $state([
    { name: 'Finish the lab report', isDone: false },
    { name: 'Pay back Mika', isDone: false },
    { name: 'Wash uniforms', isDone: true },
  ]);
  const week = $derived(summarize(expenses));

  // The start values only; the effect below follows every change.
  const first = summarize(WEEK);
  const amount = new Tween(first.left, { duration: 420, easing: cubicOut });
  const fill = new Spring(first.share, { stiffness: 0.12, damping: 0.55 });
  $effect(() => {
    void amount.set(week.left, { duration: ms(420) });
    void fill.set(week.share, { instant: prefersReducedMotion.current });
  });

  const perDayText = $derived(`${formatPHP(week.perDay)} a day`);

  let added = 0;
  function add(item) {
    added += 1;
    expenses = [...expenses, { ...item, id: `${item.id}-${added}` }];
  }
</script>

<TactileCard as="section" class="week" aria-label="A sample week you can try">
  <div class="week__top">
    <div>
      <p class="week__label">Left this week</p>
      <!-- The rolling figure is for the eyes; the line below it is read aloud once per change. -->
      <p class="tabular week__amount" aria-hidden="true">
        {formatPHP(Math.max(0, Math.round(amount.current / 100) * 100))}
      </p>
      <p class="sr-only" aria-live="polite">{formatPHP(Math.max(0, week.left))} left this week</p>
      <p class="week__pace">
        {#if week.left > 0}
          of {formatPHP(ALLOWANCE)}, so <span class="at-note tabular">{perDayText}</span> until Sunday
        {:else if week.left === 0}
          <span class="at-note tabular">All of {formatPHP(ALLOWANCE)} is spent</span>
        {:else}
          <span class="at-note tabular" data-tone="alert">
            {formatPHP(-week.left)} over the allowance
          </span>
        {/if}
      </p>
    </div>

    <div class="week__days" aria-hidden="true">
      {#each DAYS as day, d (day)}
        <div class="week__day" data-today={d === TODAY}>
          <div class="sk-well week__bar">
            {#each week.byDay[d] as item (item.id)}
              <span
                class="sk-enamel"
                style:--enamel="var(--cat-{item.category})"
                style:block-size="{(item.centavos / week.tallest) * 100}%"
                in:scale={{ start: 0.2, duration: ms(260) }}
              ></span>
            {/each}
          </div>
          {day.slice(0, 2)}
        </div>
      {/each}
    </div>
  </div>

  <div>
    <div class="at-gauge" aria-hidden="true">
      <div class="sk-enamel-fill" style:--fill={Math.min(1, Math.max(0, fill.current))}></div>
      <span class="at-pin" style:inset-inline-start="{((TODAY + 1) / DAYS.length) * 100}%"></span>
    </div>
    <p class="tabular week__note">
      {formatPHP(week.spent)} spent.
      {#if week.isFast}
        An even week would be at {formatPHP(week.evenByTonight)} tonight, so slow down.
      {:else}
        The brass pin marks today. You are behind it, so you have room.
      {/if}
    </p>
  </div>

  <div class="sk-well week__try">
    <p>Buy something and watch it move</p>
    <div class="week__buttons">
      {#each TO_ADD as item (item.id)}
        <KeycapButton
          variant="porcelain"
          aria-label="Add {item.name}, {formatPHP(item.centavos)}"
          onclick={() => add(item)}
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          {item.name} <span class="tabular week__price">{formatPHP(item.centavos)}</span>
        </KeycapButton>
      {/each}
      {#if expenses !== WEEK}
        <KeycapButton variant="ghost" onclick={() => (expenses = WEEK)}>
          <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
          Start again
        </KeycapButton>
      {/if}
    </div>
  </div>

  <div class="week__lists">
    <div>
      <h2 class="font-display">What I bought</h2>
      <ul>
        {#each expenses.slice(-3).reverse() as item (item.id)}
          <li
            class="at-rule week__row"
            in:fly={{ y: -8, duration: ms(240) }}
            animate:flip={{ duration: ms(240) }}
          >
            <Medallion
              icon={CATEGORIES[item.category].icon}
              color="var(--cat-{item.category})"
              size={34}
            />
            <span class="week__item">
              {item.name}
              <small>{CATEGORIES[item.category].label}</small>
            </span>
            <span class="tabular week__cost">{formatPHP(item.centavos)}</span>
          </li>
        {/each}
      </ul>
    </div>
    <div>
      <h2 class="font-display">Today’s tasks</h2>
      <ul>
        {#each tasks as task (task.name)}
          <li class="at-rule week__row">
            <button
              type="button"
              class="at-stamp week__stamp"
              aria-pressed={task.isDone}
              aria-label="Mark done: {task.name}"
              onclick={() => (task.isDone = !task.isDone)}
            >
              <span>
                {#if task.isDone}
                  <span
                    class="sk-enamel week__tick"
                    style:--enamel="var(--c-positive)"
                    in:scale={{ start: 0.5, duration: ms(200) }}
                  >
                    <Check size={16} strokeWidth={2.75} aria-hidden="true" />
                  </span>
                {/if}
              </span>
            </button>
            <span class="week__task" data-done={task.isDone}>{task.name}</span>
          </li>
        {/each}
      </ul>
    </div>
  </div>

  <div class="week__foot">{@render footer?.()}</div>
</TactileCard>
