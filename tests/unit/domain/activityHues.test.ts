import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activityHue } from '@chestlist/domain/activityHues';
import { DEFAULT_ACTIVITY_CATEGORIES } from '@chestlist/domain/categories';

describe('activity colors (ADR-084)', () => {
  it('lets the chosen category win over the title', () => {
    expect(activityHue('Work', 'Cook breakfast')).toBe('denim');
    expect(activityHue('skincare')).toBe('peony');
  });

  it('reads the title when the category says nothing', () => {
    expect(activityHue('General', 'Cook Breakfast')).toBe('coral');
    expect(activityHue(null, 'Lunch')).toBe('coral');
    expect(activityHue('General', 'Nap')).toBe('orchid');
    expect(activityHue('General', 'Clean Dishes and Fix Upper Bookshelf')).toBe('cocoa');
    expect(activityHue('General', 'Edit December Dump')).toBe('stone');
  });

  it('reads the name of a custom category', () => {
    expect(activityHue('Gym', 'Leg day')).toBe('rose');
  });

  it('gives every default category except General its own color, defined in both modes', () => {
    const css = fs.readFileSync('packages/design-system/layers/themes.css', 'utf8');
    for (const { name } of DEFAULT_ACTIVITY_CATEGORIES) {
      const hue = activityHue(name);
      if (name !== 'General') expect(hue, name).not.toBe('stone');
      expect(css.split(`--hue-${hue}:`).length - 1, hue).toBe(2);
    }
  });
});
