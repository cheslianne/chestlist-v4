import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DIARY_MOOD_STICKERS, MOOD_CONFIGS } from '@/api';
import { CategoryMedallion } from '@/components/ui/ClayMedallion';
import { CLAY_ICON_NAMES } from '@/components/ui/ClayIcon';
import { SPACE_CLAY_ICON } from '@/layout/VerticalSidebar';
import { MEMORY_STICKERS } from '@chestlist/domain/bookshelf';
import { EMOTIONS } from '@chestlist/domain/checkins';

/** useId and gradient ids differ per render, so compare the shapes only. */
const shapes = (name: string, icon: string) =>
  renderToStaticMarkup(<CategoryMedallion name={name} icon={icon} />).match(/ (d|cx|x)="[^"]+"/g);

describe('icons and stickers (ADR-087)', () => {
  it('gives every space its own icon', () => {
    const icons = Object.values(SPACE_CLAY_ICON);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('draws Groceries as a cart, but keeps an icon picked by hand', () => {
    expect(shapes('Groceries', '🍽️')).toEqual(shapes('Anything', '🛒'));
    expect(shapes('Groceries', '🍽️')).not.toEqual(shapes('Food', '🍽️'));
    expect(shapes('Groceries', '🎁')).toEqual(shapes('Gifts', '🎁'));
  });

  it('has a real sticker for every diary mood', () => {
    const known = EMOTIONS.map((e) => e.key as string);
    expect(Object.keys(DIARY_MOOD_STICKERS)).toEqual(Object.keys(MOOD_CONFIGS));
    for (const key of Object.values(DIARY_MOOD_STICKERS)) expect(known).toContain(key);
  });

  it('has a clay icon for every Bookshelf sticker', () => {
    for (const s of MEMORY_STICKERS) if (s.key) expect(CLAY_ICON_NAMES).toContain(s.icon);
  });
});
