<script>
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { SIGNUPS_OPEN } from '../lib/auth.js';
  import LookBar from '../lib/front-door/LookBar.svelte';
  import WeekPreview from '../lib/front-door/WeekPreview.svelte';
  import { SPACES } from '../lib/spaces.js';
  import { follow } from '../lib/state/router.svelte.js';
  import Crest from '../lib/ui/Crest.svelte';
  import KeycapButton from '../lib/ui/KeycapButton.svelte';
  import Medallion from '../lib/ui/Medallion.svelte';
  import TactileCard from '../lib/ui/TactileCard.svelte';

  const HOURS = [
    ['9:00', 'Statistics lecture', 'school'],
    ['13:00', 'Lunch with Mika', 'food'],
    ['16:30', 'Walk home, no Grab', 'groceries'],
  ];

  const BOOKS = [
    ['Noli Me Tangere', 'var(--c-primary-btn)', 150, 42],
    ['Ilustrado', 'var(--c-secondary)', 132, 34],
    ['Smaller and Smaller Circles', 'var(--c-primary)', 218, 46],
    ["Dekada '70", 'var(--c-brass-deep)', 140, 36],
    ['America Is in the Heart', 'var(--c-positive)', 188, 44],
  ];

  const open = follow({ focusMain: true });
</script>

<div class="landing chest-app-canvas">
  <header class="landing__bar">
    <nav class="chest-v4-pillbar landing__nav" aria-label="Main">
      <span class="landing__brand">
        <Crest size={44} />
        <span class="font-display">Chestlist</span>
      </span>
      <span class="landing__links">
        {#if SIGNUPS_OPEN}
          <KeycapButton href="/signup" variant="ghost" pill class="landing__signup" onclick={open}>
            Sign up
          </KeycapButton>
        {/if}
        <KeycapButton href="/login" pill onclick={open}>Log in</KeycapButton>
      </span>
    </nav>
  </header>

  <main class="landing__main" tabindex="-1">
    <section class="landing__hero">
      <div>
        <h1 class="font-display">Know what’s left before you spend it</h1>
        <p class="landing__lead">
          Chestlist keeps your weekly allowance, your day and your diary in one place. Write down
          what you bought and it tells you how much you can spend until Sunday.
        </p>
        <div class="landing__actions">
          {#if SIGNUPS_OPEN}
            <KeycapButton href="/signup" size="lg" onclick={open}>
              Create an account
              <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </KeycapButton>
            <KeycapButton href="/login" size="lg" variant="porcelain" onclick={open}>
              I have an account
            </KeycapButton>
          {:else}
            <KeycapButton href="/login" size="lg" onclick={open}>
              Log in to your chest
              <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </KeycapButton>
          {/if}
        </div>
        {#if !SIGNUPS_OPEN}
          <p class="landing__closed">New accounts are closed for now.</p>
        {/if}
      </div>

      <WeekPreview>
        {#snippet footer()}
          <p>See it in your colors</p>
          <LookBar />
        {/snippet}
      </WeekPreview>
    </section>

    <section class="landing__pair landing__pair--flip">
      <div class="landing__words">
        <h2 class="font-display">Plan the day beside the money</h2>
        <p>
          Put tasks and time blocks on the same day as your bills. Stamp a habit when it’s done, and
          move what you missed to tomorrow.
        </p>
      </div>
      <TactileCard>
        <div class="landing__date">
          <div class="at-dateblock" aria-hidden="true">
            <span class="at-dateblock__head">Dec</span>
            <span class="at-dateblock__day">16</span>
          </div>
          <p class="font-display">Wednesday, December 16</p>
        </div>
        <ul class="landing__hours">
          {#each HOURS as [time, what, category] (time)}
            <li>
              <span class="tabular">{time}</span>
              <span class="landing__block" style:--tape="var(--cat-{category})">
                <span class="at-block" aria-hidden="true"></span>
                {what}
              </span>
            </li>
          {/each}
        </ul>
      </TactileCard>
    </section>

    <section class="landing__pair">
      <div class="landing__words">
        <h2 class="font-display">A diary that stays shut</h2>
        <p>
          Entries are encrypted and open only with your PIN. Nothing from them shows on your other
          pages. If someone is looking over your shoulder, Discrete Mode hides your peso amounts.
        </p>
      </div>
      <div class="landing__diary">
        <span class="sk-washi" aria-hidden="true"></span>
        <div class="sk-lined-paper font-hand">
          <p>Wednesday</p>
          <p>
            Finished the lab report before lunch. Walked home instead of booking a ride and passed
            the bakery. Bought two ensaymada, gave one to Lola.
          </p>
        </div>
      </div>
    </section>

    <section class="landing__pair landing__pair--flip">
      <div class="landing__words">
        <h2 class="font-display">Somewhere to keep what you finish</h2>
        <p>
          Books go on a shelf with the pages you read. Courses, photos and the things you want to do
          someday each have their own place too.
        </p>
      </div>
      <div aria-hidden="true">
        <div class="landing__books">
          {#each BOOKS as [title, cloth, height, width] (title)}
            <span
              class="sk-spine"
              style:--spine={cloth}
              style:block-size="{height}px"
              style:inline-size="{width}px"
            >
              <span class="sk-spine-plate"><span class="sk-spine-label">{title}</span></span>
            </span>
          {/each}
        </div>
        <div class="sk-shelf"></div>
      </div>
    </section>

    <section class="sk-folio-rail landing__spaces" aria-labelledby="spaces-heading">
      <h2 id="spaces-heading" class="font-display">What’s in the chest</h2>
      <ul>
        {#each SPACES as space (space.id)}
          <li>
            <Medallion icon={space.icon} size={48} />
            <span>
              <strong>{space.label}</strong>
              {space.tagline}
            </span>
          </li>
        {/each}
      </ul>
    </section>
  </main>

  <footer class="landing__foot">
    <span class="font-display">Chestlist</span>
    <span>
      <a href="/privacy.html">Privacy</a>
      <a href="/terms.html">Terms</a>
    </span>
  </footer>
</div>
