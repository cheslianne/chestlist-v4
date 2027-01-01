import React, { useState } from 'react';
import { Archive, Trash2 } from 'lucide-react';
import { LIFE_AREA_META } from '@chestlist/domain/planner';
import type { HabitCadence, HabitRecord, LifeArea } from '@chestlist/domain/types';
import { CategoryPicker } from '../../components/CategoryPicker';
import { HabitDayPicker } from '../../components/HabitDayPicker';
import {
  ErrorNote,
  FormDialog,
  FormDialogActions,
  StitchButton,
  StitchSegmented,
} from '../../components/ui';
import { useActivityCategories } from '../../hooks/useActivityCategories';

export interface HabitFormValues {
  title: string;
  cadence: HabitCadence;
  weeklyGoalCount: number;
  daysOfWeek: number[] | null;
  lifeArea: LifeArea;
  category: string | null;
  color: string;
}

const CADENCES: Array<{ value: HabitCadence; label: string; hint: string }> = [
  { value: 'daily', label: 'Daily', hint: '' },
  { value: 'weekly', label: 'Weekly', hint: 'You tick it once for each week of the month.' },
  { value: 'monthly', label: 'Monthly', hint: 'You tick it once a month.' },
  { value: 'yearly', label: 'Yearly', hint: 'You tick it once each quarter.' },
];

const labelClass = 'mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]';
const fieldClass = 'chest-input min-h-[42px] w-full px-3 py-2 text-[14px] pointer-coarse:min-h-11';

interface HabitFormDialogProps {
  open: boolean;
  /** The habit to edit. Leave out to add a new one. */
  habit?: HabitRecord | null;
  onClose: () => void;
  onSave: (values: HabitFormValues) => Promise<void>;
  onArchive?: (habit: HabitRecord) => void;
  onDelete?: (habit: HabitRecord) => void;
}

/** One form for adding and editing a habit, with archive and delete kept out of the lists (ADR-080). */
export const HabitFormDialog: React.FC<HabitFormDialogProps> = ({
  open,
  habit,
  onClose,
  ...rest
}) => (
  <FormDialog
    open={open}
    onClose={onClose}
    title={habit ? 'Edit habit' : 'New habit'}
    description={habit ? undefined : 'Start small. You can change it any time.'}
    className="w-[min(92vw,480px)]"
  >
    <HabitForm key={habit?.id ?? 'new'} habit={habit} onClose={onClose} {...rest} />
  </FormDialog>
);

const HabitForm: React.FC<Omit<HabitFormDialogProps, 'open'>> = ({
  habit,
  onClose,
  onSave,
  onArchive,
  onDelete,
}) => {
  const [title, setTitle] = useState(habit?.title ?? '');
  const [cadence, setCadence] = useState<HabitCadence>(habit?.cadence ?? 'daily');
  const [weeklyGoal, setWeeklyGoal] = useState(habit?.weeklyGoalCount || 5);
  const [days, setDays] = useState<number[]>(habit?.daysOfWeek ?? []);
  const [area, setArea] = useState<LifeArea>(habit?.lifeArea ?? 'growth');
  const [category, setCategory] = useState<string | null>(habit?.category ?? null);
  const { categories, reload } = useActivityCategories();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    const picked = cadence === 'daily' && days.length > 0;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: trimmed,
        cadence,
        weeklyGoalCount: cadence !== 'daily' ? 1 : picked ? days.length : weeklyGoal,
        daysOfWeek: picked ? days : null,
        lifeArea: area,
        category,
        color: LIFE_AREA_META[area].color,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this habit.');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="habit-title" className={labelClass}>
          Habit
        </label>
        <input
          id="habit-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={140}
          autoComplete="off"
          placeholder="e.g. 20 minute walk"
          className={fieldClass}
        />
      </div>

      <div>
        <span className={labelClass} aria-hidden="true">
          How often
        </span>
        <StitchSegmented<HabitCadence>
          ariaLabel="How often"
          value={cadence}
          onValueChange={setCadence}
          options={CADENCES}
          className="w-full"
        />
        {cadence !== 'daily' && (
          <p className="mt-2 text-[13px] font-medium text-[var(--c-muted)]">
            {CADENCES.find((c) => c.value === cadence)?.hint}
          </p>
        )}
      </div>

      {cadence === 'daily' && (
        <>
          <HabitDayPicker value={days} onChange={setDays} label="Only on these days (optional)" />
          {days.length === 0 && (
            <div>
              <label htmlFor="habit-goal" className={labelClass}>
                Goal
              </label>
              <select
                id="habit-goal"
                value={weeklyGoal}
                onChange={(e) => setWeeklyGoal(Number(e.target.value))}
                className={fieldClass}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'day' : 'days'} a week
                  </option>
                ))}
              </select>
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className={labelClass} aria-hidden="true">
            Category
          </span>
          <CategoryPicker
            label="Category"
            value={category}
            onChange={(next) => {
              setCategory(next);
              const match = categories.find((c) => c.name === next)?.lifeArea;
              if (!habit && match) setArea(match);
            }}
            categories={categories}
            onCreated={reload}
            allowNone
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="habit-area" className={labelClass}>
            Life area
          </label>
          <select
            id="habit-area"
            value={area}
            onChange={(e) => setArea(e.target.value as LifeArea)}
            className={fieldClass}
          >
            {Object.entries(LIFE_AREA_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <ErrorNote message={error} />}

      <FormDialogActions
        onCancel={onClose}
        submitLabel={habit ? 'Save changes' : 'Add habit'}
        busy={saving}
        disabled={!title.trim()}
      />

      {habit && (
        <div className="flex flex-wrap gap-1 border-t border-[var(--c-border)] pt-3">
          {onArchive && !habit.isArchived && (
            <StitchButton variant="ghost" size="sm" onClick={() => onArchive(habit)}>
              <Archive className="h-4 w-4" aria-hidden="true" />
              Archive
            </StitchButton>
          )}
          {onDelete && (
            <StitchButton
              variant="ghost"
              size="sm"
              onClick={() => onDelete(habit)}
              className="text-[var(--c-alert)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete
            </StitchButton>
          )}
        </div>
      )}
    </form>
  );
};
