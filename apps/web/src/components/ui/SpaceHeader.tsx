import * as React from 'react';
import { StitchMedallion } from './Medallion';

/** The one title of a space, with its section tabs beside it on laptops and below it on phones (ADR-079). */
export const SpaceHeader: React.FC<{
  title: string;
  icon: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, icon, children }) => (
  <header className="flex flex-col justify-between gap-2.5 sm:gap-4 lg:flex-row lg:items-center">
    <div className="flex items-center gap-3.5">
      <StitchMedallion className="hidden sm:inline-flex" tone="primary" size="md">
        {icon}
      </StitchMedallion>
      <h1 className="font-display text-[28px] leading-tight text-[var(--c-tertiary)] sm:text-[36px]">
        {title}
      </h1>
    </div>
    {children}
  </header>
);
