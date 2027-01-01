import * as React from 'react';
import type { ClayIconName } from './ClayIcon';
import { SpaceHeader } from './SpaceHeader';
import { StitchAnimatedTabs, StitchTabPanel, type AnimatedTabItem } from './Tabs';

interface SpacePageProps {
  title: string;
  icon: ClayIconName;
  tabs: readonly AnimatedTabItem[];
  activeTab: string;
  onTabChange: (value: string) => void;
  tabsLabel: string;
  panelId: string;
  /** Sits between the header and the content, such as a notice about hidden balances. */
  notice?: React.ReactNode;
  panelClassName?: string;
  children: React.ReactNode;
}

/** A space with sections: its title, a carved well of tabs, and the chosen section (ADR-082). */
export const SpacePage: React.FC<SpacePageProps> = ({
  title,
  icon,
  tabs,
  activeTab,
  onTabChange,
  tabsLabel,
  panelId,
  notice,
  panelClassName,
  children,
}) => (
  <div className="space-y-5 pb-8 animate-in fade-in duration-200 sm:space-y-6">
    <SpaceHeader title={title} icon={icon}>
      <StitchAnimatedTabs
        value={activeTab}
        onValueChange={onTabChange}
        ariaLabel={tabsLabel}
        panelId={panelId}
        items={tabs}
      />
    </SpaceHeader>
    {notice}
    <StitchTabPanel panelId={panelId} activeValue={activeTab} className={panelClassName}>
      {children}
    </StitchTabPanel>
  </div>
);
