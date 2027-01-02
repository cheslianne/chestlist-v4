import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Compass,
  Eye,
  EyeOff,
  Bell,
  KeyRound,
  LogOut,
  Download,
  Tags,
  Sparkles,
  RefreshCw,
  Sun,
  Moon,
  Trees,
  ChevronDown,
} from 'lucide-react';
import { DOCK_SPACES, PRIMARY_SPACES } from './navigation';
import { SPACE_CLAY_ICON, type ShellControlsProps } from './VerticalSidebar';
import { ClayMedallion } from '../components/ui/ClayMedallion';
import { Crest } from '../components/ui/Crest';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { CATEGORY_WARNING_THRESHOLD_PERCENT } from '@chestlist/domain/budget';
import { isDevDemoModeEnabled } from '../lib/demoMode';
import { cn } from '../lib/cn';
import { useHideOnScroll } from '../hooks/useHideOnScroll';

export const MobileHeaderBar: React.FC<ShellControlsProps> = ({
  activeSpace,
  onSelectSpace,
  currentTheme,
  onThemeChange,
  colorMode,
  onToggleColorMode,
  treeIconPack,
  onTreeIconPackChange,
  discreteMode,
  onToggleDiscreteMode,
  activeReminders,
  categoryLimits,
  onNavigateDebtReminder,
  user,
  onExportData,
  onResetData,
  onOpenLogoutModal,
  autoReadMoodOnSave,
  onToggleAutoReadMoodOnSave,
  onOpenCategoriesModal,
  onOpenAiTasteModal,
  onOpenReminders,
  onOpenSetup,
  onChangePassword,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const spaceMenuRef = useRef<HTMLDivElement>(null);
  const spaceTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (spaceMenuRef.current && !spaceMenuRef.current.contains(e.target as Node)) {
        setSpaceMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && spaceMenuOpen) {
        setSpaceMenuOpen(false);
        spaceTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [spaceMenuOpen]);

  const warningCount = categoryLimits.filter(
    (c) => c.limitCentavos > 0 && c.percent >= CATEGORY_WARNING_THRESHOLD_PERCENT
  ).length;
  const totalAlerts = activeReminders.length + warningCount;
  const userInitial = (user?.name || user?.email || 'C').trim().charAt(0).toUpperCase();
  const activeSpaceConfig = PRIMARY_SPACES.find((s) => s.id === activeSpace) ?? PRIMARY_SPACES[0];
  const extraSpaces = PRIMARY_SPACES.filter((s) => s.extra);
  // Slides up out of the way while scrolling down (ADR-061); stays while a menu is open.
  const scrollHidden = useHideOnScroll();
  const hidden = scrollHidden && !menuOpen && !spaceMenuOpen;

  return (
    <header
      className={cn(
        'md:hidden sticky top-0 z-30 flex items-center justify-between px-3 py-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] bg-[var(--c-canvas)]',
        'transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
        hidden && '-translate-y-full has-[:focus-visible]:translate-y-0'
      )}
    >
      {/* Phone Pass 2 Mobile Header Space Switcher (ADR-073): reaches Library, Learning & Bucket list in 1 tap */}
      <div className="relative min-w-0" ref={spaceMenuRef}>
        <button
          ref={spaceTriggerRef}
          type="button"
          onClick={() => setSpaceMenuOpen((prev) => !prev)}
          aria-expanded={spaceMenuOpen}
          aria-haspopup="menu"
          aria-controls={spaceMenuOpen ? 'mobile-space-switcher-menu' : undefined}
          className="flex items-center gap-1.5 cursor-pointer min-w-0 min-h-[36px] pointer-coarse:min-h-11 pr-2 rounded-[10px]"
        >
          <Crest size={36} />
          <span className="font-display text-[19px] font-medium tracking-tight text-[var(--c-tertiary)] truncate max-[340px]:sr-only">
            {activeSpaceConfig.shortLabel}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'w-3.5 h-3.5 shrink-0 text-[var(--c-muted)] transition-transform duration-150 motion-reduce:transition-none',
              spaceMenuOpen && 'rotate-180'
            )}
          />
        </button>

        {spaceMenuOpen && (
          <div
            id="mobile-space-switcher-menu"
            role="menu"
            aria-label="All 8 Chestlist spaces"
            className="absolute left-0 mt-2 w-[min(90vw,288px)] rounded-[20px] bg-[var(--c-card-pure)] sk-elevated p-2.5 space-y-2.5 z-50"
          >
            <div>
              <p className="px-2 pb-1 text-[12px] font-medium text-[var(--c-muted)]">Spaces</p>
              <div className="grid grid-cols-2 gap-1.5">
                {DOCK_SPACES.map((space) => {
                  const isCurrent = activeSpace === space.id;
                  return (
                    <button
                      key={space.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      onClick={() => {
                        setSpaceMenuOpen(false);
                        onSelectSpace(space.id);
                      }}
                      className={cn(
                        'flex items-center gap-2 min-h-[44px] px-2.5 py-2 rounded-[13px] border text-xs font-semibold text-left cursor-pointer transition-colors',
                        isCurrent
                          ? 'sk-raised border-transparent text-[var(--c-tertiary)]'
                          : 'border-transparent text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
                      )}
                    >
                      <ClayMedallion icon={SPACE_CLAY_ICON[space.id]} tone="primary" size={30} />
                      <span className="truncate">{space.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--c-border)]">
              <p className="px-2 pb-1 text-[12px] font-medium text-[var(--c-muted)]">
                Library, Learning &amp; Bucket list
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {extraSpaces.map((space) => {
                  const isCurrent = activeSpace === space.id;
                  return (
                    <button
                      key={space.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      onClick={() => {
                        setSpaceMenuOpen(false);
                        onSelectSpace(space.id);
                      }}
                      className={cn(
                        'flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-[13px] border text-xs font-semibold text-left cursor-pointer transition-colors',
                        isCurrent
                          ? 'sk-raised border-transparent text-[var(--c-tertiary)]'
                          : 'border-transparent text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
                      )}
                    >
                      <ClayMedallion icon={SPACE_CLAY_ICON[space.id]} tone="primary" size={32} />
                      <span className="min-w-0">
                        <span className="block leading-tight">{space.label}</span>
                        <span className="block truncate text-[12px] font-normal text-[var(--c-muted)]">
                          {space.tagline}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleDiscreteMode}
          aria-pressed={discreteMode}
          aria-label={discreteMode ? 'Turn off Discrete Mode' : 'Turn on Discrete Mode'}
          className={cn(
            'h-11 w-11 rounded-[13px] border flex items-center justify-center cursor-pointer transition-colors',
            discreteMode
              ? 'bg-[var(--c-secondary-soft)] border-[var(--c-secondary)] text-[var(--c-secondary-ink)]'
              : 'border-transparent text-[var(--c-tertiary)]'
          )}
        >
          {discreteMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>

        <ThemeSwitcher currentTheme={currentTheme} onThemeChange={onThemeChange} />

        {totalAlerts > 0 && (
          <button
            type="button"
            onClick={onNavigateDebtReminder}
            aria-label={`${totalAlerts} alerts`}
            className="relative h-11 w-11 rounded-[13px] flex items-center justify-center text-[var(--c-tertiary)] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--c-alert)] text-[var(--c-card-pure)] text-[12px] font-semibold flex items-center justify-center">
              {totalAlerts}
            </span>
          </button>
        )}

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Open settings menu"
            className="sk-enamel h-11 w-11 rounded-full text-[var(--c-on-primary)] text-xs font-semibold flex items-center justify-center cursor-pointer"
          >
            {userInitial}
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-60 max-h-[calc(100dvh-80px)] overflow-y-auto overscroll-contain rounded-[18px] bg-[var(--c-card-pure)] sk-elevated p-2.5 space-y-1 z-50">
              <div className="px-2.5 py-1.5 border-b border-[var(--c-border)]">
                <p className="text-xs font-semibold text-[var(--c-tertiary)] truncate">
                  {user?.name || 'My Chestlist'}
                </p>
              </div>
              <div className="px-2.5 py-1.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--c-muted)]">
                  <Trees className="w-3.5 h-3.5" />
                  <span>Habit Tree Style</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['botanical', 'Leafy'],
                      ['sakura', 'Sakura'],
                      ['pine', 'Pine'],
                    ] as const
                  ).map(([pack, label]) => (
                    <button
                      key={pack}
                      type="button"
                      onClick={() => onTreeIconPackChange(pack)}
                      className={cn(
                        'px-1.5 py-1 rounded-[8px] text-[12px] font-semibold border cursor-pointer',
                        treeIconPack === pack
                          ? 'bg-[var(--c-primary-soft)] border-[var(--c-primary-btn)] text-[var(--c-tertiary)]'
                          : 'bg-[var(--c-card)] border-[var(--c-border)] text-[var(--c-muted)]'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleColorMode}
                aria-pressed={colorMode === 'dark'}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {colorMode === 'dark' ? (
                    <Sun className="w-4 h-4 text-[var(--c-primary-ink)]" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-[var(--c-primary-ink)]" aria-hidden="true" />
                  )}
                  <span>Dark mode</span>
                </span>
                <span className="text-[12px] font-semibold" aria-hidden="true">
                  {colorMode === 'dark' ? 'On' : 'Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAiTasteModal();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[var(--c-primary-ink)]" />
                <span>Teach Chestlist AI</span>
              </button>
              {onOpenReminders && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenReminders();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-[var(--c-primary-ink)]" />
                  <span>Reminders</span>
                </button>
              )}
              {onChangePassword && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onChangePassword();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-[var(--c-primary-ink)]" />
                  <span>Change password</span>
                </button>
              )}
              {onOpenSetup && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSetup();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[var(--c-primary-ink)]" />
                  <span>Setup guide</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenCategoriesModal();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <Tags className="w-4 h-4 text-[var(--c-primary-ink)]" />
                <span>Expense Categories</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleAutoReadMoodOnSave(!autoReadMoodOnSave)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--c-secondary-ink)]" />
                  <span>Auto-read mood</span>
                </span>
                <span className="text-[12px] font-semibold">
                  {autoReadMoodOnSave ? 'On' : 'Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onExportData();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <Download className="w-4 h-4 text-[var(--c-secondary-ink)]" />
                <span>Export Backup</span>
              </button>
              {isDevDemoModeEnabled() && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onResetData();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-alert)] hover:bg-[var(--c-alert-soft)] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reset Sample Data</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenLogoutModal();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--c-alert)] hover:bg-[var(--c-alert-soft)] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

/**
 * Stitch Floating 5-Icon Mobile Capsule Dock (ADR-025).
 * Fits all 5 spaces in one tap on mobile — zero "More" overflow drawer, zero Quick Capture.
 */
export const MobileCapsuleDock: React.FC<{
  activeSpace: ShellControlsProps['activeSpace'];
  onSelectSpace: ShellControlsProps['onSelectSpace'];
  /** The quick-add "+" (ADR-061): lives in the bar so it never covers content. */
  action?: React.ReactNode;
}> = ({ activeSpace, onSelectSpace, action }) => {
  // Slides down out of the way while scrolling down; back on scroll up, at the top and bottom.
  const hidden = useHideOnScroll();
  return (
    <nav
      aria-label="Mobile navigation"
      className={cn(
        'md:hidden fixed bottom-2 left-1/2 z-40 w-[min(96vw,440px)] rounded-[26px] bg-[var(--c-card-pure)] sk-elevated p-1',
        'mb-[env(safe-area-inset-bottom,0px)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
        hidden
          ? 'translate-x-[-50%] translate-y-[calc(100%+24px)] has-[:focus-visible]:translate-y-0'
          : '-translate-x-1/2'
      )}
    >
      <div
        className={cn(
          'grid gap-0.5 items-center',
          action ? 'grid-cols-[repeat(5,minmax(0,1fr))_52px]' : 'grid-cols-5'
        )}
      >
        {DOCK_SPACES.map((space) => {
          const isActive = activeSpace === space.id;
          return (
            <button
              key={space.id}
              type="button"
              onClick={() => onSelectSpace(space.id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={space.shortLabel}
              className={cn(
                'relative flex flex-col items-center justify-center rounded-[18px] py-1 min-h-[50px] transition-colors cursor-pointer',
                'text-[var(--c-tertiary)]'
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="stitch-mobile-capsule-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-[18px] sk-well"
                />
              )}
              <ClayMedallion
                icon={SPACE_CLAY_ICON[space.id]}
                tone="primary"
                size={31}
                className="[&_svg]:[filter:saturate(1.7)_contrast(1.25)_brightness(0.92)]"
              />
              {/* All five names show on every phone (ADR-087). Under 400px the letters sit a little
                  closer so they never touch. 11px is the one exception to the 12px minimum. */}
              <span
                aria-hidden="true"
                className={cn(
                  'text-[11px] mt-1 leading-none whitespace-nowrap tracking-[-0.045em] min-[400px]:tracking-tight',
                  isActive ? 'font-semibold' : 'font-medium'
                )}
              >
                {space.shortLabel}
              </span>
            </button>
          );
        })}
        {action}
      </div>
    </nav>
  );
};
