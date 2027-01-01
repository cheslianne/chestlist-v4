// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DayTaskList } from '@/views/planner/DayTaskList';
import type { PlannerTask } from '@chestlist/domain/types';

const task = (id: string, priority: PlannerTask['priority']) =>
  ({
    id,
    title: id,
    category: 'General',
    priority,
    status: 'not_started',
    isTopThree: false,
    sortOrder: 0,
    scheduledDate: '2027-01-02',
  }) as PlannerTask;

function setup(canArrange = true) {
  const onArrange = vi.fn(async () => {});
  const noop = () => {};
  render(
    <DayTaskList
      label="Tasks"
      tasks={[task('Essay', 'high'), task('Laundry', 'medium')]}
      topThree={[]}
      canArrange={canArrange}
      onArrange={onArrange}
      rowProps={{
        onToggleDone: noop,
        onToggleStar: noop,
        onSave: async () => true,
        onDelete: noop,
        categories: [],
      }}
    />
  );
  return onArrange;
}

describe('arranging the day’s tasks', () => {
  it('moves a task up with a button and gives it the new priority', async () => {
    const onArrange = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Arrange' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move up: Laundry' }));
    await waitFor(() =>
      expect(onArrange).toHaveBeenCalledWith([
        { id: 'Laundry', sortOrder: 1, priority: 'high' },
        { id: 'Essay', sortOrder: 2 },
      ])
    );
  });

  it('does nothing at the ends of the list', () => {
    const onArrange = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Arrange' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move up: Essay' }));
    expect(onArrange).not.toHaveBeenCalled();
  });

  it('hides arranging while a filter is on', () => {
    setup(false);
    expect(screen.queryByRole('button', { name: 'Arrange' })).toBeNull();
  });
});
