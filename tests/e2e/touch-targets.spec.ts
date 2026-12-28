import { expect, test } from '@playwright/test';
import { SPACE_SUB_TABS } from '../../apps/web/src/lib/spaceRoutes';
import { openDemoApp } from './support/demoSession';

/**
 * Phone basics (ADR-074): every control is at least 44×44px on touch screens, nothing scrolls
 * sideways, and the selected sub-tab is always fully in view.
 */
const MIN = 44;
const PATHS = Object.entries(SPACE_SUB_TABS).flatMap(([space, tabs]) =>
  space === 'overview' ? ['/'] : tabs.length ? tabs.map((tab) => `/${space}/${tab}`) : [`/${space}`]
);

for (const path of PATHS) {
  test(`touch targets on ${path}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'Touch sizes apply to touch screens only.');
    await openDemoApp(page, path, 'blush-espresso', 'light');
    // Open the folded phone sections (ADR-075), so their controls are measured too.
    const folds = page.locator('main button.sm\\:hidden[aria-expanded="false"]');
    while ((await folds.count()) > 0) await folds.first().tap();

    const result = await page.evaluate((min) => {
      const small: string[] = [];
      const controls = document.querySelectorAll<HTMLElement>(
        'button, select, summary, input:not([type="file"], .sr-only)'
      );
      for (const el of controls) {
        // Dense grids and chart bars cannot be 44px; switches get an invisible taller tap area.
        if (el.matches('[data-dense], [role="switch"]')) continue;
        const target = el.matches('[type="checkbox"], [type="radio"]') ? (el.closest('label') ?? el) : el;
        const box = target.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) continue;
        // Seven weekday buttons share one row: full height, a little narrower than 44px.
        const minWidth = el.closest('[role="group"][aria-label^="Only on these days"]') ? 36 : min;
        if (box.height < min - 0.5 || box.width < minWidth - 0.5) {
          const name = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName;
          small.push(`${name.slice(0, 40)} (${Math.round(box.width)}×${Math.round(box.height)})`);
        }
      }
      const width = document.documentElement.clientWidth;
      const outside = [...document.querySelectorAll<HTMLElement>('main button, main input, main select')]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          if (box.width === 0 || box.right <= width + 1) return false;
          for (let up = el.parentElement; up && up.tagName !== 'MAIN'; up = up.parentElement) {
            if (/auto|scroll/.test(getComputedStyle(up).overflowX)) return false;
          }
          return true;
        })
        .map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName);
      const tab = document.querySelector('main [role="tab"][data-state="active"]')?.getBoundingClientRect();
      const list = document.querySelector('main [role="tablist"]')?.getBoundingClientRect();
      const tabCutOff = tab && list ? tab.left < list.left - 0.5 || tab.right > list.right + 0.5 : false;
      return { small, outside, tabCutOff };
    }, MIN);

    expect(result.small, 'controls smaller than 44×44px').toEqual([]);
    expect(result.outside, 'controls past the right edge of the screen').toEqual([]);
    expect(result.tabCutOff, 'selected sub-tab is cut off').toBe(false);
  });
}

test('dark mode is a row in the phone settings menu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'Laptops keep the sidebar button.');
  await openDemoApp(page, '/', 'blush-espresso', 'light');
  await page.getByRole('button', { name: 'Open settings menu' }).tap();
  const row = page.getByRole('button', { name: /^Dark mode/ });
  await expect(row).toHaveAttribute('aria-pressed', 'false');
  await row.tap();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

for (const width of [360, 390]) {
  test(`signed-out pages fit a ${width}px phone`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Phone only');
    await page.setViewportSize({ width, height: 844 });
    const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await pageWidth()).toBe(width);

    await page.getByRole('button', { name: 'Log in' }).first().click();
    await expect(page.getByLabel('Email').first()).toBeVisible();
    expect(await pageWidth()).toBe(width);
  });
}
