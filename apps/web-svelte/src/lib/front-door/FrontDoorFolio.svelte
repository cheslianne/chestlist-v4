<script>
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Crest from '../ui/Crest.svelte';
  import Medallion from '../ui/Medallion.svelte';
  import { follow } from '../state/router.svelte.js';
  import LookBar from './LookBar.svelte';

  /** Log in and Sign up: a linen cover with the crest on one side, the page on the other. */
  let { title, children } = $props();

  const ON_COVER = [
    ['wallet', 'What’s left this week'],
    ['calendar', 'Today’s plan'],
    ['album', 'Your diary, behind its PIN'],
  ];
</script>

<div class="door chest-app-canvas">
  <header class="door__bar">
    <a href="/" class="sk-key ui-ghost" onclick={follow({ direction: 'backward', focusMain: true })}>
      <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
      Back to home
    </a>
    <LookBar />
  </header>

  <main class="door__main" tabindex="-1">
    <div class="sk-folio-rail door__folio">
      <div class="door__cover">
        <Crest size={104} />
        <div>
          <p class="font-display door__title">{title}</p>
          <ul class="door__list">
            {#each ON_COVER as [icon, label] (icon)}
              <li><Medallion {icon} size={44} /> {label}</li>
            {/each}
          </ul>
        </div>
      </div>
      <div class="sk-card door__page">{@render children()}</div>
    </div>
  </main>
</div>
