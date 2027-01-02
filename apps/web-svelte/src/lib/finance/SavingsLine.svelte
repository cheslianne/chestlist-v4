<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { savingsGrowth } from '@chestlist/domain/savings';
  import { peso } from '../state/peso.js';
  import { clock } from '../stores/clock.svelte.js';
  import { money } from '../stores/money.svelte.js';

  /** Twelve weeks of savings, with the pace the deadlines ask for as a dashed line. */
  const WEEKS = 12;
  const WIDTH = 560;
  const HEIGHT = 150;
  const PAD = 8;

  const points = $derived(
    savingsGrowth(
      money.goals.map((goal) => ({ ...goal, deposits: goal.movements })),
      clock.today,
      WEEKS
    )
  );
  const top = $derived(Math.max(1, ...points.flatMap((p) => [p.savedCentavos, p.paceCentavos])));
  const at = (value, i) => [
    PAD + (i * (WIDTH - PAD * 2)) / Math.max(1, points.length - 1),
    HEIGHT - PAD - (value / top) * (HEIGHT - PAD * 2),
  ];
  const path = (key) => `M${points.map((p, i) => at(p[key], i).join(' ')).join('L')}`;
  const last = $derived(points.at(-1));
  const end = $derived(at(last.savedCentavos, points.length - 1));
  const summary = $derived(
    `Savings went from ${peso(points[0].savedCentavos)} on ${friendlyDate(points[0].date, 'short')} to ${peso(last.savedCentavos)} today. The pace your deadlines ask for is ${peso(last.paceCentavos)}.`
  );
</script>

<figure class="savings-line">
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={summary}>
    <path
      class="savings-line__area"
      d="{path('savedCentavos')}L{end[0]} {HEIGHT - PAD}L{PAD} {HEIGHT - PAD}Z"
    />
    <path class="savings-line__pace" d={path('paceCentavos')} />
    <path class="savings-line__saved" d={path('savedCentavos')} />
    <circle class="savings-line__dot" cx={end[0]} cy={end[1]} r="6" />
  </svg>
  <figcaption class="split quiet">
    <span>{friendlyDate(points[0].date, 'short')}</span>
    <span>Dashed: the pace to reach every deadline</span>
    <span>Today</span>
  </figcaption>
</figure>
