<script>
  import Medallion from '../ui/Medallion.svelte';

  /** Steps use the person's own goal; calories and active minutes keep the watch's (ADR-085). */
  let { data, error } = $props();

  const CENTER = 100;
  const WIDTH = 17;
  const RINGS = [
    { radius: 84, color: 'var(--c-primary)' },
    { radius: 64, color: 'var(--c-secondary)' },
    { radius: 44, color: 'var(--c-water)' },
  ];
  const around = (radius) => 2 * Math.PI * radius;
  const number = (value) => Math.round(value ?? 0).toLocaleString('en-US');
  const km = (value) => `${(value ?? 0).toFixed(1)} km`;

  const day = $derived(data?.day);
  const facts = $derived(
    day
      ? [
          ['Distance', day.distanceMeters != null ? km(day.distanceMeters / 1000) : null],
          ['Active hours', day.activeHours != null ? String(day.activeHours) : null],
          ['Walking', data.today?.walkingKm ? km(data.today.walkingKm) : null],
          ['Running', data.today?.runningKm ? km(data.today.runningKm) : null],
        ].filter(([, value]) => value)
      : []
  );
</script>

<section class="sk-card at-card sect" aria-labelledby="movement-title" data-empty={!day}>
  <header class="sect__head">
    <h2 id="movement-title" class="font-display sect__title">Today's movement</h2>
    <Medallion icon="shoe" />
  </header>
  {#if day}
    <div class="rings">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {#each data.rings as ring, at (ring.key)}
          {const { radius, color } = $derived(RINGS[at])}
          <circle class="rings__track" cx={CENTER} cy={CENTER} r={radius} stroke-width={WIDTH} />
          {#if ring.progress > 0}
            <circle
              class="rings__fill"
              cx={CENTER}
              cy={CENTER}
              r={radius}
              stroke={color}
              stroke-width={WIDTH - 3}
              stroke-dasharray="{around(radius) * Math.min(1, ring.progress)} {around(radius)}"
              transform="rotate(-90 {CENTER} {CENTER})"
            />
          {/if}
        {/each}
      </svg>
      <dl class="rings__key">
        {#each data.rings as ring, at (ring.key)}
          <div style:--ring={RINGS[at].color}>
            <dt>{ring.label}</dt>
            <dd class="tabular">
              <strong>{number(ring.value)}</strong>
              {ring.goal ? `of ${number(ring.goal)} ${ring.unit}` : ring.unit}
            </dd>
          </div>
        {/each}
      </dl>
    </div>
    {#if facts.length > 0}
      <dl class="fact-grid">
        {#each facts as [name, value] (name)}
          <div>
            <dt>{name}</dt>
            <dd class="tabular">{value}</dd>
          </div>
        {/each}
      </dl>
    {/if}
    {#if data.year}
      <p class="quiet">
        In {data.year.year}: {number(data.year.totalSteps)} steps, {number(data.year.totalKm)} km and
        {number(data.year.goalDays)}
        {data.year.goalDays === 1 ? 'day' : 'days'} at your goal.
      </p>
    {/if}
  {:else}
    <p class="empty">{error ?? 'No movement from your watch for this day yet.'}</p>
  {/if}
</section>
