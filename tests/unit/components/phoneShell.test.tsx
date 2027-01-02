import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MobileCapsuleDock, MobileHeaderBar } from '@/layout/MobileCapsuleDock';
import { QuickActionsButton } from '@/components/QuickActionsButton';
import { EMOTIONS } from '@chestlist/domain/checkins';

const noop = () => {};

/** Relative luminance (WCAG) of a #RRGGBB colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('Phone pass (ADR-061 & ADR-073)', () => {
  it('puts the quick-add + inside the bottom bar on phones', () => {
    const html = renderToStaticMarkup(
      <MobileCapsuleDock
        activeSpace="overview"
        onSelectSpace={noop}
        action={<QuickActionsButton placement="dock" onSelect={noop} />}
      />
    );
    expect(html).toContain('aria-label="Mobile navigation"');
    expect(html).toContain('Quick add: expense, task, check-in or diary');
    // every space keeps an accessible name even when its label is hidden on narrow phones
    for (const name of ['Overview', 'Planner', 'Energy', 'Finances', 'Keepsakes']) {
      expect(html).toContain(`aria-label="${name}"`);
    }
  });

  it('shows the active space in the Mobile Header Space Switcher without dangling aria-controls (ADR-073)', () => {
    const html = renderToStaticMarkup(
      <MobileHeaderBar
        activeSpace="library"
        onSelectSpace={noop}
        currentTheme="blush-espresso"
        onThemeChange={noop}
        colorMode="light"
        onToggleColorMode={noop}
        treeIconPack="botanical"
        onTreeIconPackChange={noop}
        discreteMode={false}
        onToggleDiscreteMode={noop}
        activeReminders={[]}
        categoryLimits={[]}
        onNavigateDebtReminder={noop}
        onNavigateBudgetAlert={noop}
        user={{
          id: 'u1',
          email: 'u@example.com',
          name: 'Reader',
          theme: 'blush-espresso',
          createdAt: 1766900000000,
        }}
        onExportData={noop}
        onResetData={noop}
        onOpenLogoutModal={noop}
        autoReadMoodOnSave={false}
        onToggleAutoReadMoodOnSave={noop}
        onOpenCategoriesModal={noop}
        onOpenAiTasteModal={noop}
      />
    );
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Library');
    expect(html).not.toContain('aria-controls="mobile-space-switcher-menu"');
  });

  it('puts Quick add in the folio rail instead of floating it over the page', () => {
    const open = renderToStaticMarkup(<QuickActionsButton onSelect={noop} />);
    expect(open).not.toContain('fixed');
    expect(open).toContain('Quick add');
    const folded = renderToStaticMarkup(<QuickActionsButton compact onSelect={noop} />);
    expect(folded).toMatch(/aria-label="[^"]*[Aa]dd/);
  });

  it('uses soft pastel mood colours that stay distinct', () => {
    expect(new Set(EMOTIONS.map((e) => e.color)).size).toBe(EMOTIONS.length);
    for (const e of EMOTIONS) expect(luminance(e.color), e.key).toBeGreaterThan(0.4);
  });
});
