import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LearningView } from '../../../apps/web/src/views/learning/LearningView';

const render = (courses: unknown[]) => {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  qc.setQueryData(['learning-courses'], courses);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <LearningView />
    </QueryClientProvider>
  );
};

describe('empty Learning page (ADR-077)', () => {
  it('explains the page and offers one way to add a course', () => {
    const html = render([]);
    expect(html).toContain('Your first course goes here');
    expect(html.match(/Add a course<\/span>/g)).toHaveLength(1);
    expect(html).not.toContain('Show courses as');
  });

  it('drops the card once a course exists', () => {
    const html = render([
      { id: 'c1', title: 'Typography basics', platform: null, url: null, status: 'in_progress', targetDate: null, modules: [], minutesThisWeek: 0 },
    ]);
    expect(html).toContain('Typography basics');
    expect(html).not.toContain('Your first course goes here');
    expect(html).toContain('Show courses as');
  });
});
