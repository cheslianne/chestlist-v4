import * as React from 'react';
import { ClayMedallion } from './ClayMedallion';
import type { ClayIconName } from './ClayIcon';

/** The one title of a space, with its section tabs beside it on laptops and below it on phones (ADR-079, ADR-082). */
export const SpaceHeader: React.FC<{
  title: string;
  icon: ClayIconName;
  description?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, icon, description, children }) => (
  <header className="flex flex-col justify-between gap-2.5 sm:gap-4 lg:flex-row lg:items-center">
    <div className="flex items-center gap-3.5">
      <ClayMedallion className="hidden sm:inline-grid" icon={icon} size={54} />
      <div className="min-w-0">
        <h1 className="font-display text-[28px] leading-tight text-[var(--c-tertiary)] sm:text-[36px]">
          {title}
        </h1>
        {description && <p className="text-[14px] text-[var(--c-muted)]">{description}</p>}
      </div>
    </div>
    {children}
  </header>
);
