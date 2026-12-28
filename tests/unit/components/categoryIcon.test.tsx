import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_CATEGORIES } from '../../../apps/web/src/api';
import { CategoryIcon } from '../../../apps/web/src/components/ui/CategoryIcon';

describe('CategoryIcon (ADR-076)', () => {
  it('draws every default category as clay, never as emoji', () => {
    for (const { icon } of Object.values(DEFAULT_CATEGORIES)) {
      const html = renderToStaticMarkup(<CategoryIcon icon={icon} />);
      expect(html, icon).toContain('<svg');
      expect(html, icon).not.toContain(icon);
    }
  });

  it('keeps an icon the person typed, and shows nothing without one', () => {
    expect(renderToStaticMarkup(<CategoryIcon icon="🪴" />)).toContain('🪴');
    expect(renderToStaticMarkup(<CategoryIcon icon="" />)).toBe('');
  });
});
