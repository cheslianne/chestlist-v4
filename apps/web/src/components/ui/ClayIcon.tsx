import * as React from 'react';
import { cn } from '../../lib/cn';

/**
 * Soft clay icon set (ADR-049). Rounded matte shapes, one top highlight, one contact shadow,
 * all tinted from the active theme so they follow the 4 themes and Warm Dark. Drawn by hand
 * as SVG so they look the same on every phone (unlike emoji).
 */

type Fill =
  'main' | 'light' | 'cream' | 'deep' | 'butter' | 'water' | 'leaf' | 'rose' | 'flame' | 'ink';

type Part =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; f: Fill; rot?: number }
  | { t: 'circle'; cx: number; cy: number; r: number; f: Fill }
  | { t: 'path'; d: string; f: Fill; rot?: number }
  | { t: 'line'; d: string; f: Fill; w?: number };

export type ClayTone = 'primary' | 'secondary' | 'water' | 'butter' | 'rose' | 'leaf';

const TONE: Record<ClayTone, string> = {
  primary: 'var(--c-primary)',
  secondary: 'var(--c-secondary)',
  water: 'var(--c-water)',
  butter: 'var(--c-sticky-border)',
  rose: 'var(--c-alert)',
  leaf: 'var(--sk-leaf)',
};

