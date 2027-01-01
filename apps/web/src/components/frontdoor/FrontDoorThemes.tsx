import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ColorMode, ThemeName } from '@chestlist/domain/types';
import { STITCH_THEMES } from '../../lib/themes';
import { cn } from '../../lib/cn';

export interface FrontDoorThemesProps {
  currentTheme: ThemeName;
  onThemeChange: (theme: ThemeName) => void;
  colorMode?: ColorMode;
  onToggleColorMode?: () => void;
  className?: string;
}

/** The 4 themes and Warm Dark for signed-out pages. Every target is 44px and none overlap. */
export const FrontDoorThemes: React.FC<FrontDoorThemesProps> = ({
  currentTheme,
  onThemeChange,
  colorMode = 'light',
  onToggleColorMode,
  className,
}) => (
  <div className={cn('sk-well inline-flex items-center rounded-full p-1', className)}>
    <div role="group" aria-label="Color theme" className="flex">
      {STITCH_THEMES.map((theme) => {
        const isCurrent = currentTheme === theme.id;
        return (
          <button
            key={theme.id}
            type="button"
            onClick={() => onThemeChange(theme.id)}
            aria-label={theme.label}
            title={theme.label}
            aria-pressed={isCurrent}
            className={cn(
              'grid h-11 w-11 cursor-pointer place-items-center rounded-full',
              isCurrent && 'at-picked !rounded-full'
            )}
          >
            <span
              aria-hidden="true"
              className="sk-enamel h-6 w-6 rounded-full"
              style={{ '--enamel': theme.primary } as React.CSSProperties}
            />
          </button>
        );
      })}
    </div>
    {onToggleColorMode && (
      <button
        type="button"
        onClick={onToggleColorMode}
        aria-pressed={colorMode === 'dark'}
        aria-label="Warm Dark"
        title="Warm Dark"
        className={cn(
          'ml-1 grid h-11 w-11 cursor-pointer place-items-center rounded-full text-[var(--c-tertiary)]',
          colorMode === 'dark' && 'at-picked !rounded-full'
        )}
      >
        {colorMode === 'dark' ? (
          <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    )}
  </div>
);
