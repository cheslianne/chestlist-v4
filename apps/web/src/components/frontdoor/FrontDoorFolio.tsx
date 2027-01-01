import * as React from 'react';
import { ArrowLeft } from 'lucide-react';
import { ClayMedallion, Crest } from '../ui';
import type { ClayIconName } from '../ui/ClayIcon';
import { cn } from '../../lib/cn';
import { FrontDoorThemes, type FrontDoorThemesProps } from './FrontDoorThemes';

interface FrontDoorFolioProps extends Omit<FrontDoorThemesProps, 'className'> {
  onBack: () => void;
  /** The line embossed on the folio's cover. */
  title: string;
  shaking?: boolean;
  children: React.ReactNode;
}

const ON_COVER: readonly [ClayIconName, string][] = [
  ['wallet', 'What’s left this week'],
  ['calendar', 'Today’s plan'],
  ['album', 'Your diary, behind its PIN'],
];

/** Log in and Sign up sit inside a tailored folio: linen cover on one side, the page on the other. */
export const FrontDoorFolio: React.FC<FrontDoorFolioProps> = ({
  onBack,
  title,
  shaking,
  children,
  ...themes
}) => (
  <div className="flex min-h-screen flex-col px-4 py-4 sm:px-6">
    <header className="mx-auto flex w-full max-w-[1020px] flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3 text-[14px] font-medium text-[var(--c-tertiary)] hover:bg-[var(--c-card-pure)]/60"
      >
        <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        Back to home
      </button>
      <FrontDoorThemes {...themes} />
    </header>

    <main className="mx-auto my-auto w-full max-w-[1020px] py-6">
      <div
        className={cn(
          'at-folio grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)]',
          shaking && 'animate-pin-shake'
        )}
      >
        <div className="relative z-[1] flex items-center gap-4 px-4 pt-4 lg:flex-col lg:items-start lg:justify-between lg:p-9">
          <Crest size={104} className="hidden lg:inline-grid" />
          <Crest size={60} className="lg:hidden" />
          <div>
            <p className="font-display text-[26px] leading-[1.1] tracking-[-0.02em] lg:text-[46px]">
              {title}
            </p>
            <ul className="mt-8 hidden space-y-3.5 lg:block">
              {ON_COVER.map(([icon, label]) => (
                <li key={icon} className="flex items-center gap-3.5 text-[16px]">
                  <ClayMedallion icon={icon} size={44} />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="sk-card relative z-[1] !rounded-[22px] px-5 py-7 sm:px-9 sm:py-10">
          {children}
        </div>
      </div>
    </main>
  </div>
);
