import React, { useId, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { inkSafeFill } from '@chestlist/domain/colorContrast';
import { friendlyDate } from '@chestlist/domain/dates';
import {
  MONTH_LABELS_SHORT,
  type YearlyHabitDashboard,
  describeHabitDays,
  isHabitDueOn,
} from '@chestlist/domain/habits';
import { LIFE_AREA_META } from '@chestlist/domain/planner';
import type { HabitRecord, TreeIconPack } from '@chestlist/domain/types';
import { HabitTreeIllustration } from '../../components/HabitTreeIllustration';
import {
  ClayIcon,
  ConfirmDialog,
  EmptyState,
  PhoneFold,
  StitchButton,
  StitchSegmented,
} from '../../components/ui';
import { cn } from '../../lib/cn';
import {
  createHabit,
  deleteHabit,
  saveMonthlyNotes,
  tickHabit,
  updateHabit,
  type MonthlyHabitsPayload,
} from '../../services/habits';
import { iconForActivity } from '../overview/DayTimeline';
import { HabitFormDialog, type HabitFormValues } from './HabitFormDialog';
import { HabitYearView } from './HabitYearView';

interface HabitsSubViewProps {
  year: number;
  month: number;
  treeIconPack?: TreeIconPack;
  onChangeYearMonth: (year: number, month: number) => void;
  monthlyData: MonthlyHabitsPayload | null;
  yearlyData: YearlyHabitDashboard | null;
  loadingYearly: boolean;
  onLoadYearly: (year: number) => Promise<void>;
  onRefresh: () => Promise<void>;
  showToast?: (message: string) => void;
}

type InnerView = 'monthly' | 'yearly' | 'archive';

const TREE_NOTE: Record<number, string> = {
  1: 'Tick one habit to wake it up today.',
  2: 'You started. Keep it growing.',
  3: 'Halfway to full bloom.',
  4: 'One more push to full bloom.',
  5: 'Every habit done today.',
};

export const HabitsSubView: React.FC<HabitsSubViewProps> = ({
  year,
  month,
  treeIconPack = 'botanical',
  onChangeYearMonth,
  monthlyData,
  yearlyData,
  loadingYearly,
  onLoadYearly,
  onRefresh,
  showToast,
}) => {
  const [innerView, setInnerView] = useState<InnerView>('monthly');

  const [isAdding, setIsAdding] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitRecord | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<HabitRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Optional habit time tracking input (minutes for today)
  const [durationDraft, setDurationDraft] = useState<Record<string, string>>({});

  // Monthly Learning & Reflections (render-synced by year/month revision — React 19 clean)
  const learningSyncKey = monthlyData?.monthlyLearning
    ? `${monthlyData.year}:${monthlyData.month}:${monthlyData.monthlyLearning.updatedAt}`
    : '';
  const [lastLearningKey, setLastLearningKey] = useState('');
  const [learningsList, setLearningsList] = useState<string[]>([]);
  const [remindersList, setRemindersList] = useState<string[]>([]);
  const [habitReflection, setHabitReflection] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  if (monthlyData?.monthlyLearning && learningSyncKey !== lastLearningKey) {
    setLastLearningKey(learningSyncKey);
    setLearningsList(monthlyData.monthlyLearning.learnings);
    setRemindersList(monthlyData.monthlyLearning.reminders);
    setHabitReflection(monthlyData.monthlyLearning.habitReflection);
  }

  const ymPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = monthlyData?.analytics.daysInMonth ?? 30;
  const todayStr = monthlyData?.todayStr ?? `${ymPrefix}-01`;

  // Lookup completed habit logs quickly
  const completedLogMap = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const log of monthlyData?.logs ?? []) {
      if (log.completed) {
        map.set(`${log.habitId}:${log.logDate}`, log.durationMinutes);
      }
    }
    return map;
  }, [monthlyData?.logs]);

  const activeDailyHabits = useMemo(
    () => (monthlyData?.habits ?? []).filter((h) => h.cadence === 'daily' && !h.isArchived),
    [monthlyData?.habits]
  );
  // One habits card with a Week / Month switch (Dec 22): Week is the quick tick list,
  // Month is the full grid. Other months always show the grid.
  const [habitView, setHabitView] = useState<'week' | 'month'>('week');
  const canShowWeek = ymPrefix === todayStr.slice(0, 7) && activeDailyHabits.length > 0;
  const showWeek = canShowWeek && habitView === 'week';

  const activeWeeklyHabits = useMemo(
    () => (monthlyData?.habits ?? []).filter((h) => h.cadence === 'weekly' && !h.isArchived),
    [monthlyData?.habits]
  );
  const activeMonthlyHabits = useMemo(
    () => (monthlyData?.habits ?? []).filter((h) => h.cadence === 'monthly' && !h.isArchived),
    [monthlyData?.habits]
  );
  const activeYearlyHabits = useMemo(
    () => (monthlyData?.habits ?? []).filter((h) => h.cadence === 'yearly' && !h.isArchived),
    [monthlyData?.habits]
  );
  const archivedHabits = useMemo(
    () => (monthlyData?.habits ?? []).filter((h) => h.isArchived),
    [monthlyData?.habits]
  );

  const statsByHabitId = useMemo(() => {
    const map = new Map<string, MonthlyHabitsPayload['analytics']['perHabit'][number]>();
    for (const row of monthlyData?.analytics.perHabit ?? []) {
      map.set(row.habitId, row);
    }
    return map;
  }, [monthlyData?.analytics.perHabit]);

  const handleSwitchInnerView = (next: typeof innerView) => {
    setInnerView(next);
    if (next === 'yearly' && (!yearlyData || yearlyData.year !== year)) {
      void onLoadYearly(year);
    }
  };

  const handleEdit = async (values: HabitFormValues) => {
    if (!editingHabit) return;
    await updateHabit(editingHabit.id, values);
    setEditingHabit(null);
    await onRefresh();
    showToast?.('Habit updated.');
  };

  const handleAdd = async (values: HabitFormValues) => {
    await createHabit(values);
    setIsAdding(false);
    setInnerView('monthly');
    await onRefresh();
    showToast?.('Habit added.');
  };

  const handleRestore = async (habitId: string) => {
    try {
      await updateHabit(habitId, { isArchived: false });
      await onRefresh();
      showToast?.('Habit restored.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not restore habit.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingHabit || deletingBusy) return;
    setDeletingBusy(true);
    try {
      await deleteHabit(deletingHabit.id);
      setDeletingHabit(null);
      await onRefresh();
      showToast?.('Habit deleted.');
      window.setTimeout(() => document.getElementById('habits-heading')?.focus(), 0);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not delete habit.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleArchiveHabit = async (habitId: string) => {
    try {
      await updateHabit(habitId, { isArchived: true });
      await onRefresh();
      showToast?.('Habit archived.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not archive habit.');
    }
  };

  const handleToggleTick = async (habitId: string, logDate: string) => {
    const key = `${habitId}:${logDate}`;
    const currentlyDone = completedLogMap.has(key);
    const parsedDur = durationDraft[habitId] ? Number(durationDraft[habitId]) : null;
    try {
      const res = await tickHabit(habitId, {
        logDate,
        completed: !currentlyDone,
        durationMinutes:
          !currentlyDone && parsedDur && parsedDur > 0
            ? Math.min(1440, Math.round(parsedDur))
            : undefined,
      });
      await onRefresh();
      if (!currentlyDone && logDate === todayStr && res.dayTree.stage === 5) {
        showToast?.('Full bloom! You did every habit today.');
      }
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not update habit tick.');
    }
  };

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await saveMonthlyNotes(year, month, {
        learnings: learningsList,
        reminders: remindersList,
        habitReflection: habitReflection.trim(),
      });
      await onRefresh();
      showToast?.('Notes saved.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save notes.');
    } finally {
      setSavingNotes(false);
    }
  };

  // One tick for each week of the month
  const weeklyDates = useMemo(
    () =>
      [1, 8, 15, 22, 29]
        .filter((d) => d <= daysInMonth)
        .map((d) => `${ymPrefix}-${String(d).padStart(2, '0')}`),
    [daysInMonth, ymPrefix]
  );
  const bestWeek = monthlyData?.analytics.weeklyBars.find((b) => b.isBestWeek);
  const analytics = monthlyData?.analytics;
  const monthName = new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long' });
  const isThisMonth = ymPrefix === todayStr.slice(0, 7);
  const dueToday = activeDailyHabits.filter(
    (h) => isHabitDueOn(h, todayStr) || completedLogMap.has(`${h.id}:${todayStr}`)
  );
  const doneToday = dueToday.filter((h) => completedLogMap.has(`${h.id}:${todayStr}`)).length;

  const step = (delta: number) => {
    if (innerView === 'yearly') {
      onChangeYearMonth(year + delta, month);
      void onLoadYearly(year + delta);
      return;
    }
    const index = year * 12 + (month - 1) + delta;
    onChangeYearMonth(Math.floor(index / 12), (index % 12) + 1);
  };
  const stepLabel = innerView === 'yearly' ? String(year) : `${monthName} ${year}`;

  const dayN = Number(todayStr.slice(8, 10));
  const recent = Array.from({ length: Math.min(5, dayN) }, (_, k) => {
    const d = dayN - (Math.min(5, dayN) - 1) + k;
    return `${ymPrefix}-${String(d).padStart(2, '0')}`;
  });
  const shortDay = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' });

  const editButton = (habit: HabitRecord) => (
    <button
      type="button"
      title="Edit habit"
      aria-label={`Edit ${habit.title}`}
      onClick={() => setEditingHabit(habit)}
      className="chest-icon-action shrink-0"
    >
      <Pencil className="h-4 w-4" aria-hidden="true" />
    </button>
  );

  const checkInList = (
    <ul className="divide-y divide-[var(--c-border)]">
      {activeDailyHabits.map((habit) => {
        const streak = statsByHabitId.get(habit.id)?.currentStreak ?? 0;
        return (
          <li
            key={habit.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 sm:flex-nowrap"
          >
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
              style={{
                backgroundColor: `color-mix(in srgb, ${habit.color} 20%, var(--c-card-pure))`,
              }}
              aria-hidden="true"
            >
              <ClayIcon name={iconForActivity(habit.title)} size={26} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                {habit.title}
              </p>
              {streak > 0 ? (
                <p className="flex items-center gap-1 text-[13px] font-semibold text-[var(--c-sticky-muted)]">
                  <ClayIcon name="flame" size={15} />
                  {streak} {streak === 1 ? 'day' : 'days'}
                </p>
              ) : (
                <p className="text-[13px] font-medium text-[var(--c-muted)]">
                  {habit.daysOfWeek?.length ? describeHabitDays(habit.daysOfWeek) : 'Every day'}
                </p>
              )}
            </div>
            {/* Phones: the days sit under the name, so the name shows in full. */}
            <div className="flex justify-between max-sm:order-last max-sm:w-full max-sm:pl-14 sm:gap-1.5 pointer-coarse:sm:gap-1">
              {recent.map((d) => {
                const done = completedLogMap.has(`${habit.id}:${d}`);
                const due = isHabitDueOn(habit, d);
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!due && !done}
                    onClick={() => void handleToggleTick(habit.id, d)}
                    aria-pressed={done}
                    aria-label={`${habit.title}, ${friendlyDate(d, 'short')}: ${done ? 'done' : due ? 'not done' : 'not due'}`}
                    className="flex h-9 w-9 flex-col items-center justify-center gap-1 rounded-[10px] cursor-pointer outline-none hover:bg-[var(--c-soft)] focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <span
                      className={cn(
                        'text-[12px] font-semibold leading-none sm:hidden',
                        d === todayStr
                          ? 'text-[var(--c-tertiary)] underline underline-offset-2'
                          : 'text-[var(--c-muted)]'
                      )}
                    >
                      {shortDay(d)}
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center">
                      <motion.span
                        initial={false}
                        animate={
                          done
                            ? { width: 24, height: 24, borderRadius: 8 }
                            : { width: 10, height: 10, borderRadius: 10 }
                        }
                        transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                        className="flex items-center justify-center overflow-hidden text-[var(--c-on-primary)]"
                        style={{
                          backgroundColor: done
                            ? inkSafeFill(habit.color)
                            : due
                              ? `color-mix(in srgb, ${habit.color} 40%, var(--c-card-pure))`
                              : 'transparent',
                          boxShadow: done ? 'inset 0 1px 0 var(--sk-highlight)' : undefined,
                        }}
                      >
                        {done && (
                          <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                        )}
                      </motion.span>
                    </span>
                  </button>
                );
              })}
            </div>
            {editButton(habit)}
          </li>
        );
      })}
    </ul>
  );

  /** Weekly, monthly and yearly habits: one row each, with a tick for every week, month or quarter. */
  const longerRhythms = [
    {
      name: 'Weekly',
      habits: activeWeeklyHabits,
      ticks: weeklyDates.map((date, i) => ({
        date,
        label: `Week ${i + 1}`,
        text: `W${i + 1}`,
      })),
    },
    {
      name: 'Monthly',
      habits: activeMonthlyHabits,
      ticks: [{ date: `${ymPrefix}-01`, label: monthName, text: MONTH_LABELS_SHORT[month - 1] }],
    },
    {
      name: 'Yearly',
      habits: activeYearlyHabits,
      ticks: ['01', '04', '07', '10'].map((m, i) => ({
        date: `${year}-${m}-01`,
        label: `Quarter ${i + 1}`,
        text: `Q${i + 1}`,
      })),
    },
  ].filter((group) => group.habits.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StitchSegmented<InnerView>
          ariaLabel="Habits view"
          value={innerView}
          onValueChange={handleSwitchInnerView}
          options={[
            { value: 'monthly', label: 'Month' },
            { value: 'yearly', label: 'Year' },
            { value: 'archive', label: `Archive (${archivedHabits.length})` },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3 max-sm:w-full max-sm:justify-between">
          {innerView !== 'archive' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label={innerView === 'yearly' ? 'Previous year' : 'Previous month'}
                className="chest-icon-action"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <span
                aria-live="polite"
                className="min-w-[7.5rem] text-center text-[14px] font-semibold text-[var(--c-tertiary)] tabular"
              >
                {stepLabel}
              </span>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label={innerView === 'yearly' ? 'Next year' : 'Next month'}
                className="chest-icon-action"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          )}
          <StitchButton onClick={() => setIsAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New habit
          </StitchButton>
        </div>
      </div>

      {innerView === 'monthly' && (
        <div className="space-y-7">
          <section
            aria-labelledby="habits-heading"
            className={cn(
              'chest-panel-lead grid gap-6 p-5 sm:p-7',
              showWeek && 'lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10'
            )}
          >
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="habits-heading"
                    tabIndex={-1}
                    className="chest-section-title outline-none"
                  >
                    {isThisMonth ? 'Daily habits' : `Daily habits in ${monthName}`}
                  </h2>
                  {isThisMonth && dueToday.length > 0 && (
                    <p className="mt-0.5 text-[13px] font-semibold text-[var(--c-muted)] tabular">
                      {doneToday} of {dueToday.length} done today
                    </p>
                  )}
                </div>
                {canShowWeek && (
                  <StitchSegmented<'week' | 'month'>
                    ariaLabel="Days shown"
                    value={habitView}
                    onValueChange={setHabitView}
                    options={[
                      { value: 'week', label: 'Last 5 days' },
                      { value: 'month', label: 'Whole month' },
                    ]}
                  />
                )}
              </div>

              {activeDailyHabits.length === 0 ? (
                <EmptyState
                  icon="sprout"
                  title="Plant your first habit"
                  as="h3"
                  className="my-6"
                  action={
                    <StitchButton onClick={() => setIsAdding(true)}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      New habit
                    </StitchButton>
                  }
                >
                  Pick one small thing to do most days. Each tick helps your tree grow.
                </EmptyState>
              ) : showWeek ? (
                <>
                  <div
                    className="flex justify-end gap-1.5 pr-[46px] max-sm:hidden pointer-coarse:gap-1 pointer-coarse:pr-14"
                    aria-hidden="true"
                  >
                    {recent.map((d) => (
                      <span
                        key={d}
                        className={cn(
                          'w-9 pointer-coarse:w-11 text-center text-[12px] font-semibold',
                          d === todayStr
                            ? 'rounded-[8px] bg-[var(--c-soft)] text-[var(--c-tertiary)]'
                            : 'text-[var(--c-muted)]'
                        )}
                      >
                        {shortDay(d)}
                      </span>
                    ))}
                  </div>
                  {checkInList}
                </>
              ) : (
                <div
                  role="region"
                  aria-label="Habit ticks by day"
                  tabIndex={0}
                  className="relative overflow-x-auto pb-2 outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]"
                >
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--c-border-strong)] text-[12px] font-semibold text-[var(--c-muted)]">
                        <th className="sticky left-0 z-10 bg-[var(--c-card-pure)] text-left py-2 pr-3 min-w-[200px]">
                          Habit
                        </th>
                        <th className="px-2 py-2 text-center min-w-[68px]">Progress</th>
                        <th className="px-1.5 py-2 text-center min-w-[44px]" title="Current streak">
                          <Flame className="inline h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only">Streak</span>
                        </th>
                        <th
                          className="px-1.5 py-2 text-center min-w-[54px]"
                          title="Optional minutes today"
                        >
                          <Clock className="inline h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only">Minutes today</span>
                        </th>
                        {Array.from({ length: daysInMonth }, (_, i) => {
                          const d = i + 1;
                          const dStr = `${ymPrefix}-${String(d).padStart(2, '0')}`;
                          const isToday = dStr === todayStr;
                          return (
                            <th
                              key={d}
                              className={cn(
                                'px-0.5 py-2 text-center tabular-numbers min-w-[26px]',
                                isToday ? 'text-[var(--c-primary-ink)] font-semibold' : ''
                              )}
                            >
                              {d}
                            </th>
                          );
                        })}
                        <th className="sticky right-0 z-10 bg-[var(--c-card-pure)] px-2 py-2 text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]">
                          <span className="sr-only">Edit</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeDailyHabits.map((habit) => {
                        const rowStats = statsByHabitId.get(habit.id);
                        return (
                          <tr
                            key={habit.id}
                            className="border-b border-[var(--c-border)] hover:bg-[var(--c-soft)]/35 transition-colors"
                          >
                            <td className="sticky left-0 z-10 bg-[var(--c-card-pure)] py-2.5 pr-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: habit.color }}
                                />
                                <div className="min-w-0">
                                  <p className="max-w-[150px] font-semibold text-[var(--c-tertiary)] sm:max-w-[190px]">
                                    {habit.title}
                                  </p>
                                  <p className="text-[12px] font-semibold text-[var(--c-muted)] tabular-numbers">
                                    {habit.daysOfWeek?.length
                                      ? describeHabitDays(habit.daysOfWeek)
                                      : `${habit.weeklyGoalCount} days a week`}
                                    , {rowStats?.doneDays ?? 0}/{rowStats?.goalDays ?? daysInMonth}
                                    {rowStats && rowStats.totalMinutes > 0
                                      ? `, ${rowStats.totalMinutes} min`
                                      : ''}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-2 py-2">
                              <div className="flex flex-col items-center gap-1">
                                <span className="text-[12px] font-semibold tabular-numbers text-[var(--c-tertiary)]">
                                  {rowStats?.percentage ?? 0}%
                                </span>
                                <div className="w-12 h-1.5 rounded-full bg-[var(--c-soft)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${rowStats?.percentage ?? 0}%`,
                                      backgroundColor: habit.color,
                                    }}
                                  />
                                </div>
                              </div>
                            </td>

                            <td className="px-1.5 py-2 text-center tabular-numbers font-semibold text-[var(--c-primary-ink)]">
                              {rowStats?.currentStreak ?? 0}d
                            </td>

                            <td className="px-1.5 py-2 text-center">
                              <input
                                type="number"
                                min={0}
                                max={360}
                                placeholder="m"
                                aria-label={`Minutes spent on ${habit.title} today`}
                                value={durationDraft[habit.id] ?? ''}
                                onChange={(e) =>
                                  setDurationDraft((prev) => ({
                                    ...prev,
                                    [habit.id]: e.target.value,
                                  }))
                                }
                                className="w-11 chest-input px-1.5 py-1 text-[12px] text-center tabular-numbers"
                              />
                            </td>

                            {Array.from({ length: daysInMonth }, (_, i) => {
                              const d = i + 1;
                              const dStr = `${ymPrefix}-${String(d).padStart(2, '0')}`;
                              const checked = completedLogMap.has(`${habit.id}:${dStr}`);
                              const isToday = dStr === todayStr;
                              if (!checked && !isHabitDueOn(habit, dStr)) {
                                return (
                                  <td key={d} className="px-0.5 py-1.5 text-center">
                                    <span
                                      role="img"
                                      aria-label={`${habit.title} is not due on ${dStr}`}
                                      title="Not due this day"
                                      className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--c-border)]"
                                    />
                                  </td>
                                );
                              }
                              return (
                                <td key={d} className="px-0.5 py-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleTick(habit.id, dStr)}
                                    aria-label={`${habit.title} on ${friendlyDate(dStr)}: ${checked ? 'done' : 'not done'}`}
                                    aria-pressed={checked}
                                    className={cn(
                                      'w-6 h-6 rounded-[7px] border inline-flex items-center justify-center transition-all cursor-pointer',
                                      checked
                                        ? 'text-[var(--c-on-primary)] border-transparent scale-105'
                                        : isToday
                                          ? 'bg-[var(--c-primary-soft)]/70 border-[var(--c-primary-btn)] hover:bg-[var(--c-primary-soft)]'
                                          : 'bg-[var(--c-card-pure)] border-[var(--c-border)] hover:border-[var(--c-border-strong)]'
                                    )}
                                    style={
                                      checked
                                        ? { backgroundColor: inkSafeFill(habit.color) }
                                        : undefined
                                    }
                                  >
                                    {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                                  </button>
                                </td>
                              );
                            })}

                            <td className="sticky right-0 z-10 bg-[var(--c-card-pure)] px-1 py-2 text-right shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]">
                              {editButton(habit)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {showWeek && (
              <aside
                aria-label="How you are doing"
                className="flex flex-col items-center gap-1 text-center max-lg:border-t max-lg:border-[var(--c-border)] max-lg:pt-5 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-x-4 max-sm:text-start lg:justify-center"
              >
                <HabitTreeIllustration
                  stage={analytics?.todayTree.stage ?? 1}
                  size="lg"
                  pack={treeIconPack}
                />
                <div>
                  <h3 className="font-display text-[22px] leading-snug text-[var(--c-tertiary)]">
                    {analytics?.todayTree.name ?? 'Seed'}
                  </h3>
                  <p className="text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
                    {TREE_NOTE[analytics?.todayTree.stage ?? 1]}
                  </p>
                </div>
                <dl className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-[var(--c-border)] pt-4 text-center max-sm:col-span-2">
                  {[
                    { label: 'Today', value: analytics?.momentumRings.todayPct ?? 0 },
                    { label: 'Last 7 days', value: analytics?.momentumRings.last7DaysPct ?? 0 },
                    { label: 'Month', value: analytics?.momentumRings.monthPct ?? 0 },
                  ].map((s) => (
                    <div key={s.label} className="flex flex-col-reverse">
                      <dt className="text-[12px] font-semibold text-[var(--c-muted)]">{s.label}</dt>
                      <dd className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--c-tertiary)] tabular">
                        {s.value}%
                      </dd>
                    </div>
                  ))}
                </dl>
              </aside>
            )}
          </section>

          {longerRhythms.length > 0 && (
            <section aria-labelledby="longer-habits-heading" className="chest-card p-5 sm:p-6">
              <h2 id="longer-habits-heading" className="chest-section-title">
                Weekly, monthly and yearly
              </h2>
              <div className="mt-2 divide-y divide-[var(--c-border)]">
                {longerRhythms.map((group) => (
                  <div
                    key={group.name}
                    className="grid grid-cols-1 gap-x-6 py-3 md:grid-cols-[88px_minmax(0,1fr)]"
                  >
                    <h3 className="pt-2 text-[13px] font-medium text-[var(--c-muted)]">
                      {group.name}
                    </h3>
                    <ul>
                      {group.habits.map((h) => (
                        <li
                          key={h.id}
                          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-1.5 sm:flex-nowrap"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: h.color }}
                            aria-hidden="true"
                          />
                          <p className="min-w-0 flex-1 text-[14px] font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                            {h.title}
                          </p>
                          <div
                            className={cn(
                              'flex gap-1.5',
                              group.ticks.length > 1 &&
                                'max-sm:order-last max-sm:w-full max-sm:pl-[22px]'
                            )}
                          >
                            {group.ticks.map((t) => {
                              const done = completedLogMap.has(`${h.id}:${t.date}`);
                              return (
                                <button
                                  key={t.date}
                                  type="button"
                                  onClick={() => void handleToggleTick(h.id, t.date)}
                                  aria-label={`${t.text}: ${h.title}, ${t.label}`}
                                  aria-pressed={done}
                                  className={cn(
                                    'inline-flex h-9 min-w-10 items-center justify-center gap-1 rounded-[10px] border px-2 text-[12px] font-semibold cursor-pointer outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] pointer-coarse:h-11 pointer-coarse:min-w-11 max-sm:grow',
                                    done
                                      ? 'border-transparent bg-[var(--c-primary-btn)] text-[var(--c-on-primary)]'
                                      : 'border-[var(--c-border-strong)] bg-[var(--c-card-pure)] text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
                                  )}
                                >
                                  {done && (
                                    <Check
                                      className="h-3.5 w-3.5"
                                      strokeWidth={3}
                                      aria-hidden="true"
                                    />
                                  )}
                                  {t.text}
                                </button>
                              );
                            })}
                          </div>
                          {editButton(h)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          <PhoneFold label={`${monthName} in detail`} kind="more">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section
                aria-labelledby="habit-days-heading"
                className="chest-card p-5 sm:p-6 lg:col-span-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h2 id="habit-days-heading" className="chest-section-title">
                    {monthName}, day by day
                  </h2>
                  <p className="text-[13px] font-semibold text-[var(--c-muted)] tabular">
                    {analytics?.summary.daysTracked ?? 0} days tracked,{' '}
                    {analytics?.summary.consistencyPct ?? 0}% consistent
                  </p>
                </div>
                <div
                  role="region"
                  aria-label="Daily progress by day"
                  tabIndex={0}
                  className="relative mt-4 overflow-x-auto rounded-[8px] pb-1 outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]"
                >
                  <ol className="flex min-w-[660px] items-end gap-1.5">
                    {(analytics?.dailyForest ?? []).map((pt, i) => {
                      const isToday = pt.date === todayStr;
                      return (
                        <li
                          key={pt.date}
                          title={`${friendlyDate(pt.date, 'short')}: ${pt.doneCount} of ${pt.totalHabits} (${pt.percentage}%)`}
                          className="flex flex-1 flex-col items-center gap-1"
                        >
                          <span className="sr-only">
                            {friendlyDate(pt.date, 'short')}: {pt.doneCount} of {pt.totalHabits}{' '}
                            done
                          </span>
                          <span
                            className="flex h-24 w-full items-end overflow-hidden rounded-[7px] bg-[var(--c-soft)]/60"
                            aria-hidden="true"
                          >
                            {pt.doneCount > 0 && (
                              <span
                                className={cn(
                                  'chest-bar-in block w-full rounded-[7px]',
                                  isToday ? 'bg-[var(--c-primary)]' : 'bg-[var(--c-secondary)]'
                                )}
                                style={
                                  {
                                    height: `${Math.max(pt.percentage, 12)}%`,
                                    '--i': i * 0.4,
                                  } as React.CSSProperties
                                }
                              />
                            )}
                          </span>
                          <HabitTreeIllustration
                            stage={pt.treeStage}
                            size="xs"
                            pack={treeIconPack}
                          />
                          <span
                            aria-hidden="true"
                            className={cn(
                              'text-[12px] font-semibold tabular',
                              isToday ? 'text-[var(--c-tertiary)]' : 'text-[var(--c-muted)]'
                            )}
                          >
                            {pt.dayNum}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </section>

              <section aria-labelledby="top-habits-heading" className="chest-card p-5 sm:p-6">
                <h2 id="top-habits-heading" className="chest-section-title">
                  Most kept
                </h2>
                {(analytics?.topHabits ?? []).length === 0 ? (
                  <p className="mt-2 text-[14px] font-medium text-[var(--c-muted)]">
                    Tick a habit and it shows up here.
                  </p>
                ) : (
                  <ol className="mt-4 space-y-3.5">
                    {(analytics?.topHabits ?? []).map((h, i) => (
                      <li key={h.habitId}>
                        <p className="flex items-baseline justify-between gap-3 text-[14px] font-semibold text-[var(--c-tertiary)]">
                          <span className="min-w-0 [overflow-wrap:anywhere]">{h.title}</span>
                          <span className="shrink-0 text-[13px] font-semibold text-[var(--c-muted)] tabular">
                            {h.doneDays} {h.doneDays === 1 ? 'day' : 'days'}
                          </span>
                        </p>
                        <div className="chest-meter mt-1.5 !h-2" aria-hidden="true">
                          <div
                            className="chest-meter__fill chest-fill-in bg-[var(--c-secondary)]"
                            style={{ width: `${h.percentage}%`, '--i': i } as React.CSSProperties}
                          />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {bestWeek && bestWeek.percentage > 0 && (
                  <p className="mt-5 border-t border-[var(--c-border)] pt-4 text-[14px] font-medium text-[var(--c-tertiary)]">
                    Your best week was{' '}
                    <strong className="font-semibold">
                      {MONTH_LABELS_SHORT[month - 1]} {bestWeek.startDay} to {bestWeek.endDay}
                    </strong>
                    , with {bestWeek.percentage}% done.
                  </p>
                )}
              </section>

              <section aria-labelledby="habit-notes-heading" className="chest-card p-5 sm:p-6">
                <h2 id="habit-notes-heading" className="chest-section-title">
                  {monthName} notes
                </h2>
                <div className="mt-4 space-y-5">
                  <NoteList
                    label="What I learned"
                    placeholder="e.g. Mornings are easier"
                    items={learningsList}
                    onChange={setLearningsList}
                  />
                  <NoteList
                    label="Reminders"
                    placeholder="e.g. Bring an umbrella"
                    items={remindersList}
                    onChange={setRemindersList}
                  />
                  <div>
                    <label
                      htmlFor="habit-reflection"
                      className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                    >
                      How the month went
                    </label>
                    <textarea
                      id="habit-reflection"
                      rows={3}
                      value={habitReflection}
                      onChange={(e) => setHabitReflection(e.target.value)}
                      className="chest-input w-full resize-none px-3 py-2 font-hand text-[17px] leading-snug"
                    />
                  </div>
                  <StitchButton
                    variant="outlined"
                    disabled={savingNotes}
                    onClick={() => void handleSaveNotes()}
                  >
                    {savingNotes ? 'Saving…' : 'Save notes'}
                  </StitchButton>
                </div>
              </section>
            </div>
          </PhoneFold>
        </div>
      )}

      {innerView === 'yearly' &&
        (loadingYearly || !yearlyData ? (
          <p
            role="status"
            className="flex items-center justify-center gap-2 py-16 text-[13px] font-semibold text-[var(--c-muted)]"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading {year}…
          </p>
        ) : (
          <HabitYearView
            data={yearlyData}
            treeIconPack={treeIconPack}
            onOpenMonth={(m) => {
              onChangeYearMonth(year, m);
              setInnerView('monthly');
            }}
          />
        ))}

      {innerView === 'archive' &&
        (archivedHabits.length === 0 ? (
          <EmptyState icon="leaf" title="Nothing archived" className="my-6">
            Archive a habit when you finish it or need a break. Its history stays here.
          </EmptyState>
        ) : (
          <section aria-labelledby="archived-habits-heading" className="chest-card p-5 sm:p-6">
            <h2 id="archived-habits-heading" className="chest-section-title">
              Archived habits
            </h2>
            <ul className="mt-2 divide-y divide-[var(--c-border)]">
              {archivedHabits.map((h) => (
                <li key={h.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                      {h.title}
                    </p>
                    <p className="text-[13px] font-medium text-[var(--c-muted)]">
                      {[
                        h.cadence.charAt(0).toUpperCase() + h.cadence.slice(1),
                        h.category,
                        LIFE_AREA_META[h.lifeArea]?.label,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <StitchButton
                    size="sm"
                    variant="outlined"
                    onClick={() => void handleRestore(h.id)}
                    aria-label={`Restore ${h.title}`}
                    className="pointer-coarse:h-11"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Restore
                  </StitchButton>
                  <button
                    type="button"
                    onClick={() => setDeletingHabit(h)}
                    aria-label={`Delete ${h.title}`}
                    title="Delete habit"
                    className="chest-icon-action"
                    data-tone="danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}

      <HabitFormDialog open={isAdding} onClose={() => setIsAdding(false)} onSave={handleAdd} />
      <HabitFormDialog
        open={Boolean(editingHabit)}
        habit={editingHabit}
        onClose={() => setEditingHabit(null)}
        onSave={handleEdit}
        onArchive={(h) => {
          setEditingHabit(null);
          void handleArchiveHabit(h.id);
        }}
        onDelete={(h) => {
          setEditingHabit(null);
          setDeletingHabit(h);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingHabit)}
        onOpenChange={(open) => !open && setDeletingHabit(null)}
        title={`Delete “${deletingHabit?.title ?? ''}”?`}
        description={`Its ticks and streak are deleted too, and this can't be undone.${
          deletingHabit && !deletingHabit.isArchived
            ? ' To keep its history, archive it instead.'
            : ''
        }`}
        confirmLabel="Delete habit"
        busy={deletingBusy}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};

/** A short list of the person's own lines, with a field to add one more. */
const NoteList: React.FC<{
  label: string;
  placeholder: string;
  items: string[];
  onChange: (items: string[]) => void;
}> = ({ label, placeholder, items, onChange }) => {
  const id = useId();
  const [draft, setDraft] = useState('');
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...items, text]);
    setDraft('');
  };
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
      >
        {label}
      </label>
      {items.length > 0 && (
        <ul className="mb-2">
          {items.map((item, i) => (
            <li key={`${i}-${item}`} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 font-hand text-[17px] leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                {item}
              </span>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, k) => k !== i))}
                aria-label={`Remove ${item}`}
                className="chest-icon-action"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          autoComplete="off"
          placeholder={placeholder}
          className="chest-input min-h-[42px] min-w-0 flex-1 px-3 py-2 text-[14px] pointer-coarse:min-h-11"
        />
        <StitchButton
          variant="outlined"
          onClick={add}
          disabled={!draft.trim()}
          aria-label={`Add to ${label.toLowerCase()}`}
        >
          Add
        </StitchButton>
      </div>
    </div>
  );
};
