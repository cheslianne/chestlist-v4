import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../src/lib/themes.js';

const css = readFileSync(
  new URL('../../../packages/design-system/layers/themes.css', import.meta.url),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '');

/** Every `--name: #hex` set for a theme and mode, in cascade order. */
function palette(theme, mode) {
  const colors = {};
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const applies = selectors.split(',').some((raw) => {
      const selector = raw.trim();
      const themes = /data-theme='([^']+)'/.exec(selector)?.[1];
      const modes = /data-mode='([^']+)'/.exec(selector)?.[1];
      if (!themes && !modes && selector !== ':root') return false;
      return (!themes || themes === theme) && (!modes || modes === mode);
    });
    if (!applies) continue;
    for (const [, name, hex] of body.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/gi)) {
      colors[name] = hex.toLowerCase();
    }
  }
  return colors;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ['--c-canvas', '--c-rail', '--c-card-pure', '--c-well'];
const PAIRS = [
  ...SURFACES.flatMap((surface) => [
    ['--c-tertiary', surface],
    ['--c-muted', surface],
  ]),
  ['--c-primary-ink', '--c-card-pure'],
  ['--c-alert', '--c-card-pure'],
  ['--c-on-primary', '--c-primary-btn'],
  ...['food', 'groceries', 'transport', 'school', 'bills', 'care'].map((cat) => [
    '--c-tertiary',
    `--cat-${cat}`,
  ]),
];

describe.each(THEMES.map((t) => t.id))('%s', (theme) => {
  it.each(['light', 'dark'])('%s: text reaches 4.5:1 and nothing is pure black', (mode) => {
    const colors = palette(theme, mode);
    const low = PAIRS.map(([ink, surface]) => {
      expect(colors[ink], ink).toBeDefined();
      expect(colors[surface], surface).toBeDefined();
      return [`${ink} on ${surface}`, contrast(colors[ink], colors[surface])];
    }).filter(([, ratio]) => ratio < 4.5);
    expect(low).toEqual([]);
    expect(Object.values(colors)).not.toContain('#000000');
  });
});

it('the approved Phase 1 colors are in place', () => {
  expect(palette('blush-espresso', 'light')).toMatchObject({
    '--c-canvas': '#f6eaea',
    '--c-rail': '#f0dfe1',
    '--c-card': '#fffbfa',
    '--c-well': '#eddadc',
    '--c-primary-btn': '#523230',
    '--c-primary': '#c4687a',
    '--c-tertiary': '#2d1e20',
  });
  expect(palette('blush-espresso', 'dark')).toMatchObject({
    '--c-canvas': '#1b1416',
    '--c-rail': '#23191c',
    '--c-card': '#2a1f22',
    '--c-primary-btn': '#9e525f',
    '--c-primary': '#f0a8b4',
  });
});
