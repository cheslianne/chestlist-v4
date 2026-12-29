import * as React from 'react';
import { cn } from '../../lib/cn';
import { StitchAnimatedTabs, StitchTabPanel, type AnimatedTabItem } from './Tabs';

const RINGS = Array.from({ length: 9 }, (_, i) => i);

interface NotebookProps {
  /** Name of the space, read out as the page's h1. The tabs and the sidebar show it. */
  title: string;
  tabs: readonly AnimatedTabItem[];
  activeTab: string;
  onTabChange: (value: string) => void;
  tabsLabel: string;
  panelId: string;
  /**
   * Two facing pages around the rings from 1160px. Pass three pages: the top of the left page, the
   * right page, then the rest of the left page. Narrow screens stack them in that order.
   */
  spread?: boolean;
  /** Sits between the tabs and the book, such as a notice about hidden balances. */
  notice?: React.ReactNode;
  panelClassName?: string;
  children: React.ReactNode;
}

/** A ring notebook whose sections are paper tabs (ADR-081). Put `NotebookPage`s inside it. */
export const Notebook: React.FC<NotebookProps> = ({
  title,
  tabs,
  activeTab,
  onTabChange,
  tabsLabel,
  panelId,
  spread = false,
  notice,
  panelClassName,
  children,
}) => (
  <div className="pb-8 animate-in fade-in duration-200">
    <h1 className="sr-only">{title}</h1>
    {notice}
    <StitchAnimatedTabs
      variant="paper"
      value={activeTab}
      onValueChange={onTabChange}
      ariaLabel={tabsLabel}
      panelId={panelId}
      items={tabs}
    />
    <StitchTabPanel
      panelId={panelId}
      activeValue={activeTab}
      className={cn('nb-book', spread && 'nb-spread', panelClassName)}
    >
      {children}
      {spread && (
        <div className="nb-rings" aria-hidden="true">
          {RINGS.map((i) => (
            <i key={i} />
          ))}
        </div>
      )}
    </StitchTabPanel>
  </div>
);

/**
 * One page. `boxed` is for sections that still hold cards: they become plain drawn boxes. `wide`
 * runs across the whole spread, for a table that needs both pages; pages after it sit side by side.
 */
export const NotebookPage: React.FC<{
  boxed?: boolean;
  wide?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ boxed, wide, className, children }) => (
  <div className={cn('nb-page', boxed && 'nb-page--boxed', wide && 'nb-page--wide', className)}>
    <span className="nb-holes" aria-hidden="true" />
    {children}
  </div>
);
