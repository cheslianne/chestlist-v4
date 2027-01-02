/** The 4 themes (ADR-049). Swatch colors only; every other color lives in themes.css. */
export const THEMES = [
  {
    id: 'blush-espresso',
    label: 'Blush & Espresso',
    canvas: '#F6EAEA',
    primary: '#C4687A',
    key: '#523230',
    accent: '#487761',
  },
  {
    id: 'pistachio-cream',
    label: 'Pistachio Cream',
    canvas: '#EBF3E4',
    primary: '#6F9A52',
    key: '#496936',
    accent: '#B6583D',
  },
  {
    id: 'honeybee-amber',
    label: 'Honeybee Amber',
    canvas: '#F7EFE3',
    primary: '#CF7E2C',
    key: '#9E5413',
    accent: '#2B3D6E',
  },
  {
    id: 'sakura-blossom',
    label: 'Sakura Blossom',
    canvas: '#F8E9EF',
    primary: '#D4668A',
    key: '#A33E5A',
    accent: '#436C52',
  },
];

export const DEFAULT_THEME = 'blush-espresso';

/** Saved names from v3, and the retired Sand & Terracotta. */
const OLD_NAMES = { sage: 'pistachio-cream', lavender: 'sakura-blossom' };

export function normalizeTheme(raw) {
  const key = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (THEMES.some((t) => t.id === key)) return key;
  return OLD_NAMES[key.split(' ')[0]] ?? DEFAULT_THEME;
}
