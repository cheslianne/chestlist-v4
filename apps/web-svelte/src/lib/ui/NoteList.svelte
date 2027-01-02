<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import KeycapButton from './KeycapButton.svelte';

  /** Earlier notes by day. `days` is [{ date, sub, lines: [{ label, text }] }], newest first. */
  let { title, days, empty, onpick } = $props();

  const FIRST_SHOWN = 3;
  const uid = $props.id();
  let isAllShown = $state(false);
  const shown = $derived(isAllShown ? days : days.slice(0, FIRST_SHOWN));
</script>

{#if days.length > 0 || empty}
  <section class="note-list" aria-labelledby="{uid}-title">
    <h3 id="{uid}-title" class="font-display note-list__title">{title}</h3>
    {#if days.length === 0}
      <p class="quiet">{empty}</p>
    {:else}
      <ul>
        {#each shown as { date, sub, lines } (date)}
          <li class="note-list__day">
            <p class="quiet">
              <button
                type="button"
                class="ui-link"
                aria-label="Open {friendlyDate(date)}"
                onclick={() => onpick(date)}
              >
                {friendlyDate(date)}
              </button>
              {sub ?? ''}
            </p>
            {#each lines as { label, text } (label)}
              {#if label}<p class="row__sub">{label}</p>{/if}
              <p class="font-hand saved-note">{text}</p>
            {/each}
          </li>
        {/each}
      </ul>
      {#if days.length > FIRST_SHOWN}
        <div>
          <KeycapButton
            variant="ghost"
            aria-expanded={isAllShown}
            onclick={() => (isAllShown = !isAllShown)}
          >
            {isAllShown ? 'Show fewer' : `Show all ${days.length} days`}
          </KeycapButton>
        </div>
      {/if}
    {/if}
  </section>
{/if}
