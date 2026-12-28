import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhoneFold } from '../../../apps/web/src/components/ui/PhoneFold';

describe('PhoneFold (ADR-075)', () => {
  it('hides its content on phones only, and keeps it mounted', () => {
    const html = renderToStaticMarkup(
      <PhoneFold label="Add a goal">
        <input aria-label="Goal title" />
      </PhoneFold>
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('max-sm:hidden');
    expect(html).toContain('aria-label="Goal title"');
  });

  it('shows its content and offers Close when opened from outside', () => {
    const html = renderToStaticMarkup(
      <PhoneFold label="Add a goal" open>
        <p>form</p>
      </PhoneFold>
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).not.toContain('max-sm:hidden');
    expect(html).toContain('Close');
  });
});
