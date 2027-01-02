import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DailyEnergyLog } from '@chestlist/domain/types';
import { RecentMoodNotes, SavedMoodNote } from '@/views/energy-cycle/MoodNotes';

const log = (logDate: string, moodReflection: string) =>
  ({ logDate, moodReflection, weather: 'Cloudy' }) as DailyEnergyLog;

describe('mood notes', () => {
  it('shows a saved note as text with Edit, not in an input', () => {
    const html = renderToStaticMarkup(
      <SavedMoodNote log={log('2027-01-02', 'kinda yearning')} onEdit={() => {}} />
    );
    expect(html).toContain('kinda yearning');
    expect(html).toContain('Cloudy');
    expect(html).toContain('Edit');
    expect(html).not.toContain('<textarea');
  });

  it('lists notes newest first and skips days without one', () => {
    const html = renderToStaticMarkup(
      <RecentMoodNotes
        logs={[log('2026-12-30', 'older'), log('2026-12-31', ' '), log('2027-01-02', 'newer')]}
      />
    );
    expect(html.indexOf('newer')).toBeLessThan(html.indexOf('older'));
    expect(html.match(/<li/g)).toHaveLength(2);
  });

  it('offers the rest when there are more than three', () => {
    const logs = ['01', '02', '03', '04'].map((d) => log(`2027-01-${d}`, `note ${d}`));
    const html = renderToStaticMarkup(<RecentMoodNotes logs={logs} />);
    expect(html).toContain('Show all 4');
    expect(html).not.toContain('note 01');
  });
});
