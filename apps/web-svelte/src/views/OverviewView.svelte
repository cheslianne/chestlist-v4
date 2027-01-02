<script>
  import { newYearNudgeYear } from '@chestlist/domain/achievementsCravings';
  import { friendlyDate } from '@chestlist/domain/dates';
  import { onMount, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import CheckinCard from '../lib/overview/CheckinCard.svelte';
  import DayTimeline from '../lib/overview/DayTimeline.svelte';
  import HabitsToday from '../lib/overview/HabitsToday.svelte';
  import SundayReset from '../lib/overview/SundayReset.svelte';
  import TodayBody from '../lib/overview/TodayBody.svelte';
  import TodayMoney from '../lib/overview/TodayMoney.svelte';
  import VisionBoard from '../lib/overview/VisionBoard.svelte';
  import { goTo } from '../lib/state/router.svelte.js';
  import { session } from '../lib/state/session.svelte.js';
  import { clock } from '../lib/stores/clock.svelte.js';
  import { money } from '../lib/stores/money.svelte.js';
  import { day, habitMonth, plannerDay, setWater } from '../lib/stores/planner.svelte.js';
  import {
    checkin,
    energy,
    letterYear,
    syncCheckins,
    visionYear,
  } from '../lib/stores/year.svelte.js';
  import Affirmation from '../lib/ui/Affirmation.svelte';
  import DateBlock from '../lib/ui/DateBlock.svelte';
  import FutureLetter from '../lib/ui/FutureLetter.svelte';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';
  import Loaded from '../lib/ui/Loaded.svelte';
  import WeekStrip from '../lib/ui/WeekStrip.svelte';

  const isLaptop = new MediaQuery('(min-width: 1100px)', true);
  const year = $derived(Number(clock.today.slice(0, 4)));
  const nudgeYear = $derived(newYearNudgeYear(clock.today));
  let isResetting = $state(false);
  let isNudgeHidden = $state(false);

  $effect(() => {
    const date = day.date;
    untrack(() => {
      void plannerDay.load(date);
      void checkin.load(date);
      void energy.load(date);
      void habitMonth.load(date.slice(0, 7));
    });
  });
  $effect(() => void visionYear.load(year));
  $effect(() => {
    if (nudgeYear) void letterYear.load(nudgeYear);
  });

  onMount(() => {
    void syncCheckins();
    window.addEventListener('online', syncCheckins);
    return () => window.removeEventListener('online', syncCheckins);
  });

  const hour = $derived(Math.floor(clock.minute / 60));
  const greeting = $derived(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
  const firstName = $derived(session.name.trim().split(/\s+/)[0]);
  const isSunday = $derived(new Date(`${day.date}T00:00:00Z`).getUTCDay() === 0);
  const isResetDue = $derived(
    day.isToday && isSunday && plannerDay.data && !plannerDay.data.sundayResetCompleted
  );

  // On laptops the board leads the page, but only once there is a photo to show (ADR-082).
  const isVisionOnTop = $derived(isLaptop.current && Boolean(visionYear.data?.boardPhotoUrl));
  const openTasks = (date) =>
    (plannerDay.data?.tasks ?? []).filter(
      (task) => task.scheduledDate === date && task.status !== 'done'
    ).length;
</script>

{#snippet affirmation()}
  {#if plannerDay.data}
    <Affirmation date={day.date} saved={plannerDay.data.dailyPlan.affirmation} />
  {/if}
{/snippet}

<header class="hello">
  <DateBlock date={day.date} />
  <div class="hello__text">
    <p class="quiet">{friendlyDate(day.date)}{isSunday ? ', reset day' : ''}</p>
    <h1 class="font-display">{greeting}, {firstName}</h1>
  </div>
  <KeycapButton
    id="weekly-reset"
    variant={isResetDue ? 'primary' : 'porcelain'}
    onclick={() => (isResetting = true)}
  >
    Weekly reset
  </KeycapButton>
</header>

{#if isVisionOnTop}<VisionBoard {year} />{/if}

<div class="sk-card week-card">
  <WeekStrip date={day.date} today={clock.today} onpick={day.pick} count={openTasks} />
</div>

{#if isResetDue}
  <section class="sk-card at-card reset-card">
    <div>
      <h2 class="font-display sect__title">It's reset day</h2>
      <p class="quiet">See your week, then carry or let go of what is still open.</p>
    </div>
    <KeycapButton onclick={() => (isResetting = true)}>Start</KeycapButton>
  </section>
{/if}

{#if nudgeYear && !isNudgeHidden && letterYear.key === nudgeYear && letterYear.data && !letterYear.data.written}
  <section class="sect" aria-labelledby="new-year-title">
    <div class="sect__head">
      <h2 id="new-year-title" class="font-display sect__title">Hello, {nudgeYear}</h2>
      <div class="sect__tools">
        <KeycapButton variant="porcelain" onclick={() => goTo('/planner/goals')}>
          Set my {nudgeYear} goals
        </KeycapButton>
        <KeycapButton variant="ghost" onclick={() => (isNudgeHidden = true)}>Later</KeycapButton>
      </div>
    </div>
    <FutureLetter year={nudgeYear} />
  </section>
{/if}

<div class="at-stack at-stack--pair">
  <div class="at-stack">
    {#if day.date <= clock.today}<CheckinCard date={day.date} />{/if}
    <Loaded
      data={plannerDay.data}
      error={plannerDay.error}
      retry={() => plannerDay.refresh()}
      label="your day"
    >
      {#snippet children(data)}<DayTimeline {data} date={day.date} />{/snippet}
    </Loaded>
    <HabitsToday date={day.date} />
  </div>
  <div class="at-stack">
    {#if isLaptop.current}{@render affirmation()}{/if}
    <Loaded
      data={money.status === 'ready'}
      error={money.status === 'failed' ? money.error : null}
      retry={money.retry}
      label="your money"
    >
      <TodayMoney />
    </Loaded>
    {#if plannerDay.data}
      <TodayBody
        energy={energy.data}
        water={{
          cups: plannerDay.data.dailyPlan.hydrationCups,
          target: plannerDay.data.dailyPlan.hydrationTarget || 8,
        }}
        onwater={(cups) =>
          setWater(day.date, cups, plannerDay.data.dailyPlan.hydrationTarget || 8)}
      />
    {/if}
    {#if !isLaptop.current}{@render affirmation()}{/if}
    {#if !isVisionOnTop && visionYear.data}<VisionBoard {year} />{/if}
  </div>
</div>

{#if isResetting}<SundayReset date={day.date} onclose={() => (isResetting = false)} />{/if}
