import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { ColorMode, ThemeName } from '@chestlist/domain/types';
import { ClayMedallion, Crest, DateBlock, StitchButton } from '../components/ui';
import { FrontDoorThemes } from '../components/frontdoor/FrontDoorThemes';
import { WeekPreview } from '../components/frontdoor/WeekPreview';
import { PRIMARY_SPACES } from '../layout/navigation';
import { SPACE_CLAY_ICON } from '../layout/VerticalSidebar';

interface LandingViewProps {
  currentTheme: ThemeName;
  onThemeChange: (theme: ThemeName) => void;
  colorMode?: ColorMode;
  onToggleColorMode?: () => void;
  onGoToLogin: () => void;
  /** Missing when new accounts are closed. */
  onGoToSignUp?: () => void;
}

const SHELF = [
  { title: 'Noli Me Tangere', cloth: 'var(--c-primary-btn)', h: 150, w: 42 },
  { title: 'Ilustrado', cloth: 'var(--c-secondary)', h: 132, w: 34 },
  { title: 'Smaller and Smaller Circles', cloth: 'var(--c-primary)', h: 218, w: 46 },
  { title: 'Dekada ’70', cloth: 'var(--c-brass-deep)', h: 140, w: 36 },
  { title: 'America Is in the Heart', cloth: 'var(--c-positive)', h: 188, w: 44 },
];

const HOURS = [
  { at: '9:00', what: 'Statistics lecture', tape: 'var(--cat-school)' },
  { at: '13:00', what: 'Lunch with Mika', tape: 'var(--cat-food)' },
  { at: '16:30', what: 'Walk home, no Grab', tape: 'var(--cat-groceries)' },
];

