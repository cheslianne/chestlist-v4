<script>
  import { batteryCellFill } from '@chestlist/domain/energy';

  /** Four enamel cells. 50% fills exactly half of them, and rest keeps a small sliver (ADR-085). */
  let { level } = $props();
</script>

<span class="at-battery" aria-hidden="true">
  {#each batteryCellFill(level) as fill, at (at)}
    <span data-lit={fill > 0} style:--fill="{fill * 100}%"></span>
  {/each}
</span>
