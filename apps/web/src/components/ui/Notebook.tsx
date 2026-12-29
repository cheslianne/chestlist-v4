import * as React from 'react';
import { cn } from '../../lib/cn';
import { StitchAnimatedTabs, StitchTabPanel, type AnimatedTabItem } from './Tabs';

const RINGS = Array.from({ length: 9 }, (_, i) => i);

interface NotebookProps {
  /** Name of the space and the page's h1: read out when there are tabs, written on the one tab when not. */
  title: string;
  /** Leave the five tab props out for a space with a single section. */
  tabs?: readonly AnimatedTabItem[];
  activeTab?: string;
  onTabChange?: (value: string) => void;
  tabsLabel?: string;
  panelId?: string;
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
}) => {
  const book = cn('nb-book', spread && 'nb-spread', panelClassName);
  const pages = (
    <>
      {children}
      {spread && (
        <div className="nb-rings" aria-hidden="true">
          {RINGS.map((i) => (
            <i key={i} />
          ))}
        </div>
      )}
    </>
  );
  return (
    <div className="pb-8 animate-in fade-in duration-200">
      {tabs && activeTab != null && onTabChange && panelId ? (
        <>
          <h1 className="sr-only">{title}</h1>
          {notice}
          <StitchAnimatedTabs
            variant="paper"
            value={activeTab}
            onValueChange={onTabChange}
            ariaLabel={tabsLabel ?? `${title} sections`}
            panelId={panelId}
            items={tabs}
          />
          <StitchTabPanel panelId={panelId} activeValue={activeTab} className={book}>
            {pages}
          </StitchTabPanel>
        </>
      ) : (
        <>
          {notice}
          <div className="nb-tabs">
            <h1 className="nb-tab nb-tab--label" data-state="active">
              {title}
            </h1>
          </div>
          <div className={book}>{pages}</div>
        </>
      )}
    </div>
  );
};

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

/** A heading underlined in ink with what belongs to it, written straight on the page (ADR-084). */
export const NotebookSection: React.FC<{
  title: React.ReactNode;
  /** One short line under the heading. */
  hint?: React.ReactNode;
  /** Sits at the end of the heading's line: a figure, a switch or a button. */
  aside?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}> = ({ title, hint, aside, className, children }) => {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className={className}>
      <div className="nb-section flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <h2 id={id} className="font-display text-[1.375rem] leading-tight text-[var(--c-tertiary)]">
          {title}
        </h2>
        {aside}
      </div>
      {hint && <p className="mt-2 text-[13px] font-medium text-[var(--c-muted)]">{hint}</p>}
      {children && <div className="mt-4 space-y-4">{children}</div>}
    </section>
  );
};
