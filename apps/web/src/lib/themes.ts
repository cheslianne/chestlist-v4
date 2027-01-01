import type { ThemeName } from '@chestlist/domain/types';

export interface StitchThemeMeta {
  id: ThemeName;
  label: string;
  shortLabel: string;
  canvas: string;
  card: string;
  primary: string;
  primaryBtn: string;
  secondary: string;
  tertiary: string;
}

export const DEFAULT_THEME: ThemeName = 'blush-espresso';

/**
 * The 4 launch themes, each with Warm Dark (ADR-049). Blush & Espresso is the default.
 * `sand-terracotta` stays a valid stored value (DB check constraint) but maps to Blush & Espresso.
 */
export const STITCH_THEMES: readonly StitchThemeMeta[] = [
  {
    id: 'blush-espresso',
    label: 'Blush & Espresso',
    shortLabel: 'Blush',
    canvas: '#F6EAEA',
    card: '#FFFBFA',
    primary: '#C4687A',
    primaryBtn: '#523230',
    secondary: '#487761',
    tertiary: '#2D1E20',
  },
  {
    id: 'pistachio-cream',
    label: 'Pistachio Cream',
    shortLabel: 'Pistachio',
    canvas: '#EBF3E4',
    card: '#FBFEF7',
    primary: '#6F9A52',
    primaryBtn: '#496936',
    secondary: '#B6583D',
    tertiary: '#22301A',
  },
  {
    id: 'honeybee-amber',
    label: 'Honeybee Amber',
    shortLabel: 'Honeybee',
    canvas: '#F7EFE3',
    card: '#FFFCF6',
    primary: '#CF7E2C',
    primaryBtn: '#9E5413',
    secondary: '#2B3D6E',
    tertiary: '#2B2016',
  },
  {
    id: 'sakura-blossom',
    label: 'Sakura Blossom',
    shortLabel: 'Sakura',
    canvas: '#F8E9EF',
    card: '#FFFAFC',
    primary: '#D4668A',
    primaryBtn: '#A33E5A',
    secondary: '#436C52',
    tertiary: '#321E27',
  },
] as const;

/**
 * Safely maps both new Stitch theme slugs and any legacy v3 slugs (`blush`, `sage`, `sky`, `lavender`)
 * so existing user profiles upgrade seamlessly with zero breakage.
 */
export function normalizeThemeName(raw: string | null | undefined): ThemeName {
  const key = (raw || '').trim().toLowerCase();
  switch (key) {
    case 'blush-espresso':
    case 'sand-terracotta':
    case 'sky':
    case 'sky breeze':
    case 'blush':
    case 'blush rose':
      return 'blush-espresso';
    case 'pistachio-cream':
    case 'sage':
    case 'sage garden':
      return 'pistachio-cream';
    case 'honeybee-amber':
      return 'honeybee-amber';
    case 'sakura-blossom':
    case 'lavender':
    case 'lavender fog':
      return 'sakura-blossom';
    default:
      return DEFAULT_THEME;
  }
}
