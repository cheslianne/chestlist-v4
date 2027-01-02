<script>
  import { formatSleepDuration } from '@chestlist/domain/energy';
  import { dialArc, dialPoint, toMinute } from './dial.js';

  /** A 24-hour dial with midnight on top. The night shows as a band from bedtime to wake-up. */
  let { bedtime, wakeTime, minutes } = $props();

  const RADIUS = 74;
  const TICKS = Array.from({ length: 24 }, (_, hour) => hour);
  const NAMES = [
    [0, '12a'],
    [6, '6a'],
    [12, '12p'],
    [18, '6p'],
  ];
  const times = $derived(
    bedtime && wakeTime ? { from: toMinute(bedtime), to: toMinute(wakeTime) } : null
  );
  const text = $derived(
    minutes
      ? `${formatSleepDuration(minutes)} asleep${times ? `, from ${bedtime} to ${wakeTime}` : ''}`
      : 'No sleep logged'
  );
</script>

<svg class="sleep-dial" viewBox="0 0 200 200" role="img" aria-label={text}>
  <circle class="sleep-dial__face" cx="100" cy="100" r="96" />
  <circle class="sleep-dial__track" cx="100" cy="100" r={RADIUS} />
  {#each TICKS as hour (hour)}
    {const inner = $derived(dialPoint(hour * 60, hour % 6 ? 89 : 87))}
    {const outer = $derived(dialPoint(hour * 60, 92))}
    <line class="sleep-dial__tick" x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />
  {/each}
  {#each NAMES as [hour, name] (name)}
    {const at = $derived(dialPoint(hour * 60, 54))}
    <text class="sleep-dial__hour" x={at.x} y={at.y + 4}>{name}</text>
  {/each}
  {#if times}
    {const from = $derived(dialPoint(times.from, RADIUS))}
    {const to = $derived(dialPoint(times.to, RADIUS))}
    <path class="sleep-dial__night" d={dialArc(times.from, times.to, RADIUS)} />
    <circle class="sleep-dial__pin" cx={from.x} cy={from.y} r="5" />
    <circle class="sleep-dial__pin sleep-dial__pin--up" cx={to.x} cy={to.y} r="5" />
  {/if}
  <text class="sleep-dial__total" x="100" y="102">
    {minutes ? formatSleepDuration(minutes) : 'No log'}
  </text>
  <text class="sleep-dial__label" x="100" y="119">{minutes ? 'asleep' : 'yet'}</text>
</svg>
