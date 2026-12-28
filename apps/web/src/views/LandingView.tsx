import React, { useState } from 'react';
import { motion } from 'motion/react';
import type { ColorMode, ThemeName } from '@chestlist/domain/types';
import { ChestIcon } from '../components/Navbar';
import { Icon3D, type Icon3DName } from '../components/ui/Icon3D';
import { STITCH_THEMES } from '../lib/themes';
import { PRIMARY_SPACES } from '../layout/navigation';
import { SPACE_ICON_3D } from '../layout/VerticalSidebar';
import {
  ArrowRight,
  Lock,
  Moon,
  Palette,
  ShieldCheck,
  Sparkles,
  Sun,
  Layers,
  CheckCircle2,
} from 'lucide-react';

interface LandingViewProps {
  currentTheme: ThemeName;
  onThemeChange: (theme: ThemeName) => void;
  colorMode?: ColorMode;
  onToggleColorMode?: () => void;
  onGoToLogin: () => void;
  /** Missing when new accounts are closed. */
  onGoToSignUp?: () => void;
}

const PREVIEW_TABS = [
  { id: 'overview', label: 'Overview', icon: 'house' as Icon3DName },
  { id: 'finances', label: 'Finances', icon: 'purse' as Icon3DName },
  { id: 'planner', label: 'Planner', icon: 'spiral-calendar' as Icon3DName },
] as const;

