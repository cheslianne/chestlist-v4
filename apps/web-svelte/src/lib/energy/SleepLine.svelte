<script>
  import { addCalendarDays, friendlyDate } from '@chestlist/domain/dates';

  /** Hours of sleep over 30 days with a dashed line at 7 hours. Days without a log leave a gap. */
  let { logs, date } = $props();

  const DAYS = 30;
  const MAX_HOURS = 12;
  const WIDTH = 320;
  const HEIGHT = 110;
  const y = (hours) => HEIGHT - (Math.min(hours, MAX_HOURS) / MAX_HOURS) * HEIGHT;

  const points = $derived.by(() => {
    const byDate = new Map(logs.map((log) => [log.logDate, log.sleepMinutes]));
    return Array.from({ length: DAYS }, (_, at) => {
      const minutes = byDate.get(addCalendarDays(date, at - DAYS + 1));
      return minutes ? { x: (at / (DAYS - 1)) * WIDTH, y: y(minutes / 60), hours: minutes / 60 } : null;
    });
  });
  const logged = $derived(points.filter(Boolean));
  const line = $derived(
    points
      .map((point, at) => point && `${points[at - 1] ? 'L' : 'M'} ${point.x} ${point.y}`)
      .filter(Boolean)
      .join(' ')
  );
  const average = $derived(logged.reduce((sum, p) => sum + p.hours, 0) / logged.length);
</script>

{#if logged.length >= 2}
  <figure class="sleep-line">
    <svg
      viewBox="-4 -6 {WIDTH + 8} {HEIGHT + 12}"
      role="img"
      aria-label="Sleep over the last {DAYS} days, {average.toFixed(1)} hours on average"
    >
      <line class="sleep-line__goal" x1="0" x2={WIDTH} y1={y(7)} y2={y(7)} />
      <path class="sleep-line__path" d={line} />
      {#each logged as point (point.x)}
        <circle class="sleep-line__dot" cx={point.x} cy={point.y} r="2.6" />
      {/each}
    </svg>
    <figcaption class="split quiet">
      <span>{friendlyDate(addCalendarDays(date, 1 - DAYS), 'short')}</span>
      <span>Dashed line: 7 hours</span>
      <span>{friendlyDate(date, 'short')}</span>
    </figcaption>
  </figure>
{/if}
