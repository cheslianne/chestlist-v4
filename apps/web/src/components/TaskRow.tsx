import React, { useState } from 'react';
import { CalendarClock, Check, Pencil, Star } from 'lucide-react';
import { PRIORITY_META } from '@chestlist/domain/planner';
import { taskDay } from '@chestlist/domain/taskList';
import type { ActivityCategory } from '@chestlist/domain/categories';
import { CategoryPicker } from './CategoryPicker';
import type { PlannerTask, TaskPriority } from '@chestlist/domain/types';
import { EnamelStamp, StitchButton } from './ui';
import { cn } from '../lib/cn';
import { ConfirmDeleteButton } from './ui/ConfirmDeleteButton';

export type TaskPatch = Partial<
  Pick<
    PlannerTask,
    'title' | 'priority' | 'estimatedMinutes' | 'category' | 'scheduledDate' | 'dueDate'
  >
>;

interface TaskRowProps {
  task: PlannerTask;
  onToggleDone: (task: PlannerTask) => void;
  onToggleStar: (task: PlannerTask) => void;
  onSave: (task: PlannerTask, patch: TaskPatch) => Promise<boolean>;
  onDelete: (task: PlannerTask) => void;
  /** Inside an arrangeable list the list item is drawn by the list, so this is only its content. */
  bare?: boolean;
  /** Shown in place of star, edit and delete while arranging. */
  moveButtons?: React.ReactNode;
  /** Its place in the Top 3, written in the margin. */
  topNumber?: number;
  /** Overdue list: "Dec 15 · 1 day ago". */
  overdueText?: string;
  /** Overdue list: one tap moves the task to today. */
  onMoveToToday?: (task: PlannerTask) => void;
  /** Shared category list (ADR-048). */
  categories: ActivityCategory[];
  onCategoryCreated?: () => void;
}

/** One task written on a line of the page (ADR-046, ADR-081): checkbox, Top 3 number, inline edit. */
export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  onToggleDone,
  onToggleStar,
  onSave,
  onDelete,
  bare,
  moveButtons,
  topNumber,
  overdueText,
  onMoveToToday,
  categories,
  onCategoryCreated,
}) => {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [estimate, setEstimate] = useState(String(task.estimatedMinutes ?? ''));
  const [category, setCategory] = useState(task.category || 'General');
  const [day, setDay] = useState(taskDay(task) ?? '');

  const done = task.status === 'done';
  const Root = bare ? 'div' : 'li';
  const pMeta = PRIORITY_META[task.priority];

  const startEdit = () => {
    setTitle(task.title);
    setPriority(task.priority);
    setEstimate(String(task.estimatedMinutes ?? ''));
    setCategory(task.category || 'General');
    setDay(taskDay(task) ?? '');
    setEditing(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const minutes = Number(estimate);
    const ok = await onSave(task, {
      title: trimmed,
      priority,
      category,
      estimatedMinutes: estimate.trim() ? Math.max(5, Math.min(360, minutes || 30)) : null,
      scheduledDate: day || null,
      dueDate: day || null,
    });
    setSaving(false);
    if (ok) setEditing(false);
  };

  if (editing) {
    return (
      <Root className={cn('min-w-0 flex-1 bg-[var(--c-soft)]/60 px-3 py-3.5', !bare && 'at-rule')}>
        <form onSubmit={(e) => void save(e)} className="space-y-2">
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Edit task title"
            maxLength={220}
            className="w-full chest-input min-h-11 px-3.5 py-2 text-[15px] font-semibold"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Edit task priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="chest-input px-2.5 min-h-[42px] pointer-coarse:min-h-11 py-1.5 text-[13px]"
            >
              <option value="very_high">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <CategoryPicker
              label="Edit task category"
              value={category}
              onChange={(v) => setCategory(v ?? 'General')}
              categories={categories}
              onCreated={onCategoryCreated}
            />
            <input
              type="number"
              min={5}
              max={360}
              value={estimate}
              onChange={(e) => setEstimate(e.target.value)}
              aria-label="Edit estimated minutes"
              placeholder="min"
              className="w-20 chest-input px-2.5 min-h-[42px] pointer-coarse:min-h-11 py-1.5 text-[13px] tabular-numbers"
            />
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              aria-label="Edit task date"
              className="chest-input px-2.5 min-h-[42px] pointer-coarse:min-h-11 py-1.5 text-[13px] tabular-numbers"
            />
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="sm:hidden">
                <ConfirmDeleteButton
                  itemLabel={`task: ${task.title}`}
                  onConfirm={() => onDelete(task)}
                />
              </span>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="pointer-coarse:min-h-11 px-2.5 py-1.5 rounded-[9px] text-xs font-medium text-[var(--c-muted)] hover:bg-[var(--c-soft)] cursor-pointer"
              >
                Cancel
              </button>
              <StitchButton type="submit" size="sm" disabled={saving || !title.trim()}>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Saving…' : 'Save'}</span>
              </StitchButton>
            </div>
          </div>
        </form>
      </Root>
    );
  }

  const details = [
    task.priority === 'very_high' || task.priority === 'high' ? pMeta.shortLabel : null,
    task.category,
    task.estimatedMinutes ? `${task.estimatedMinutes} min` : null,
    overdueText?.replace(' · ', ', '),
  ].filter(Boolean);

  return (
    <Root className={cn('flex min-w-0 flex-1 items-center gap-x-2 py-1.5', !bare && 'at-rule')}>
      <EnamelStamp
        checked={done}
        onCheckedChange={() => onToggleDone(task)}
        label={`${done ? 'Mark not done' : 'Mark done'}: ${task.title}`}
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-[15px] font-medium leading-snug [overflow-wrap:anywhere]',
            done ? 'line-through text-[var(--c-muted)]' : 'text-[var(--c-tertiary)]'
          )}
        >
          {task.title}
        </p>
        {details.length > 0 && (
          <p className="mt-0.5 text-[13px] text-[var(--c-muted)] tabular">{details.join(', ')}</p>
        )}
        {onMoveToToday && !done && (
          <button
            type="button"
            onClick={() => onMoveToToday(task)}
            aria-label={`Move to today: ${task.title}`}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-[var(--c-tertiary)] underline decoration-[var(--c-border-strong)] underline-offset-4 pointer-coarse:min-h-11"
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            Move to today
          </button>
        )}
      </div>

      {moveButtons ?? (
        <div className="-mr-2.5 flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => onToggleStar(task)}
            aria-label={`${topNumber ? `${topNumber}, remove from Top 3` : task.isTopThree ? 'Remove from Top 3' : 'Add to Top 3'}: ${task.title}`}
            aria-pressed={task.isTopThree}
            title={task.isTopThree ? 'Remove from Top 3' : 'Add to Top 3'}
            className={cn('chest-icon-action', task.isTopThree && '!text-[var(--c-secondary-ink)]')}
          >
            {topNumber ? (
              <span
                aria-hidden="true"
                className="at-number sk-enamel"
                style={{ '--enamel': 'var(--c-secondary)' } as React.CSSProperties}
              >
                {topNumber}
              </span>
            ) : (
              <Star
                className="w-4 h-4"
                fill={task.isTopThree ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            )}
          </button>
          <button
            type="button"
            onClick={startEdit}
            aria-label={`Edit task: ${task.title}`}
            title="Edit task"
            className="chest-icon-action"
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="max-sm:hidden">
            <ConfirmDeleteButton
              itemLabel={`task: ${task.title}`}
              onConfirm={() => onDelete(task)}
            />
          </span>
        </div>
      )}
    </Root>
  );
};