function fillColor(f: Fill, main: string): string {
  const soft = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, var(--sk-clay-base))`;
  switch (f) {
    case 'main':
      return soft(main, 66);
    case 'light':
      return soft(main, 30);
    case 'deep':
      return `color-mix(in srgb, ${main} 85%, var(--c-tertiary))`;
    case 'cream':
      return 'color-mix(in srgb, var(--c-card-pure) 92%, var(--c-sticky-bg))';
    case 'butter':
      return soft('var(--c-sticky-border)', 72);
    case 'water':
      return soft('var(--c-water)', 72);
    case 'leaf':
      return soft(TONE.leaf, 75);
    case 'rose':
      return soft('var(--c-alert)', 55);
    case 'flame':
      return soft('color-mix(in srgb, var(--c-alert) 45%, var(--c-sticky-border))', 85);
    case 'ink':
      return 'color-mix(in srgb, var(--c-tertiary) 70%, var(--c-card-pure))';
  }
}

const gear: Part[] = [
  ...Array.from({ length: 8 }, (_, i): Part => ({
    t: 'rect',
    x: 20,
    y: 5,
    w: 8,
    h: 10,
    r: 2.5,
    f: 'main',
    rot: i * 45,
  })),
  { t: 'circle', cx: 24, cy: 24, r: 14, f: 'main' },
  { t: 'circle', cx: 24, cy: 24, r: 5.5, f: 'cream' },
];

const sun: Part[] = [
  ...Array.from({ length: 8 }, (_, i): Part => ({
    t: 'rect',
    x: 22,
    y: 3,
    w: 4,
    h: 8,
    r: 2,
    f: 'butter',
    rot: i * 45,
  })),
  { t: 'circle', cx: 24, cy: 24, r: 11, f: 'butter' },
];

export const CLAY_ICONS = {
  calendar: [
    { t: 'rect', x: 6, y: 11, w: 36, h: 30, r: 8, f: 'cream' },
    { t: 'path', d: 'M6 19a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v3H6z', f: 'main' },
    { t: 'rect', x: 14, y: 6, w: 4.5, h: 10, r: 2.25, f: 'cream' },
    { t: 'rect', x: 29.5, y: 6, w: 4.5, h: 10, r: 2.25, f: 'cream' },
    { t: 'rect', x: 12, y: 26, w: 5, h: 4.5, r: 1.5, f: 'light' },
    { t: 'rect', x: 21.5, y: 26, w: 5, h: 4.5, r: 1.5, f: 'light' },
    { t: 'rect', x: 31, y: 26, w: 5, h: 4.5, r: 1.5, f: 'light' },
    { t: 'rect', x: 12, y: 33, w: 5, h: 4.5, r: 1.5, f: 'light' },
    { t: 'rect', x: 21.5, y: 33, w: 5, h: 4.5, r: 1.5, f: 'main' },
  ],
  check: [
    { t: 'circle', cx: 24, cy: 24, r: 17, f: 'main' },
    { t: 'line', d: 'M16 24.5l5.5 5.5L32 19', f: 'cream', w: 4.5 },
  ],
  bell: [
    { t: 'path', d: 'M24 8c-7 0-11 5-11 12v7l-3 5h28l-3-5v-7c0-7-4-12-11-12z', f: 'main' },
    { t: 'circle', cx: 24, cy: 36, r: 4, f: 'cream' },
    { t: 'circle', cx: 34, cy: 11, r: 5.5, f: 'rose' },
  ],
  folder: [
    {
      t: 'path',
      d: 'M6 14a4 4 0 0 1 4-4h9l4 4h15a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z',
      f: 'deep',
    },
    { t: 'rect', x: 11, y: 15, w: 26, h: 14, r: 2.5, f: 'cream' },
    {
      t: 'path',
      d: 'M6 22a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z',
      f: 'main',
    },
  ],
  note: [
    {
      t: 'path',
      d: 'M11 6h18l9 9v23a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z',
      f: 'cream',
    },
    { t: 'path', d: 'M29 6l9 9h-6a3 3 0 0 1-3-3z', f: 'main' },
    { t: 'rect', x: 13, y: 21, w: 18, h: 3, r: 1.5, f: 'light' },
    { t: 'rect', x: 13, y: 27, w: 18, h: 3, r: 1.5, f: 'light' },
    { t: 'rect', x: 13, y: 33, w: 11, h: 3, r: 1.5, f: 'light' },
  ],
  chart: [
    { t: 'rect', x: 8, y: 22, w: 8, h: 16, r: 2.5, f: 'light' },
    { t: 'rect', x: 20, y: 9, w: 8, h: 29, r: 2.5, f: 'main' },
    { t: 'rect', x: 32, y: 17, w: 8, h: 21, r: 2.5, f: 'leaf' },
    { t: 'rect', x: 5, y: 38, w: 38, h: 4, r: 2, f: 'cream' },
  ],
  trophy: [
    { t: 'line', d: 'M13 12H8c0 8 3 11 8 12M35 12h5c0 8-3 11-8 12', f: 'butter', w: 4 },
    { t: 'path', d: 'M13 6h22v13a11 11 0 0 1-22 0z', f: 'butter' },
    { t: 'rect', x: 21, y: 28, w: 6, h: 9, r: 2, f: 'flame' },
    { t: 'rect', x: 14, y: 36, w: 20, h: 7, r: 3, f: 'main' },
  ],
  sprout: [
    { t: 'line', d: 'M24 30V18', f: 'leaf', w: 4 },
    { t: 'path', d: 'M23 20C12 21 8 15 8 7c10 0 16 4 15 13z', f: 'leaf' },
    { t: 'path', d: 'M25 17c0-8 6-11 15-10 0 8-6 12-15 10z', f: 'leaf' },
    { t: 'path', d: 'M12 29h24l-3 13a3 3 0 0 1-3 2H18a3 3 0 0 1-3-2z', f: 'main' },
    { t: 'rect', x: 10, y: 26, w: 28, h: 7, r: 3, f: 'light' },
  ],
  cap: [
    { t: 'path', d: 'M12 22v11c0 5 24 5 24 0V22z', f: 'main' },
    { t: 'path', d: 'M24 8L4 18.5 24 29l20-10.5z', f: 'deep' },
    { t: 'line', d: 'M40 20v11', f: 'butter', w: 3 },
    { t: 'circle', cx: 40, cy: 33, r: 3.5, f: 'butter' },
  ],
  letter: [
    { t: 'rect', x: 5, y: 11, w: 38, h: 28, r: 5, f: 'cream' },
    { t: 'path', d: 'M6 14a4 4 0 0 1 3-3h30a4 4 0 0 1 3 3L26 27a3 3 0 0 1-4 0z', f: 'light' },
    { t: 'circle', cx: 24, cy: 27, r: 6, f: 'main' },
  ],
  frame: [
    { t: 'rect', x: 5, y: 8, w: 38, h: 33, r: 5, f: 'butter' },
    { t: 'rect', x: 10, y: 13, w: 28, h: 23, r: 2, f: 'water' },
    { t: 'path', d: 'M10 36V30l8-9 8 9 4-4 8 8v2z', f: 'leaf' },
    { t: 'circle', cx: 31, cy: 19, r: 3, f: 'cream' },
  ],
  album: [
    { t: 'rect', x: 8, y: 6, w: 33, h: 36, r: 5, f: 'main' },
    { t: 'rect', x: 8, y: 6, w: 8, h: 36, r: 4, f: 'deep' },
    { t: 'rect', x: 20, y: 14, w: 16, h: 18, r: 2, f: 'cream' },
    {
      t: 'path',
      d: 'M28 28c-4-3-5-5-5-7a2.6 2.6 0 0 1 5-1 2.6 2.6 0 0 1 5 1c0 2-1 4-5 7z',
      f: 'rose',
    },
  ],
  pin: [
    { t: 'line', d: 'M24 28v15', f: 'ink', w: 3 },
    { t: 'path', d: 'M17 14h14l2 10H15z', f: 'main' },
    { t: 'rect', x: 11, y: 23, w: 26, h: 7, r: 3.5, f: 'deep' },
    { t: 'rect', x: 14, y: 6, w: 20, h: 9, r: 4, f: 'main' },
  ],
  medal: [
    { t: 'path', d: 'M12 4h9l6 16h-8z', f: 'main' },
    { t: 'path', d: 'M36 4h-9l-6 16h8z', f: 'deep' },
    { t: 'circle', cx: 24, cy: 30, r: 13, f: 'butter' },
    { t: 'circle', cx: 24, cy: 30, r: 7.5, f: 'cream' },
  ],
  flower: [
    ...Array.from({ length: 5 }, (_, i): Part => ({
      t: 'rect',
      x: 17,
      y: 4,
      w: 14,
      h: 18,
      r: 7,
      f: 'rose',
      rot: i * 72,
    })),
    { t: 'circle', cx: 24, cy: 24, r: 5.5, f: 'butter' },
  ],
  clock: [
    { t: 'circle', cx: 12, cy: 11, r: 6, f: 'deep' },
    { t: 'circle', cx: 36, cy: 11, r: 6, f: 'deep' },
    { t: 'circle', cx: 24, cy: 26, r: 17, f: 'main' },
    { t: 'circle', cx: 24, cy: 26, r: 12, f: 'cream' },
    { t: 'line', d: 'M24 19v7l5 3', f: 'ink', w: 2.6 },
  ],
  bolt: [{ t: 'path', d: 'M27 4L10 27h11l-3 17 20-25H26z', f: 'butter' }],
  shoe: [
    { t: 'path', d: 'M6 14c5 4 10 3 13 0l11 11c6 1 12 2 12 9H6z', f: 'main' },
    { t: 'rect', x: 5, y: 32, w: 38, h: 7, r: 3.5, f: 'cream' },
    { t: 'line', d: 'M22 23l4-3M26 27l4-3', f: 'cream', w: 2.4 },
  ],
  gear,
  lock: [
    { t: 'line', d: 'M16 22v-6a8 8 0 0 1 16 0v6', f: 'light', w: 5 },
    { t: 'rect', x: 10, y: 20, w: 28, h: 22, r: 7, f: 'main' },
    { t: 'circle', cx: 24, cy: 29, r: 3.5, f: 'deep' },
    { t: 'rect', x: 22.5, y: 30, w: 3, h: 6, r: 1.5, f: 'deep' },
  ],
  wallet: [
    { t: 'rect', x: 9, y: 9, w: 26, h: 14, r: 3, f: 'cream' },
    { t: 'rect', x: 5, y: 14, w: 38, h: 26, r: 8, f: 'main' },
    { t: 'path', d: 'M30 22h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H30a6 6 0 0 1 0-12z', f: 'light' },
    { t: 'circle', cx: 31, cy: 28, r: 2.5, f: 'cream' },
  ],
  coin: [
    { t: 'circle', cx: 24, cy: 24, r: 17, f: 'butter' },
    { t: 'circle', cx: 24, cy: 24, r: 12, f: 'cream' },
    { t: 'circle', cx: 24, cy: 24, r: 10, f: 'butter' },
  ],
  jar: [
    { t: 'rect', x: 13, y: 7, w: 22, h: 7, r: 3, f: 'main' },
    {
      t: 'path',
      d: 'M14 14h20c3 3 5 6 5 11v11a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6V25c0-5 2-8 5-11z',
      f: 'light',
    },
    { t: 'circle', cx: 18, cy: 35, r: 4, f: 'butter' },
    { t: 'circle', cx: 27, cy: 36, r: 4, f: 'butter' },
    { t: 'circle', cx: 23, cy: 29, r: 4, f: 'butter' },
    { t: 'rect', x: 20, y: 9.5, w: 8, h: 2, r: 1, f: 'deep' },
  ],
  receipt: [
    { t: 'path', d: 'M10 6h28v36l-4.7-3-4.6 3-4.7-3-4.7 3-4.6-3-4.7 3z', f: 'cream' },
    { t: 'rect', x: 15, y: 13, w: 18, h: 3, r: 1.5, f: 'light' },
    { t: 'rect', x: 15, y: 20, w: 18, h: 3, r: 1.5, f: 'light' },
    { t: 'rect', x: 15, y: 27, w: 11, h: 3, r: 1.5, f: 'main' },
  ],
  cart: [
    { t: 'line', d: 'M5 9h6l4 22h22', f: 'deep', w: 3.5 },
    { t: 'path', d: 'M13 14h28l-3.5 12a4 4 0 0 1-3.8 3H17z', f: 'main' },
    { t: 'circle', cx: 18, cy: 38, r: 3.5, f: 'ink' },
    { t: 'circle', cx: 34, cy: 38, r: 3.5, f: 'ink' },
  ],
  bowl: [
    { t: 'line', d: 'M18 6c-2 3 2 4 0 7M26 5c-2 3 2 4 0 7', f: 'light', w: 2.5 },
    { t: 'path', d: 'M10 22c0-5 6-8 14-8s14 3 14 8z', f: 'cream' },
    { t: 'path', d: 'M5 22h38c0 10-8 18-19 18S5 32 5 22z', f: 'main' },
  ],
  book: [
    { t: 'rect', x: 9, y: 6, w: 30, h: 36, r: 5, f: 'main' },
    { t: 'rect', x: 13, y: 10, w: 24, h: 30, r: 3, f: 'cream' },
    { t: 'rect', x: 9, y: 6, w: 8, h: 36, r: 4, f: 'deep' },
    { t: 'rect', x: 21, y: 16, w: 12, h: 3, r: 1.5, f: 'light' },
  ],
  /** Three spines on a ledge: the Library space. `album` is Keepsakes and `book` is one book. */
  library: [
    { t: 'rect', x: 7, y: 11, w: 10, h: 28, r: 2.5, f: 'water' },
    { t: 'rect', x: 7, y: 17, w: 10, h: 3, f: 'cream' },
    { t: 'rect', x: 18, y: 6, w: 10, h: 33, r: 2.5, f: 'leaf' },
    { t: 'rect', x: 18, y: 12, w: 10, h: 3, f: 'cream' },
    { t: 'path', d: 'M29.5 13.5l8.5-3 6 27-8.5 2z', f: 'butter' },
    { t: 'rect', x: 3, y: 38, w: 42, h: 5, r: 2.5, f: 'deep' },
  ],
  sparkle: [
    {
      t: 'path',
      d: 'M21 8c1.6 10 4.4 13 14 15-9.6 2-12.4 5-14 15-1.6-10-4.4-13-14-15 9.6-2 12.4-5 14-15z',
      f: 'butter',
    },
    {
      t: 'path',
      d: 'M37 5c.8 4.5 2 6 6 7-4 1-5.2 2.5-6 7-.8-4.5-2-6-6-7 4-1 5.2-2.5 6-7z',
      f: 'rose',
    },
  ],
  camera: [
    { t: 'rect', x: 16, y: 8, w: 16, h: 9, r: 3, f: 'deep' },
    { t: 'rect', x: 4, y: 13, w: 40, h: 28, r: 6, f: 'main' },
    { t: 'circle', cx: 24, cy: 27, r: 10, f: 'cream' },
    { t: 'circle', cx: 24, cy: 27, r: 6, f: 'water' },
    { t: 'circle', cx: 38, cy: 18.5, r: 2, f: 'butter' },
  ],
  drop: [{ t: 'path', d: 'M24 5c6 9 14 16 14 24a14 14 0 0 1-28 0c0-8 8-15 14-24z', f: 'water' }],
  dumbbell: [
    { t: 'rect', x: 14, y: 21.5, w: 20, h: 5, r: 2.5, f: 'cream' },
    { t: 'rect', x: 6, y: 13, w: 8, h: 22, r: 3.5, f: 'main' },
    { t: 'rect', x: 34, y: 13, w: 8, h: 22, r: 3.5, f: 'main' },
    { t: 'rect', x: 2, y: 18, w: 5, h: 12, r: 2.5, f: 'deep' },
    { t: 'rect', x: 41, y: 18, w: 5, h: 12, r: 2.5, f: 'deep' },
  ],
  moon: [{ t: 'path', d: 'M30 6a17 17 0 1 0 12 26A15 15 0 0 1 30 6z', f: 'butter' }],
  sun,
  heart: [
    {
      t: 'path',
      d: 'M24 41C13 33 6 26 6 18a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 8-7 15-18 23z',
      f: 'rose',
    },
  ],
  star: [
    {
      t: 'path',
      d: 'M24 5.5l5.4 11 12.1 1.8-8.8 8.5 2.1 12-10.8-5.7-10.8 5.7 2.1-12-8.8-8.5 12.1-1.8z',
      f: 'butter',
    },
  ],
  flame: [
    {
      t: 'path',
      d: 'M24 4c3 8 13 12 13 23a13 13 0 0 1-26 0c0-6 3-9 6-12 0 4 2 6 4 6-1-6 0-12 3-17z',
      f: 'flame',
    },
    { t: 'path', d: 'M24 25c3 3 6 5 6 9a6 6 0 0 1-12 0c0-4 3-6 6-9z', f: 'butter' },
  ],
  leaf: [
    { t: 'path', d: 'M8 40C7 22 18 8 41 7c1 21-12 34-33 33z', f: 'leaf' },
    { t: 'line', d: 'M11 37c8-8 15-15 22-22', f: 'cream', w: 2.5 },
  ],
  cup: [
    { t: 'line', d: 'M35 20h2a5 5 0 0 1 0 10h-3', f: 'light', w: 4 },
    { t: 'path', d: 'M8 15h28v14a11 11 0 0 1-11 11h-6A11 11 0 0 1 8 29z', f: 'cream' },
    { t: 'rect', x: 10, y: 15, w: 24, h: 5, r: 2.5, f: 'deep' },
    { t: 'line', d: 'M18 5c-2 3 2 4 0 7M26 5c-2 3 2 4 0 7', f: 'light', w: 2.5 },
  ],
  home: [
    { t: 'rect', x: 10, y: 20, w: 28, h: 21, r: 4, f: 'cream' },
    {
      t: 'path',
      d: 'M5 22L22 8a3 3 0 0 1 4 0l17 14a2 2 0 0 1-1.3 3.5H6.3A2 2 0 0 1 5 22z',
      f: 'main',
    },
    { t: 'rect', x: 20, y: 29, w: 8, h: 12, r: 3, f: 'light' },
  ],
  bus: [
    { t: 'rect', x: 7, y: 6, w: 34, h: 32, r: 8, f: 'main' },
    { t: 'rect', x: 11, y: 11, w: 26, h: 12, r: 3, f: 'cream' },
    { t: 'circle', cx: 14, cy: 31, r: 2.5, f: 'butter' },
    { t: 'circle', cx: 34, cy: 31, r: 2.5, f: 'butter' },
    { t: 'rect', x: 10, y: 37, w: 7, h: 6, r: 2.5, f: 'ink' },
    { t: 'rect', x: 31, y: 37, w: 7, h: 6, r: 2.5, f: 'ink' },
  ],
  cloud: [
    {
      t: 'path',
      d: 'M14 38a9 9 0 0 1-1-18 12 12 0 0 1 23-2 10 10 0 0 1-1 20z',
      f: 'water',
    },
  ],
  gift: [
    { t: 'rect', x: 8, y: 20, w: 32, h: 21, r: 5, f: 'main' },
    { t: 'rect', x: 6, y: 14, w: 36, h: 9, r: 4, f: 'deep' },
    { t: 'rect', x: 21.5, y: 14, w: 5, h: 27, r: 1, f: 'butter' },
    { t: 'path', d: 'M24 14c-3-6-11-7-11-2s8 2 11 2zM24 14c3-6 11-7 11-2s-8 2-11 2z', f: 'butter' },
  ],
  shirt: [
    {
      t: 'path',
      d: 'M17 7l-11 6 4 8 4-2v20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V19l4 2 4-8-11-6c-1 3-4 5-7 5s-6-2-7-5z',
      f: 'main',
    },
  ],
  pencil: [
    { t: 'path', d: 'M9 39l2-9L32 9a4 4 0 0 1 6 6L17 36z', f: 'butter' },
    { t: 'path', d: 'M9 39l2-9 6 6z', f: 'cream' },
    { t: 'path', d: 'M29 12l6 6 3-3a4 4 0 0 0-6-6z', f: 'rose' },
  ],
  paw: [
    { t: 'circle', cx: 11, cy: 22, r: 4.5, f: 'main' },
    { t: 'circle', cx: 19, cy: 12, r: 5, f: 'main' },
    { t: 'circle', cx: 30, cy: 12, r: 5, f: 'main' },
    { t: 'circle', cx: 38, cy: 22, r: 4.5, f: 'main' },
    {
      t: 'path',
      d: 'M24.5 21c6 0 12 8 12 14 0 5-4 7-7 6-2-.6-3-1-5-1s-3 .4-5 1c-3 1-7-1-7-6 0-6 6-14 12-14z',
      f: 'deep',
    },
  ],
  party: [
    { t: 'path', d: 'M6 42L16 17l15 15z', f: 'main' },
    { t: 'path', d: 'M10.5 31L13 24.5l10.5 10.5-6 2.5z', f: 'butter' },
    { t: 'line', d: 'M25 21c4-3 2-8 6-11M29 26c4-1 7 1 11-2', f: 'rose', w: 3 },
    { t: 'circle', cx: 21, cy: 9, r: 2.5, f: 'water' },
    { t: 'circle', cx: 40, cy: 13, r: 3, f: 'butter' },
    { t: 'circle', cx: 40, cy: 34, r: 2.5, f: 'leaf' },
  ],
  film: [
    { t: 'rect', x: 6, y: 18, w: 36, h: 24, r: 5, f: 'main' },
    { t: 'path', d: 'M6 16L38 5a3 3 0 0 1 4 2l1 4L8 22z', f: 'deep' },
    { t: 'path', d: 'M14 13.3l6-2-1 6.9-6 2zM27 8.8l6-2-1 6.9-6 2z', f: 'cream' },
    { t: 'path', d: 'M21 25l9 5-9 5z', f: 'cream' },
  ],
  lipstick: [
    { t: 'path', d: 'M18 22V11c0-3 6-7 12-7v18z', f: 'rose' },
    { t: 'rect', x: 16, y: 19, w: 16, h: 8, r: 2, f: 'butter' },
    { t: 'rect', x: 13, y: 25, w: 22, h: 18, r: 4, f: 'main' },
  ],
  pill: [
    { t: 'rect', x: 5, y: 15, w: 38, h: 18, r: 9, f: 'cream', rot: -40 },
    { t: 'path', d: 'M24 33H14a9 9 0 0 1 0-18h10z', f: 'rose', rot: -40 },
  ],
  bulb: [
    {
      t: 'path',
      d: 'M24 4a14 14 0 0 1 8 25.5c-1.5 1.2-2 2.5-2 4.5H18c0-2-.5-3.3-2-4.5A14 14 0 0 1 24 4z',
      f: 'butter',
    },
    { t: 'rect', x: 18, y: 33, w: 12, h: 5, r: 2, f: 'main' },
    { t: 'rect', x: 20, y: 38, w: 8, h: 4, r: 2, f: 'ink' },
  ],
  box: [
    { t: 'rect', x: 7, y: 17, w: 34, h: 25, r: 4, f: 'main' },
    { t: 'path', d: 'M7 19l5-10a3 3 0 0 1 3-2h18a3 3 0 0 1 3 2l5 10z', f: 'light' },
    { t: 'rect', x: 20, y: 7, w: 8, h: 18, r: 1.5, f: 'butter' },
  ],
  bag: [
    { t: 'line', d: 'M17 18v-4a7 7 0 0 1 14 0v4', f: 'deep', w: 3.5 },
    { t: 'path', d: 'M10 16h28l3 23a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z', f: 'main' },
    { t: 'circle', cx: 17, cy: 22, r: 1.8, f: 'cream' },
    { t: 'circle', cx: 31, cy: 22, r: 1.8, f: 'cream' },
  ],
  gamepad: [
    {
      t: 'path',
      d: 'M14 13h20c7 0 10 9 11 18 .5 6-5 8-8 4l-4-5H15l-4 5c-3 4-8.5 2-8-4 1-9 4-18 11-18z',
      f: 'main',
    },
    { t: 'rect', x: 11, y: 20, w: 10, h: 3.5, r: 1.5, f: 'cream' },
    { t: 'rect', x: 14.2, y: 16.8, w: 3.5, h: 10, r: 1.5, f: 'cream' },
    { t: 'circle', cx: 31, cy: 23, r: 2.4, f: 'butter' },
    { t: 'circle', cx: 36, cy: 19, r: 2.4, f: 'rose' },
  ],
  plane: [
    {
      t: 'path',
      d: 'M43 6c2 2 0 6-3 9l-6 6 4 18-4 3-8-14-8 7 1 6-3 2-4-8-8-4 2-3 6 1 7-8L5 13l3-4 18 4 6-6c3-3 9-3 11-1z',
      f: 'water',
    },
  ],
  music: [
    { t: 'path', d: 'M17 10l22-5v7l-22 5z', f: 'main' },
    { t: 'line', d: 'M18.5 12v23M37.5 8v22', f: 'main', w: 3.5 },
    { t: 'circle', cx: 13.5, cy: 36, r: 6, f: 'deep' },
    { t: 'circle', cx: 32.5, cy: 31, r: 6, f: 'deep' },
  ],
  tag: [
    {
      t: 'path',
      d: 'M6 9a3 3 0 0 1 3-3h14l19 19a4 4 0 0 1 0 5L30 42a4 4 0 0 1-5 0L6 23z',
      f: 'main',
    },
    { t: 'circle', cx: 15, cy: 15, r: 3.5, f: 'cream' },
  ],
} satisfies Record<string, Part[]>;

export type ClayIconName = keyof typeof CLAY_ICONS;
export const CLAY_ICON_NAMES = Object.keys(CLAY_ICONS) as ClayIconName[];

export interface ClayIconProps {
  name: ClayIconName;
  tone?: ClayTone;
  size?: number;
  /** When set, the icon is announced; otherwise it is decorative. */
  label?: string;
  className?: string;
}

export const ClayIcon: React.FC<ClayIconProps> = ({
  name,
  tone = 'primary',
  size = 32,
  label,
  className,
}) => {
  const main = TONE[tone];
  const uid = React.useId().replace(/:/g, '');
  const parts = CLAY_ICONS[name] as readonly Part[];
  const used = Array.from(new Set(parts.map((p) => p.f)));

  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={cn('shrink-0 overflow-visible', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        {used.map((f) => {
          const c = fillColor(f, main);
          return (
            // Puffy clay: soft highlight up-left, body colour, slightly deeper rim.
            <radialGradient key={f} id={`${uid}${f}`} cx="0.36" cy="0.26" r="0.9" fx="0.3" fy="0.2">
              <stop
                offset="0"
                style={{ stopColor: `color-mix(in srgb, ${c} 50%, var(--sk-light))` }}
              />
              <stop offset="0.5" style={{ stopColor: c }} />
              <stop
                offset="1"
                style={{ stopColor: `color-mix(in srgb, ${c} 80%, var(--c-tertiary))` }}
              />
            </radialGradient>
          );
        })}
        <filter id={`${uid}s`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
      </defs>
      <ellipse cx="25" cy="45" rx="15" ry="2.6" fill="var(--c-shadow)" filter={`url(#${uid}s)`} />
      {parts.map((p, i) => {
        const fill = `url(#${uid}${p.f})`;
        const edge =
          p.f === 'cream' && p.t !== 'line'
            ? { stroke: 'var(--c-border-strong)', strokeWidth: 1 }
            : {};
        switch (p.t) {
          case 'rect':
            return (
              <rect
                key={i}
                x={p.x}
                y={p.y}
                width={p.w}
                height={p.h}
                rx={p.r ?? 0}
                fill={fill}
                transform={p.rot ? `rotate(${p.rot} 24 24)` : undefined}
                {...edge}
              />
            );
          case 'circle':
            return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={fill} {...edge} />;
          case 'path':
            return (
              <path
                key={i}
                d={p.d}
                fill={fill}
                transform={p.rot ? `rotate(${p.rot} 24 24)` : undefined}
                {...edge}
              />
            );
          case 'line':
            return (
              <path
                key={i}
                d={p.d}
                fill="none"
                stroke={fillColor(p.f, main)}
                strokeWidth={p.w ?? 3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
        }
      })}
    </svg>
  );
};
