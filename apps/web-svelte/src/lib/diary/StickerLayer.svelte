<script>
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import X from '@lucide/svelte/icons/x';

  /** Stickers on the page. Drag one, or pick it and use the arrow keys. */
  let { stickers = $bindable() } = $props();

  const MAX = 90;
  const MAX_TURN = 15;
  const ARROWS = {
    ArrowLeft: [-2, 0],
    ArrowRight: [2, 0],
    ArrowUp: [0, -2],
    ArrowDown: [0, 2],
  };
  let layer = $state();
  let picked = $state(null);
  let held = null;

  const clamp = (value) => Math.round(Math.min(MAX, Math.max(0, value)) * 10) / 10;
  const change = (id, fields) =>
    (stickers = stickers.map((item) => (item.id === id ? { ...item, ...fields } : item)));

  function grab(event, item) {
    picked = item.id;
    held = { id: item.id, fromX: event.clientX, fromY: event.clientY, x: item.x, y: item.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag(event) {
    if (!held) return;
    const box = layer.getBoundingClientRect();
    change(held.id, {
      x: clamp(held.x + ((event.clientX - held.fromX) / box.width) * 100),
      y: clamp(held.y + ((event.clientY - held.fromY) / box.height) * 100),
    });
  }

  function onkeydown(event, item) {
    const step = ARROWS[event.key];
    if (step) {
      event.preventDefault();
      picked = item.id;
      change(item.id, { x: clamp(item.x + step[0]), y: clamp(item.y + step[1]) });
    } else if (event.key === 'Delete' || event.key === 'Backspace') remove(item.id);
    else if (event.key === 'Escape') picked = null;
  }

  const turn = (item) =>
    change(item.id, { rotation: item.rotation >= MAX_TURN ? -MAX_TURN : item.rotation + 5 });

  function remove(id) {
    stickers = stickers.filter((item) => item.id !== id);
    picked = null;
  }
</script>

<svelte:window onpointerdown={(event) => !layer?.contains(event.target) && (picked = null)} />

<div class="stickers" bind:this={layer}>
  {#each stickers as item (item.id)}
    <div class="stickers__item" style:inset-inline-start="{item.x}%" style:inset-block-start="{item.y}%">
      <button
        type="button"
        class="stickers__face"
        style:rotate="{item.rotation}deg"
        aria-label="{item.key} sticker. Arrow keys move it, Delete removes it."
        aria-pressed={picked === item.id}
        onpointerdown={(event) => grab(event, item)}
        onpointermove={drag}
        onpointerup={() => (held = null)}
        onpointercancel={() => (held = null)}
        onkeydown={(event) => onkeydown(event, item)}
        onclick={() => (picked = item.id)}
      >
        {item.key}
      </button>
      {#if picked === item.id}
        <div class="stickers__tools" data-side={item.x > 60 ? 'end' : 'start'}>
          <button
            type="button"
            class="ui-icon-button ui-icon-button--raised"
            aria-label="Turn sticker"
            onclick={() => turn(item)}
          >
            <RotateCw size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="ui-icon-button ui-icon-button--raised"
            aria-label="Remove sticker"
            onclick={() => remove(item.id)}
          >
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      {/if}
    </div>
  {/each}
</div>