export const LandingView: React.FC<LandingViewProps> = ({
  currentTheme,
  onThemeChange,
  colorMode = 'light',
  onToggleColorMode,
  onGoToLogin,
  onGoToSignUp,
}) => {
  const [previewTab, setPreviewTab] = useState<(typeof PREVIEW_TABS)[number]['id']>('overview');
  const activeThemeMeta =
    STITCH_THEMES.find((t) => t.id === currentTheme) ?? STITCH_THEMES[0];

  // In the top bar from 640px up; on phones it sits under the main buttons, where it fits.
  const themeSwatches = (visibility: string) => (
    <div
      className={`${visibility} items-center gap-1 p-1 rounded-full bg-[var(--c-soft)] border border-[var(--c-border)]`}
      role="group"
      aria-label="Preview theme palette"
    >
      {STITCH_THEMES.map((t) => {
        const isActive = currentTheme === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onThemeChange(t.id)}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-primary-btn)] ${
              isActive
                ? 'ring-2 ring-offset-1 ring-offset-[var(--c-card-pure)] ring-[var(--c-tertiary)] scale-110'
                : 'opacity-75 hover:opacity-100 hover:scale-105'
            }`}
            style={{ backgroundColor: t.primary }}
            title={`Switch to ${t.label}`}
            aria-label={`Preview ${t.label} theme`}
            aria-pressed={isActive}
          />
        );
      })}
    </div>
  );

  return (
    <div className="chest-fluid-stage min-h-screen flex flex-col text-[var(--c-tertiary)] transition-colors duration-300">
      {/* Floating Frosted Ceramic Top Bar */}
      <div className="sticky top-3 z-40 px-3 sm:px-6 pt-3">
        <header className="chest-v4-pillbar max-w-6xl mx-auto rounded-full px-3.5 sm:px-5 py-2 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[var(--c-primary-soft)] border border-[var(--c-border-strong)] flex items-center justify-center text-[var(--c-primary-ink)] shrink-0">
              <ChestIcon className="w-4.5 h-4.5" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-xl font-semibold tracking-tight text-[var(--c-tertiary)] leading-none">
                Chestlist
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)]">
                v4
              </span>
            </div>
          </div>

          {/* Right Controls: 4 Themes + Warm Dark + Log in / Sign up */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {themeSwatches('hidden sm:flex')}

            {onToggleColorMode && (
              <button
                type="button"
                onClick={onToggleColorMode}
                aria-pressed={colorMode === 'dark'}
                aria-label={
                  colorMode === 'dark' ? 'Switch to Warm Light Mode' : 'Switch to Warm Dark Mode'
                }
                title={colorMode === 'dark' ? 'Warm Light Mode' : 'Warm Dark Mode'}
                className="w-9 h-9 rounded-full bg-[var(--c-card)] border border-[var(--c-border-strong)] flex items-center justify-center text-[var(--c-primary-ink)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
              >
                {colorMode === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onGoToLogin}
              className="min-h-[40px] pointer-coarse:min-h-11 px-3.5 sm:px-4 py-1.5 rounded-full whitespace-nowrap text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
            >
              Log in
            </button>

            {onGoToSignUp && (
              <button
                type="button"
                onClick={onGoToSignUp}
                className="min-h-[40px] pointer-coarse:min-h-11 px-4 sm:px-5 py-1.5 rounded-full chest-button-primary text-xs font-bold cursor-pointer hidden sm:inline-flex items-center gap-1.5"
              >
                <span>Sign up</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-10 sm:py-16 space-y-16 sm:space-y-24">
        {/* HERO — Asymmetric Editorial + Live Interactive Workspace Preview */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-6 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--c-primary-soft)] border border-[var(--c-border-strong)] text-xs font-bold text-[var(--c-primary-ink)]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Eight-space Life &amp; Finance OS · {activeThemeMeta.label}</span>
            </div>

            <h1 className="font-display chest-landing-display font-medium text-[var(--c-tertiary)]">
              A calm, tactile home for your money, days, and keepsakes.
            </h1>

            <p className="text-sm sm:text-base text-[var(--c-muted)] leading-relaxed max-w-xl mx-auto lg:mx-0 font-medium">
              Track your weekly peso allowance, Alkansya savings, time blocks, energy &amp; cycle
              rhythm, encrypted diary, books, learning, and bucket list—styled in four warm matte
              palettes that never shout.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                type="button"
                onClick={onGoToSignUp ?? onGoToLogin}
                className="w-full sm:w-auto min-h-[46px] chest-button-primary px-7 py-3 text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span>{onGoToSignUp ? 'Create your chest' : 'Log in to your chest'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {onGoToSignUp && (
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="w-full sm:w-auto min-h-[46px] chest-button-secondary px-6 py-3 text-sm font-bold cursor-pointer"
                >
                  Log in
                </button>
              )}
            </div>

            <div className="flex justify-center sm:hidden">{themeSwatches('flex')}</div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-xs font-semibold text-[var(--c-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--c-secondary-ink)]" aria-hidden="true" />
                Integer-centavo precision
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[var(--c-primary-ink)]" aria-hidden="true" />
                AES-256-GCM diary
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[var(--c-primary-ink)]" aria-hidden="true" />
                4 themes × Warm Dark
              </span>
            </div>
          </motion.div>

          {/* Interactive Mini Workspace Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="chest-v4-card p-4 sm:p-5 space-y-4">
              {/* Preview Header Tabs */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--c-border)]">
                <div
                  className="sk-well relative isolate inline-flex items-center gap-1 p-1 rounded-[14px]"
                  role="tablist"
                  aria-label="Preview Chestlist spaces"
                >
                  {PREVIEW_TABS.map((tab) => {
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPreviewTab(tab.id)}
                        className={`relative px-2 sm:px-3 py-1.5 rounded-[10px] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'text-[var(--c-tertiary)] font-extrabold'
                            : 'text-[var(--c-muted)] hover:text-[var(--c-tertiary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="landing-preview-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 -z-10 rounded-[10px] bg-[var(--c-card-pure)] border border-[var(--c-border)] sk-elevated"
                          />
                        )}
                        <Icon3D name={tab.icon} size={16} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-bold text-[var(--c-muted)] hidden sm:inline">
                  Live theme preview
                </span>
              </div>

              {/* Dynamic Preview Content */}
              {previewTab === 'overview' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--c-muted)]">
                          Left this week
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)]">
                          On pace
                        </span>
                      </div>
                      <p className="text-2xl tabular-numbers text-[var(--c-tertiary)]">₱2,350</p>
                      <div className="h-2 rounded-full bg-[var(--c-soft)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--c-secondary)]"
                          style={{ width: '53%' }}
                        />
                      </div>
                      <p className="text-xs font-semibold text-[var(--c-muted)]">
                        Alkansya cushion: ₱8,400
                      </p>
                    </div>

                    <div className="sk-sticky rounded-[18px] p-4 flex flex-col justify-between gap-2 border border-[var(--c-sticky-border)]">
                      <span className="text-xs font-extrabold text-[var(--c-sticky-muted)]">
                        Daily affirmation
                      </span>
                      <p className="font-display text-base leading-snug text-[var(--c-sticky-ink)]">
                        &ldquo;Steady steps beat rushed perfection.&rdquo;
                      </p>
                      <span className="text-xs font-semibold text-[var(--c-sticky-muted)]">
                        4-day check-in streak
                      </span>
                    </div>
                  </div>

                  <div className="rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon3D name="books" size={28} />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[var(--c-tertiary)] truncate">
                          Deep Study · Chapter 4 Notes
                        </p>
                        <p className="text-xs font-semibold text-[var(--c-muted)]">
                          9:30 AM – 10:30 AM · Top 3 focus
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)] shrink-0">
                      Next
                    </span>
                  </div>
                </div>
              )}

              {previewTab === 'finances' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-4 space-y-2.5">
                    <p className="text-xs font-extrabold text-[var(--c-muted)]">
                      Weekly category limits
                    </p>
                    {[
                      { name: 'Food', pct: 75, spent: '₱900 / ₱1,200' },
                      { name: 'Transport', pct: 60, spent: '₱360 / ₱600' },
                      { name: 'Education', pct: 52, spent: '₱260 / ₱500' },
                    ].map((row) => (
                      <div key={row.name} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span>{row.name}</span>
                          <span className="text-[var(--c-muted)]">{row.spent}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--c-soft)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--c-primary-btn)]"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="sk-receipt-wrap">
                    <div className="sk-receipt rounded-t-[16px] border border-[var(--c-border)] p-4 font-mono text-xs space-y-1.5">
                      <p className="text-center font-bold tracking-wider pb-1.5 border-b border-dashed border-[var(--c-border-strong)]">
                        THIS WEEK
                      </p>
                      <div className="flex justify-between">
                        <span>Sisig</span>
                        <span>₱180</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Milk tea</span>
                        <span>₱120</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Jeep &amp; Grab</span>
                        <span>₱420</span>
                      </div>
                      <div className="flex justify-between font-bold pt-1.5 border-t border-dashed border-[var(--c-border-strong)]">
                        <span>LEFT</span>
                        <span className="text-[var(--c-secondary-ink)]">₱2,350</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'planner' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { label: 'Focus timer', val: '25:00' },
                      { label: 'Top 3 done', val: '2 / 3' },
                      { label: 'Water', val: '5 / 8' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-[16px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-3 text-center"
                      >
                        <p className="text-[11px] font-bold text-[var(--c-muted)]">{stat.label}</p>
                        <p className="text-lg tabular-numbers text-[var(--c-tertiary)] mt-0.5">
                          {stat.val}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-[18px] bg-[var(--c-primary-soft)] border border-[var(--c-border)] p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-[var(--c-primary-ink)]">
                        Quiet focus mode
                      </p>
                      <p className="text-xs font-semibold text-[var(--c-muted)]">
                        No ticking alarms · Planned vs. actual rhythm
                      </p>
                    </div>
                    <Icon3D name="alarm-clock" size={30} />
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </section>

        {/* ALL 8 SPACES BENTO */}
        <section className="space-y-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[var(--c-tertiary)]">
              Eight quiet spaces, one cohesive rhythm.
            </h2>
            <p className="text-sm text-[var(--c-muted)] font-medium">
              Every daily tracker, collection, and keepsake shares the same calm typography,
              centavo-exact math, and zero-clutter navigation on desktop and 360px phones.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {PRIMARY_SPACES.map((space) => (
              <div
                key={space.id}
                className="chest-v4-card chest-v4-card--interactive p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-[15px] bg-[var(--c-card-pure)] border border-[var(--c-border)] flex items-center justify-center sk-elevated">
                    <Icon3D name={SPACE_ICON_3D[space.id]} size={28} />
                  </div>
                  {space.extra && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--c-soft)] text-[var(--c-muted)]">
                      Collection
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="font-display text-lg font-medium text-[var(--c-tertiary)]">
                    {space.label}
                  </h3>
                  <p className="text-xs font-medium text-[var(--c-muted)] mt-1 leading-relaxed">
                    {space.tagline}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* POLYGLOT & PRIVACY CRAFT STRIP */}
        <section className="chest-v4-card p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-[14px] bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-medium text-[var(--c-tertiary)]">
              Private by architecture
            </h3>
            <p className="text-xs text-[var(--c-muted)] leading-relaxed font-medium">
              Diary entries encrypt server-side with AES-256-GCM behind your personal PIN, and
              Discrete Mode masks peso amounts and cycle labels in one tap.
            </p>
          </div>

          <div className="space-y-2">
            <div className="w-10 h-10 rounded-[14px] bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)] flex items-center justify-center">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-medium text-[var(--c-tertiary)]">
              Polyglot v4 engine
            </h3>
            <p className="text-xs text-[var(--c-muted)] leading-relaxed font-medium">
              React 19 and Hono v4 paired with a compiled Dart 3 AOT engine for analytics, pacing,
              and catalog search—plus layered Modern CSS and WCAG 2.1 AA contrast.
            </p>
          </div>

          <div className="space-y-2">
            <div className="w-10 h-10 rounded-[14px] bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)] flex items-center justify-center">
              <Palette className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-medium text-[var(--c-tertiary)]">
              Warm matte, day &amp; night
            </h3>
            <p className="text-xs text-[var(--c-muted)] leading-relaxed font-medium">
              Blush &amp; Espresso, Pistachio Cream, Honeybee Amber, and Sakura Blossom—each paired
              with a true Warm Dark palette that never uses harsh pure black.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--c-border)] px-4 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-semibold text-[var(--c-muted)]">
          <div className="flex items-center gap-2">
            <ChestIcon className="w-4 h-4 text-[var(--c-primary-ink)]" />
            <span>Chestlist v4 · Warm matte life &amp; finance workspace</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="/privacy.html" className="hover:text-[var(--c-tertiary)] transition-colors">
              Privacy Policy
            </a>
            <a href="/terms.html" className="hover:text-[var(--c-tertiary)] transition-colors">
              Terms of Service
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
