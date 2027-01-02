<script>
  import { backOut } from 'svelte/easing';
  import { fly, scale } from 'svelte/transition';
  import { ms } from '../ui/motion.js';

  /**
   * An alkansya that fills with Philippine coins as its goal grows (ADR-052): a glass jar, a bamboo
   * tube or a glass piggy. New coins drop in from the top, and a full one gets a ribbon.
   */
  let { skin, percent, size = 96 } = $props();

  const CAPACITY = 54;
  // Rim, face and middle of each coin
  const COINS = [
    ['silver-rim', 'gold', 'gold-hi'],
    ['silver-rim', 'silver', 'silver-hi'],
    ['gold-rim', 'gold', 'gold-hi'],
    ['silver-rim', 'silver', 'silver-hi'],
  ].map((names) => names.map((name) => `var(--coin-${name})`));
  const SPACE = {
    jar: { left: 22, right: 98, bottom: 128, top: 40, perRow: 6 },
    bamboo: { left: 40, right: 80, bottom: 124, top: 36, perRow: 3 },
    pig: { left: 26, right: 96, bottom: 104, top: 50, perRow: 6 },
  };

  const uid = $props.id();
  const style = $derived(skin === 'piggy bank' ? 'pig' : skin === 'bamboo' ? 'bamboo' : 'jar');
  const count = $derived(Math.round((Math.min(100, Math.max(0, percent)) / 100) * CAPACITY));

  /** The same small wobble each time, so the pile looks tossed and never jumps. */
  const wobble = (i, k) => (((i * 9301 + k * 49297) % 233280) / 233280 - 0.5) * 2;

  const coins = $derived.by(() => {
    const { left, right, bottom, top, perRow } = SPACE[style];
    const gap = (right - left) / perRow;
    const rowHeight = (bottom - top) / Math.ceil(CAPACITY / perRow);
    return Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / perRow);
      return {
        x: left + gap / 2 + (i % perRow) * gap + (row % 2 ? gap / 3 : 0) + wobble(i, 1) * 2,
        y: bottom - 5 - row * rowHeight + wobble(i, 2) * 1.5,
        tilt: wobble(i, 3) * 14,
        colors: COINS[(i * 7 + row) % 4],
      };
    });
  });
</script>

<svg viewBox="0 0 120 150" width={size} height={size * 1.25} class="alkansya" aria-hidden="true">
  <defs>
    <clipPath id="{uid}-in">
      {#if style === 'jar'}<rect x="20" y="34" width="80" height="98" rx="16" />
      {:else if style === 'bamboo'}<rect x="38" y="30" width="44" height="98" rx="6" />
      {:else}<ellipse cx="60" cy="80" rx="40" ry="30" />{/if}
    </clipPath>
    <linearGradient id="{uid}-tube">
      <stop offset="0" stop-color="var(--sk-bamboo-dark)" />
      <stop offset="0.35" stop-color="var(--sk-bamboo)" />
      <stop offset="1" stop-color="var(--sk-bamboo-dark)" />
    </linearGradient>
  </defs>
  <ellipse cx="60" cy="140" rx="44" ry="5" fill="var(--c-shadow)" />

  {#if style === 'jar'}
    <rect class="alkansya__glass" x="16" y="30" width="88" height="106" rx="20" />
  {:else if style === 'bamboo'}
    <rect x="30" y="20" width="60" height="118" rx="10" fill="url(#{uid}-tube)" />
    {#each [56, 96] as y (y)}
      <rect x="28" {y} width="64" height="5" rx="2.5" fill="var(--sk-bamboo-node)" />
    {/each}
    <rect x="38" y="30" width="44" height="98" rx="6" fill="var(--sk-bamboo-inside)" />
  {:else}
    {#each [38, 70] as x (x)}
      <rect class="alkansya__pig" {x} y="98" width="12" height="20" rx="5" />
    {/each}
    <ellipse class="alkansya__glass" cx="60" cy="80" rx="44" ry="34" />
  {/if}

  <g clip-path="url(#{uid}-in)">
    {#each coins as { x, y, tilt, colors }, i (i)}
      <g in:fly={{ y: -110, duration: ms(420), delay: ms((i % 18) * 30), easing: backOut }}>
        <g transform="rotate({tilt} {x} {y})">
          <ellipse cx={x} cy={y + 1.4} rx="8.6" ry="3.6" fill={colors[0]} />
          <ellipse cx={x} cy={y} rx="8.6" ry="3.6" fill={colors[1]} />
          <ellipse cx={x} cy={y - 0.3} rx="5" ry="1.9" fill={colors[2]} opacity="0.8" />
        </g>
      </g>
    {/each}
  </g>

  {#if style === 'jar'}
    <rect class="alkansya__shine" x="24" y="40" width="7" height="72" rx="3.5" />
    <rect x="26" y="14" width="68" height="20" rx="6" fill="var(--c-primary)" />
    <rect class="alkansya__shine" x="26" y="14" width="68" height="6" rx="3" />
    <rect class="alkansya__slot" x="47" y="19" width="26" height="4" rx="2" />
  {:else if style === 'bamboo'}
    <ellipse cx="60" cy="20" rx="30" ry="6" fill="var(--sk-bamboo)" />
    <rect class="alkansya__slot" x="48" y="18" width="24" height="4" rx="2" />
  {:else}
    <path class="alkansya__pig" d="M30 52 L26 34 L42 46 Z M90 52 L94 34 L78 46 Z" />
    <ellipse class="alkansya__pig" cx="104" cy="82" rx="9" ry="11" />
    <circle cx="102" cy="79" r="1.8" fill="var(--c-tertiary)" />
    <circle cx="102" cy="86" r="1.8" fill="var(--c-tertiary)" />
    <circle cx="86" cy="66" r="2.6" fill="var(--c-tertiary)" />
    <rect class="alkansya__slot" x="48" y="45" width="22" height="4" rx="2" />
  {/if}

  {#if percent >= 100}
    <g in:scale={{ start: 0, duration: ms(360), delay: ms(500), easing: backOut }}>
      <path d="M46 10 L60 18 L74 10 L74 26 L60 18 L46 26 Z" fill="var(--c-positive)" />
      <circle cx="60" cy="18" r="5" fill="var(--c-positive)" stroke="var(--sk-light)" />
    </g>
  {/if}
</svg>
