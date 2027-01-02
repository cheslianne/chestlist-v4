<script>
  import { untrack } from 'svelte';
  import { DOCK_SPACES, spacePath } from '../spaces.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import { createGlide } from '../ui/glide.svelte.js';

  let { current, open } = $props();

  let dock = $state();
  const pill = createGlide((el) => el.querySelector('[aria-current="page"]'));
  $effect(() => pill.watch(dock));
  $effect(() => {
    void current;
    untrack(() => pill.move(dock));
  });
</script>

<nav bind:this={dock} class="mobile-capsule-dock dock" aria-label="Main spaces">
  <span class="sk-well dock__pill" style={pill.style} aria-hidden="true"></span>
  {#each DOCK_SPACES as space (space.id)}
    <a
      href={spacePath(space)}
      class="dock__link"
      aria-current={current.id === space.id ? 'page' : undefined}
      onclick={open(space)}
    >
      <span class="chest-dock-hop" data-active={current.id === space.id}>
        <ClayIcon name={space.icon} size={28} />
      </span>
      <span class="dock__label">{space.short ?? space.label}</span>
    </a>
  {/each}
</nav>
