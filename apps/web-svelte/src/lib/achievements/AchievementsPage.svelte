<script>
  import { achievementKindInfo } from '@chestlist/domain/achievementsCravings';
  import { friendlyDate } from '@chestlist/domain/dates';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { achievementsApi } from '../api/achievements.js';
  import { session } from '../state/session.svelte.js';
  import { showToast } from '../state/toast.svelte.js';
  import { achievements } from '../stores/achievements.svelte.js';
  import ClayIcon from '../ui/ClayIcon.svelte';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Loaded from '../ui/Loaded.svelte';
  import AchievementSheet from './AchievementSheet.svelte';
  import { KIND_ICONS, byYear } from './shelf.js';

  /** A shelf per year. The one picked opens in a card under its shelf, the newest first. */
  let picked = $state({});
  let editing = $state(null);
  void achievements.load(session.userId);

  async function remove(id) {
    await achievementsApi.remove(id);
    await achievements.refresh();
    showToast('Achievement removed.');
  }
</script>

<Loaded
  data={achievements.data}
  error={achievements.error}
  retry={() => achievements.refresh()}
  label="your achievements"
>
  {#snippet children(all)}
    <div class="sect__head">
      <p>
        {all.length === 0
          ? 'Your shelf is empty for now.'
          : `${all.length} ${all.length === 1 ? 'achievement' : 'achievements'} on your shelf`}
      </p>
      <KeycapButton onclick={() => (editing = {})}>Add an achievement</KeycapButton>
    </div>
    {#if all.length === 0}
      <section class="sk-card at-card sect">
        <div class="trophies"><div class="trophies__items"></div><div class="sk-shelf"></div></div>
        <p class="empty">
          A certificate, a finished course, a small win. Put the first one up when you are ready.
        </p>
      </section>
    {/if}
    {#each byYear(all) as { year, items } (year)}
      {const item = $derived(items.find((other) => other.id === picked[year]) ?? items[0])}
      <section class="sk-card at-card sect" aria-labelledby="year-{year}">
        <h2 id="year-{year}" class="font-display sect__title tabular">{year}</h2>
        <div class="trophies scroll-box">
          <div class="trophies__items" role="group" aria-label="Achievements of {year}">
            {#each items as other (other.id)}
              <button
                type="button"
                class="trophy"
                aria-pressed={other.id === item.id}
                aria-label={other.title}
                onclick={() => (picked[year] = other.id)}
              >
                <ClayIcon name={KIND_ICONS[other.kind] ?? 'medal'} size={56} />
              </button>
            {/each}
          </div>
          <div class="sk-shelf" aria-hidden="true"></div>
        </div>
        <article class="award" aria-live="polite">
          {#if item.proofPhotoUrl}
            <span class="sk-polaroid award__photo">
              <span class="sk-photo-well">
                <img src={item.proofPhotoUrl} alt="Proof of {item.title}" loading="lazy" />
              </span>
            </span>
          {/if}
          <div class="hero-text award__words">
            <h3 class="font-display">{item.title}</h3>
            <p class="quiet">
              {achievementKindInfo(item.kind).label}, {friendlyDate(item.achievedOn)}
            </p>
            {#if item.note}<p class="award__note">{item.note}</p>{/if}
            <div class="sect__tools">
              {#if item.proofUrl}
                <a class="ui-link" href={item.proofUrl} target="_blank" rel="noopener noreferrer">
                  View proof <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
                </a>
              {/if}
              <button
                type="button"
                class="ui-icon-button"
                aria-label="Edit {item.title}"
                onclick={() => (editing = item)}
              >
                <Pencil size={17} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <ConfirmButton
                label="Delete {item.title}"
                title="Delete this achievement?"
                description="{item.title} and its photo are removed for good."
                onconfirm={() => remove(item.id)}
              />
            </div>
          </div>
        </article>
      </section>
    {/each}
  {/snippet}
</Loaded>

{#if editing}
  <AchievementSheet
    item={editing.id ? editing : null}
    onsaved={(saved) => (picked[saved.achievedOn.slice(0, 4)] = saved.id)}
    onclose={() => (editing = null)}
  />
{/if}
