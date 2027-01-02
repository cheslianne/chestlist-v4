// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getManilaDateString } from '@chestlist/domain/dates';

const saveCheckin = vi.hoisted(() => vi.fn());
vi.mock('@/services/checkins', () => ({ saveCheckin }));

import { MoodPicker } from '@/views/energy-cycle/MoodPicker';

describe('logging a mood from Mood & Patterns (ADR-086)', () => {
  const today = getManilaDateString();
  beforeEach(() => {
    saveCheckin.mockReset().mockResolvedValue({});
  });
  afterEach(cleanup);

  it('adds to the moods already logged, without finishing the night check-in', async () => {
    const onSaved = vi.fn().mockResolvedValue(undefined);
    render(<MoodPicker date={today} loggedLabels={['Happy']} onSaved={onSaved} />);
    expect(screen.getByRole('button', { name: 'Happy' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Tired' }));
    expect(saveCheckin).toHaveBeenCalledWith({
      date: today,
      part: 'edit',
      emotions: ['happy', 'tired'],
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('goes back to what is saved and says so when saving fails', async () => {
    saveCheckin.mockRejectedValue(new Error('Could not reach your check-in right now.'));
    const showToast = vi.fn();
    render(<MoodPicker date={today} loggedLabels={[]} onSaved={vi.fn()} showToast={showToast} />);
    fireEvent.click(screen.getByRole('button', { name: 'Happy' }));
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith('Could not reach your check-in right now.')
    );
    expect(screen.getByRole('button', { name: 'Happy' }).getAttribute('aria-pressed')).toBe(
      'false'
    );
  });

  it('stops at three moods and waits for days that have not come', () => {
    const { rerender } = render(
      <MoodPicker date={today} loggedLabels={['Happy', 'Tired', 'Bored']} onSaved={vi.fn()} />
    );
    expect((screen.getByRole('button', { name: 'Excited' }) as HTMLButtonElement).disabled).toBe(
      true
    );
    rerender(<MoodPicker date="2999-01-01" loggedLabels={[]} onSaved={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
