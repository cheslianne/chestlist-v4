import React, { useCallback, useState } from 'react';
import type { PrimarySpace } from '@chestlist/domain/types';
import { navigateWithViewTransition } from '@chestlist/design-system/motion';
import { PRIMARY_SPACES } from './navigation';
import { VerticalSidebar, type ShellControlsProps } from './VerticalSidebar';
import { MobileCapsuleDock, MobileHeaderBar } from './MobileCapsuleDock';

interface AppShellProps extends ShellControlsProps {
  children: React.ReactNode;
  /** Phone quick-add "+" shown inside the bottom bar (ADR-061). */
  dockAction?: React.ReactNode;
  /** The laptop's quick-add keycap; told whether the rail is folded. */
  railAction?: (compact: boolean) => React.ReactNode;
}

/**
 * Approved 8-Space Stitch App Shell (ADR-025, ADR-064, ADR-072, ADR-073):
 * - Desktop: Collapsible Left Vertical Sidebar (8 spaces + Discrete Mode + Theme + Alerts + Settings)
 * - Mobile: Slim Header with 8-Space Switcher (ADR-073) + Floating 5-Icon Capsule Dock (zero More drawer)
 * - Motion: Directional View Transitions (progressive enhancement, prefers-reduced-motion safe)
 */
export const AppShell: React.FC<AppShellProps> = ({
  children,
  dockAction,
  railAction,
  ...controls
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleSelectSpace = useCallback(
    (nextSpace: PrimarySpace) => {
      if (nextSpace === controls.activeSpace) {
        controls.onSelectSpace(nextSpace);
        return;
      }
      const prevIdx = PRIMARY_SPACES.findIndex((s) => s.id === controls.activeSpace);
      const nextIdx = PRIMARY_SPACES.findIndex((s) => s.id === nextSpace);
      const direction = nextIdx >= prevIdx ? 'forward' : 'backward';
      void navigateWithViewTransition(() => {
        controls.onSelectSpace(nextSpace);
      }, direction);
    },
    [controls]
  );

  const shellControls: ShellControlsProps = {
    ...controls,
    onSelectSpace: handleSelectSpace,
  };

  return (
    <div className="chest-app-canvas min-h-screen flex flex-col md:flex-row text-[var(--c-tertiary)]">
      <VerticalSidebar
        quickAction={railAction}
        {...shellControls}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <MobileHeaderBar {...shellControls} />

        <main className="chest-space-stage chest-fluid-stage flex-1 w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 fab-safe">
          {children}
        </main>
      </div>

      <MobileCapsuleDock
        activeSpace={controls.activeSpace}
        onSelectSpace={handleSelectSpace}
        action={dockAction}
      />
    </div>
  );
};