/** Signed-out front page: a working sample week, then the props that make each space (ADR-082). */
export const LandingView: React.FC<LandingViewProps> = ({
  currentTheme,
  onThemeChange,
  colorMode = 'light',
  onToggleColorMode,
  onGoToLogin,
  onGoToSignUp,
}) => (
  <div className="flex min-h-screen flex-col">
    <header className="sticky top-3 z-30 mx-auto w-[calc(100%-24px)] max-w-[1180px]">
      <nav
        aria-label="Main"
        className="chest-v4-pillbar flex items-center justify-between gap-3 rounded-full py-2 pl-2.5 pr-2.5"
      >
        <span className="flex items-center gap-2.5">
          <Crest size={44} />
          <span className="font-display text-[22px] leading-none">Chestlist</span>
        </span>
        <span className="flex items-center gap-2">
          {onGoToSignUp && (
            <StitchButton
              variant="ghost"
              onClick={onGoToSignUp}
              className="hidden rounded-full min-[420px]:inline-flex"
            >
              Sign up
            </StitchButton>
          )}
          <StitchButton onClick={onGoToLogin} className="rounded-full px-5">
            Log in
          </StitchButton>
        </span>
      </nav>
    </header>

    <main className="mx-auto w-full max-w-[1180px] flex-1 space-y-16 px-4 pb-16 pt-12 sm:space-y-24 sm:px-6 sm:pt-16">
      <section className="grid items-center gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <div>
          <h1 className="font-display text-balance text-[42px] leading-[1.06] tracking-[-0.025em] sm:text-[58px]">
            Know what&rsquo;s left before you spend it
          </h1>
          <p className="mt-5 max-w-[44ch] text-[17px] leading-relaxed text-[var(--c-muted)]">
            Chestlist keeps your weekly allowance, your day and your diary in one place. Write down
            what you bought and it tells you how much you can spend until Sunday.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {onGoToSignUp ? (
              <>
                <StitchButton size="lg" onClick={onGoToSignUp}>
                  Create an account
                  <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                </StitchButton>
                <StitchButton size="lg" variant="outlined" onClick={onGoToLogin}>
                  I have an account
                </StitchButton>
              </>
            ) : (
              <StitchButton size="lg" onClick={onGoToLogin}>
                Log in to your chest
                <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </StitchButton>
            )}
          </div>
          {!onGoToSignUp && (
            <p className="mt-3 text-[14px] text-[var(--c-muted)]">
              New accounts are closed for now.
            </p>
          )}
        </div>

        <WeekPreview
          footer={
            <>
              <p className="text-[14px] font-medium">See it in your colors</p>
              <FrontDoorThemes
                currentTheme={currentTheme}
                onThemeChange={onThemeChange}
                colorMode={colorMode}
                onToggleColorMode={onToggleColorMode}
              />
            </>
          }
        />
      </section>

      <section className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-2">
        <div className="sk-card at-card order-2 lg:order-1">
          <div className="flex items-center gap-4">
            <DateBlock date="2026-12-16" />
            <p className="font-display text-[22px] leading-tight">Wednesday, December 16</p>
          </div>
          <ul className="mt-6 space-y-2.5">
            {HOURS.map((h) => (
              <li key={h.at} className="flex items-center gap-4">
                <span className="tabular w-12 text-right text-[13px] text-[var(--c-muted)]">
                  {h.at}
                </span>
                <span
                  className="relative isolate flex min-h-[52px] flex-1 items-center px-4 text-[14px] font-medium"
                  style={{ '--tape': h.tape } as React.CSSProperties}
                >
                  <span aria-hidden="true" className="at-block" />
                  {h.what}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="order-1 lg:order-2">
          <h2 className="font-display text-[32px] leading-tight sm:text-[38px]">
            Plan the day beside the money
          </h2>
          <p className="mt-3 max-w-[48ch] text-[16px] leading-relaxed text-[var(--c-muted)]">
            Put tasks and time blocks on the same day as your bills. Stamp a habit when it&rsquo;s
            done, and move what you missed to tomorrow.
          </p>
        </div>
      </section>

      <section className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-[32px] leading-tight sm:text-[38px]">
            A diary that stays shut
          </h2>
          <p className="mt-3 max-w-[48ch] text-[16px] leading-relaxed text-[var(--c-muted)]">
            Entries are encrypted and open only with your PIN. Nothing from them shows on your other
            pages. If someone is looking over your shoulder, Discrete Mode hides your peso amounts.
          </p>
        </div>
        <div className="relative mx-auto w-full max-w-[500px] pt-3">
          <span
            aria-hidden="true"
            className="sk-washi absolute left-1/2 top-0 z-10 h-6 w-28 -translate-x-1/2 -rotate-2"
          />
          <div className="sk-paper sk-paper--ruled sk-paper--margin sk-paper--stacked rounded-[10px] py-[28px] pl-[56px] pr-6 font-hand text-[19px] !leading-[28px]">
            <p>Wednesday</p>
            <p>
              Finished the lab report before lunch. Walked home instead of booking a ride and passed
              the bakery. Bought two ensaymada, gave one to Lola.
            </p>
            <p>&nbsp;</p>
          </div>
        </div>
      </section>

      <section className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-2">
        <div aria-hidden="true" className="order-2 lg:order-1">
          <div className="flex items-end justify-center gap-1 px-6">
            {SHELF.map((book, i) => (
              <span
                key={book.title}
                className="sk-spine flex items-center justify-center overflow-hidden"
                style={
                  {
                    '--spine': book.cloth,
                    height: book.h,
                    width: book.w,
                    ...(i === SHELF.length - 1 && {
                      transform: 'rotate(5deg)',
                      transformOrigin: 'bottom left',
                      marginLeft: 6,
                    }),
                  } as React.CSSProperties
                }
              >
                <span className="sk-spine-plate flex max-h-[80%] items-center rounded-[2px] px-0.5 py-1.5">
                  <span className="sk-spine-label truncate text-[11px] font-medium leading-tight">
                    {book.title}
                  </span>
                </span>
              </span>
            ))}
          </div>
          <div className="sk-shelf" />
        </div>
        <div className="order-1 lg:order-2">
          <h2 className="font-display text-[32px] leading-tight sm:text-[38px]">
            Somewhere to keep what you finish
          </h2>
          <p className="mt-3 max-w-[48ch] text-[16px] leading-relaxed text-[var(--c-muted)]">
            Books go on a shelf with the pages you read. Courses, photos and the things you want to
            do someday each have their own place too.
          </p>
        </div>
      </section>

      <section aria-labelledby="spaces-heading" className="at-folio px-7 py-9 sm:px-12 sm:py-12">
        <h2 id="spaces-heading" className="font-display relative z-[1] text-[28px] leading-tight">
          What&rsquo;s in the chest
        </h2>
        <ul className="relative z-[1] mt-6 grid gap-x-10 gap-y-5 sm:grid-cols-2">
          {PRIMARY_SPACES.map((space) => (
            <li key={space.id} className="flex items-center gap-4">
              <ClayMedallion icon={SPACE_CLAY_ICON[space.id]} size={48} />
              <span>
                <span className="block text-[16px] font-semibold">{space.label}</span>
                <span className="block text-[14px] leading-snug text-[var(--c-tertiary)]">
                  {space.tagline}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>

    <footer className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-[var(--c-border-strong)] px-4 py-5 text-[14px] sm:px-6">
      <span className="font-display text-[17px]">Chestlist</span>
      <span className="flex gap-2">
        <a href="/privacy.html" className="inline-flex min-h-11 items-center px-2 hover:underline">
          Privacy
        </a>
        <a href="/terms.html" className="inline-flex min-h-11 items-center px-2 hover:underline">
          Terms
        </a>
      </span>
    </footer>
  </div>
);
