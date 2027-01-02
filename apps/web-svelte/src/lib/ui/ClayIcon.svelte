<script>
  import { CLAY_ICONS, clayFill } from './clay-icons.js';

  /** @type {{ name: string, tone?: string, size?: number, label?: string }} Set `label` only when no text names the icon. */
  let { name, tone = 'primary', size = 32, label } = $props();

  const uid = $props.id();
  const parts = $derived(CLAY_ICONS[name]);
  const fills = $derived(
    [...new Set(parts.map((part) => part.f))].map((fill) => ({ fill, color: clayFill(fill, tone) }))
  );
  const turn = (part) => (part.rot ? `rotate(${part.rot} 24 24)` : undefined);
</script>

{#snippet shape(part, fill, edge)}
  {#if part.t === 'rect'}
    <rect
      x={part.x}
      y={part.y}
      width={part.w}
      height={part.h}
      rx={part.r ?? 0}
      {fill}
      transform={turn(part)}
      class={edge}
    />
  {:else if part.t === 'circle'}
    <circle cx={part.cx} cy={part.cy} r={part.r} {fill} class={edge} />
  {:else}
    <path d={part.d} {fill} transform={turn(part)} class={edge} />
  {/if}
{/snippet}

<svg
  class="clay-icon"
  viewBox="0 0 48 48"
  width={size}
  height={size}
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
>
  <defs>
    {#each fills as { fill, color } (fill)}
      <radialGradient id="{uid}-{fill}" cx="0.42" cy="0.2" r="0.95" fx="0.38" fy="0.12">
        <stop offset="0" style:stop-color="color-mix(in srgb, {color} 50%, var(--sk-light))" />
        <stop offset="0.5" style:stop-color={color} />
        <stop offset="1" style:stop-color="color-mix(in srgb, {color} 80%, var(--c-tertiary))" />
      </radialGradient>
    {/each}
    <!-- One light from the top: a gloss on each part's crown and a shaded lower lip -->
    <linearGradient id="{uid}-gloss" x1="0" y1="0" x2="0" y2="1">
      <stop class="clay-icon__shine" offset="0" />
      <stop class="clay-icon__shine-end" offset="0.42" />
      <stop class="clay-icon__shade-start" offset="0.72" />
      <stop class="clay-icon__shade" offset="1" />
    </linearGradient>
    <filter id="{uid}-shadow" x="-20%" y="-60%" width="140%" height="220%">
      <feGaussianBlur stdDeviation="1.4" />
    </filter>
  </defs>

  <ellipse cx="24" cy="45" rx="15" ry="2.4" fill="var(--c-shadow)" filter="url(#{uid}-shadow)" />
  {#each parts as part, i (i)}
    {#if part.t === 'line'}
      <path
        d={part.d}
        fill="none"
        stroke={clayFill(part.f, tone)}
        stroke-width={part.w ?? 3}
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    {:else}
      {@render shape(part, `url(#${uid}-${part.f})`, part.f === 'cream' ? 'clay-icon__edge' : undefined)}
      {@render shape(part, `url(#${uid}-gloss)`)}
    {/if}
  {/each}
</svg>
