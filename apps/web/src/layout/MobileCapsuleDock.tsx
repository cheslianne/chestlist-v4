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
import { SpaceNavIcon, type ShellControlsProps } from './VerticalSidebar';
import { ChestIcon } from '../components/Navbar';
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
  const activeSpaceConfig =
    PRIMARY_SPACES.find((s) => s.id === activeSpace) ?? PRIMARY_SPACES[0];
  const extraSpaces = PRIMARY_SPACES.filter((s) => s.extra);
  // Slides up out of the way while scrolling down (ADR-061); stays while a menu is open.
  const scrollHidden = useHideOnScroll();
  const hidden = scrollHidden && !menuOpen && !spaceMenuOpen;

  return (
    <header
      className={cn(
        'md:hidden sticky top-0 z-30 flex items-center justify-between px-3 py-2 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] bg-[var(--c-card)]/95 backdrop-blur-md border-b border-[var(--c-border-strong)]',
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
          className="flex items-center gap-1.5 cursor-pointer min-w-0 min-h-[36px] pointer-coarse:min-h-11 pr-2 rounded-[12px] bg-[var(--c-card-pure)] border border-[var(--c-border)] hover:border-[var(--c-border-strong)] transition-colors"
        >
          <span className="w-8 h-8 shrink-0 rounded-[10px] bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)] flex items-center justify-center">
            <ChestIcon className="w-4 h-4" />
          </span>
          <span className="text-sm font-extrabold tracking-tight text-[var(--c-tertiary)] truncate max-[340px]:sr-only">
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
            className="absolute left-0 mt-2 w-[min(90vw,288px)] rounded-[20px] bg-[var(--c-card-pure)] border border-[var(--c-border-strong)] shadow-xl p-2.5 space-y-2.5 z-50"
          >
            <div>
              <p className="px-2 pb-1 text-[12px] font-bold text-[var(--c-muted)]">
                Spaces
              </p>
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
                        'flex items-center gap-2 min-h-[44px] px-2.5 py-2 rounded-[13px] border text-xs font-bold text-left cursor-pointer transition-colors',
                        isCurrent
                          ? 'bg-[var(--c-primary-soft)] border-[var(--c-primary-btn)] text-[var(--c-primary-ink)] font-extrabold'
                          : 'bg-[var(--c-card)] border-[var(--c-border)] text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
                      )}
                    >
                      <SpaceNavIcon space={space.id} active={isCurrent} size={20} />
                      <span className="truncate">{space.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--c-border)]">
              <p className="px-2 pb-1 text-[12px] font-bold text-[var(--c-muted)]">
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
                        'flex items-center gap-2.5 min-h-[44px] px-3 py-2 rounded-[13px] border text-xs font-bold text-left cursor-pointer transition-colors',
                        isCurrent
                          ? 'bg-[var(--c-primary-soft)] border-[var(--c-primary-btn)] text-[var(--c-primary-ink)] font-extrabold'
                          : 'bg-[var(--c-card)] border-[var(--c-border)] text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
                      )}
                    >
                      <SpaceNavIcon space={space.id} active={isCurrent} size={22} />
                      <span className="min-w-0">
                        <span className="block leading-tight">{space.label}</span>
                        <span className="block text-[11px] font-semibold text-[var(--c-muted)] truncate">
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
            'w-9 h-9 rounded-[11px] border flex items-center justify-center cursor-pointer transition-colors',
            discreteMode
              ? 'bg-[var(--c-secondary-soft)] border-[var(--c-secondary)] text-[var(--c-secondary-ink)]'
              : 'bg-[var(--c-card-pure)] border-[var(--c-border)] text-[var(--c-muted)]'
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
            className="relative w-9 h-9 rounded-[11px] bg-[var(--c-card-pure)] border border-[var(--c-border)] flex items-center justify-center text-[var(--c-tertiary)] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--c-alert)] text-white text-[12px] font-extrabold flex items-center justify-center">
              {totalAlerts}
            </span>
          </button>
        )}

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Open settings menu"
            className="w-9 h-9 rounded-full bg-[var(--c-primary-btn)] text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
          >
            {userInitial}
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-60 max-h-[calc(100dvh-80px)] overflow-y-auto overscroll-contain rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border-strong)] shadow-xl p-2.5 space-y-1 z-50">
              <div className="px-2.5 py-1.5 border-b border-[var(--c-border)]">
                <p className="text-xs font-extrabold text-[var(--c-tertiary)] truncate">
                  {user?.name || 'My Chestlist'}
                </p>
              </div>
              <div className="px-2.5 py-1.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[var(--c-muted)]">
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
                        'px-1.5 py-1 rounded-[8px] text-[12px] font-bold border cursor-pointer',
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
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {colorMode === 'dark' ? (
                    <Sun className="w-4 h-4 text-[var(--c-primary-ink)]" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-[var(--c-primary-ink)]" aria-hidden="true" />
                  )}
                  <span>Dark mode</span>
                </span>
                <span className="text-[12px] font-extrabold" aria-hidden="true">
                  {colorMode === 'dark' ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAiTasteModal();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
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
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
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
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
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
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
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
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <Tags className="w-4 h-4 text-[var(--c-primary-ink)]" />
                <span>Expense Categories</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleAutoReadMoodOnSave(!autoReadMoodOnSave)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--c-secondary-ink)]" />
                  <span>Auto-read mood</span>
                </span>
                <span className="text-[12px] font-extrabold">
                  {autoReadMoodOnSave ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onExportData();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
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
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-alert)] hover:bg-[var(--c-alert-soft)] cursor-pointer"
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
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[10px] text-xs font-bold text-[var(--c-alert)] hover:bg-[var(--c-alert-soft)] cursor-pointer"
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
        'md:hidden fixed bottom-2 left-1/2 z-40 w-[min(96vw,440px)] rounded-[24px] border border-[var(--c-border)] bg-[var(--c-card-pure)]/95 backdrop-blur-md p-1 shadow-[var(--sk-card-lift)]',
        'mb-[env(safe-area-inset-bottom,0px)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
        hidden ? 'translate-x-[-50%] translate-y-[calc(100%+24px)] has-[:focus-visible]:translate-y-0' : '-translate-x-1/2'
      )}
    >
      <div className={cn('grid gap-0.5 items-center', action ? 'grid-cols-[repeat(5,minmax(0,1fr))_52px]' : 'grid-cols-5')}>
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
                isActive ? 'text-[var(--c-tertiary)]' : 'text-[var(--c-muted)]'
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="stitch-mobile-capsule-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-[18px] sk-well"
                />
              )}
              <SpaceNavIcon space={space.id} active={isActive} size={isActive ? 22 : 26} />
              {/* Narrow phones (under 400px) name only the current space so labels never touch (ADR-061).
                  11px is the one exception to the 12px minimum. */}
              <span
                aria-hidden="true"
                className={cn(
                  'text-[11px] font-bold tracking-tight mt-0.5 leading-none whitespace-nowrap',
                  !isActive && 'hidden min-[400px]:block'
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
