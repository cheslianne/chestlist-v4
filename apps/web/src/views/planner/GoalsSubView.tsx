import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FolderKanban, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ProjectWithProgress } from '../../services/planner';
import {
  ConfirmDialog,
  EmptyState,
  ErrorNote,
  FormDialog,
  FormDialogActions,
  StitchButton,
  StitchSegmented,
  TactileCheckButton,
} from '../../components/ui';
import { friendlyDate } from '@chestlist/domain/dates';
import { COMPASS_DIMENSIONS, computeGoalProgress, LIFE_AREAS_ORDER } from '@chestlist/domain/goals';
import { MONTH_LABELS_SHORT } from '@chestlist/domain/habits';
import { LIFE_AREA_META } from '@chestlist/domain/planner';
import {
  createCompassItem,
  createLifeGoal,
  createLifeSubgoal,
  deleteCompassItem,
  deleteLifeGoal,
  deleteLifeSubgoal,
  saveVisionYear,
  toggleLifeSubgoal,
  updateLifeGoal,
  type CompassGoalsPayload,
} from '../../services/compass';
import type { CompassDimension, GoalStatus, LifeArea } from '@chestlist/domain/types';
import { cn } from '../../lib/cn';
import { FutureLetterCard } from './FutureLetterCard';

const labelClass = 'mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]';
const fieldClass = 'chest-input min-h-[42px] w-full px-3 py-2 text-[14px] pointer-coarse:min-h-11';

interface GoalsSubViewProps {
  year: number;
  onChangeYear: (year: number) => void;
  data: CompassGoalsPayload | null;
  onRefresh: () => Promise<void>;
  showToast?: (message: string) => void;
  /** Planner projects, so each goal can show the projects that serve it (ADR-063). */
  projects?: ProjectWithProgress[];
}

export const GoalsSubView: React.FC<GoalsSubViewProps> = ({
  year,
  onChangeYear,
  data,
  onRefresh,
  showToast,
  projects = [],
}) => {
  const [openForm, setOpenForm] = useState<'goal' | 'word' | 'compass' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{
    kind: 'goal' | 'note';
    id: string;
    title: string;
  } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Word of the year form, filled when it opens
  const [wordOfYear, setWordOfYear] = useState('');
  const [yearlyFocus, setYearlyFocus] = useState('');
  const [savingVision, setSavingVision] = useState(false);

  // Goal creation & filter
  const [goalAreaFilter, setGoalAreaFilter] = useState<'all' | LifeArea>('all');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalArea, setGoalArea] = useState<LifeArea>('growth');
  const [goalMonth, setGoalMonth] = useState<string>(''); // '' = annual
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [addingGoal, setAddingGoal] = useState(false);
  const [subgoalDrafts, setSubgoalDrafts] = useState<Record<string, string>>({});

  // Life Compass state (Board vs Table view)
  const [compassLayout, setCompassLayout] = useState<'board' | 'table'>('board');
  const [compassArea, setCompassArea] = useState<LifeArea>('finances');
  const [compassDim, setCompassDim] = useState<CompassDimension>('ideal_vision');
  const [compassTitle, setCompassTitle] = useState('');
  const [compassDesc, setCompassDesc] = useState('');
  const [addingCompass, setAddingCompass] = useState(false);

  const filteredGoals = useMemo(() => {
    const list = data?.goals ?? [];
    if (goalAreaFilter === 'all') return list;
    return list.filter((g) => g.lifeArea === goalAreaFilter);
  }, [data?.goals, goalAreaFilter]);

  const handleSaveVision = async () => {
    setSavingVision(true);
    try {
      await saveVisionYear(year, {
        wordOfYear: wordOfYear.trim(),
        yearlyFocus: yearlyFocus.trim(),
        // Big vision now lives in Life Compass → Ideal Vision (one place per idea).
        bigVision: [],
        nonNegotiables: [],
      });
      closeForm();
      await onRefresh();
      showToast?.(`Word of ${year} saved.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save yearly focus.');
    } finally {
      setSavingVision(false);
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = goalTitle.trim();
    if (!t || addingGoal) return;
    setAddingGoal(true);
    try {
      await createLifeGoal({
        title: t,
        lifeArea: goalArea,
        year,
        month: goalMonth ? Number(goalMonth) : null,
        targetDate: goalTargetDate || null,
      });
      setGoalTitle('');
      setGoalTargetDate('');
      closeForm();
      await onRefresh();
      showToast?.('Goal added.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add goal.');
    } finally {
      setAddingGoal(false);
    }
  };

  const handleAddSubgoal = async (goalId: string) => {
    const text = (subgoalDrafts[goalId] || '').trim();
    if (!text) return;
    try {
      await createLifeSubgoal(goalId, text);
      setSubgoalDrafts((prev) => ({ ...prev, [goalId]: '' }));
      await onRefresh();
    } catch {
      showToast?.('Could not add that step.');
    }
  };

  const handleAddCompass = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = compassTitle.trim();
    if (!t || addingCompass) return;
    setAddingCompass(true);
    try {
      await createCompassItem({
        lifeArea: compassArea,
        dimension: compassDim,
        title: t,
        description: compassDesc.trim(),
      });
      setCompassTitle('');
      setCompassDesc('');
      closeForm();
      await onRefresh();
      showToast?.('Note added to your compass.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add compass item.');
    } finally {
      setAddingCompass(false);
    }
  };

  const donut = data?.yearDonut ?? {
    total: 0,
    achieved: 0,
    inProgress: 0,
    notStarted: 0,
    achievedPct: 0,
    inProgressPct: 0,
    notStartedPct: 0,
  };

  /** Saves a small change, then reloads, and says so when it fails. */
  const change = async (save: () => Promise<unknown>, failMessage: string) => {
    try {
      await save();
      await onRefresh();
    } catch {
      showToast?.(failMessage);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    await change(
      () =>
        deleting.kind === 'goal' ? deleteLifeGoal(deleting.id) : deleteCompassItem(deleting.id),
      'Could not delete that. Try again.'
    );
    setDeletingBusy(false);
    setDeleting(null);
  };

  const closeForm = () => {
    setOpenForm(null);
    setFormError(null);
  };
  const openGoalForm = () => {
    if (goalAreaFilter !== 'all') setGoalArea(goalAreaFilter);
    setOpenForm('goal');
  };
  const openWordForm = () => {
    setWordOfYear(data?.visionYear?.wordOfYear ?? '');
    setYearlyFocus(data?.visionYear?.yearlyFocus ?? '');
    setOpenForm('word');
  };
  const openCompassForm = (area?: LifeArea) => {
    if (area) setCompassArea(area);
    setOpenForm('compass');
  };

  const dimensionLabel = (key: CompassDimension) =>
    COMPASS_DIMENSIONS.find((d) => d.key === key)?.label ?? key;
  const deleteNoteButton = (item: { id: string; title: string }) => (
    <button
      type="button"
      onClick={() => setDeleting({ kind: 'note', id: item.id, title: item.title })}
      aria-label={`Delete note ${item.title}`}
      title="Delete note"
      className="chest-icon-action shrink-0"
      data-tone="danger"
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </button>
  );
  const areaOptions = LIFE_AREAS_ORDER.map((area) => (
    <option key={area} value={area}>
      {LIFE_AREA_META[area].label}
    </option>
  ));

  const areaName = goalAreaFilter === 'all' ? '' : LIFE_AREA_META[goalAreaFilter].label;
  const compassItems = data?.compassItems ?? [];

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeYear(year - 1)}
            aria-label={`Previous year, ${year - 1}`}
            className="chest-icon-action"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span
            aria-live="polite"
            className="min-w-14 text-center text-[14px] font-semibold text-[var(--c-tertiary)] tabular"
          >
            {year}
          </span>
          <button
            type="button"
            onClick={() => onChangeYear(year + 1)}
            aria-label={`Next year, ${year + 1}`}
            className="chest-icon-action"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <StitchButton onClick={openGoalForm}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New goal
        </StitchButton>
      </div>

      <section
        aria-labelledby="word-heading"
        className="chest-panel-lead grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10"
      >
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <h2 id="word-heading" className="pt-1.5 text-[14px] font-medium text-[var(--c-muted)]">
              Word of {year}
            </h2>
            {data?.visionYear?.wordOfYear && (
              <button
                type="button"
                onClick={openWordForm}
                aria-label="Edit word and focus"
                title="Edit word and focus"
                className="chest-icon-action shrink-0"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {data?.visionYear?.wordOfYear ? (
            <>
              <p className="font-display text-[40px] leading-[1.05] text-[var(--c-tertiary)] [overflow-wrap:anywhere] sm:text-[72px]">
                {data.visionYear.wordOfYear}
              </p>
              {data.visionYear.yearlyFocus && (
                <p className="mt-3 max-w-[52ch] font-hand text-[19px] leading-snug text-[var(--c-tertiary)]">
                  {data.visionYear.yearlyFocus}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="mt-2 max-w-[44ch] text-[15px] font-medium leading-relaxed text-[var(--c-tertiary)]">
                Pick one word to come back to all year, like “steady” or “brave”.
              </p>
              <StitchButton variant="outlined" onClick={openWordForm} className="mt-4">
                Choose a word
              </StitchButton>
            </>
          )}
        </div>

        <div className="border-[var(--c-border)] max-lg:border-t max-lg:pt-5 lg:border-s lg:ps-10">
          <p className="text-[46px] font-semibold leading-none tracking-[-0.035em] text-[var(--c-tertiary)] tabular">
            {donut.achieved}
            <span className="ms-2 text-[15px] font-medium tracking-normal text-[var(--c-muted)]">
              of {donut.total} {donut.total === 1 ? 'goal' : 'goals'} reached
            </span>
          </p>
          <div className="chest-meter mt-5 flex !h-4 gap-0.5" aria-hidden="true">
            <div
              className="h-full bg-[var(--c-secondary)]"
              style={{ width: `${donut.achievedPct}%` }}
            />
            <div
              className="h-full bg-[var(--c-primary)]"
              style={{ width: `${donut.inProgressPct}%` }}
            />
          </div>
          <dl className="mt-4 space-y-1.5 text-[13px] font-semibold text-[var(--c-tertiary)]">
            {[
              { label: 'Reached', value: donut.achieved, dot: 'bg-[var(--c-secondary)]' },
              { label: 'In progress', value: donut.inProgress, dot: 'bg-[var(--c-primary)]' },
              {
                label: 'Not started',
                value: donut.notStarted,
                dot: 'border border-[var(--c-border-strong)] bg-[var(--c-soft)]',
              },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-2">
                <dt className="flex flex-1 items-center gap-2">
                  <span className={cn('h-2.5 w-2.5 rounded-full', row.dot)} aria-hidden="true" />
                  {row.label}
                </dt>
                <dd className="font-semibold tabular">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="goals-heading">
        <h2 id="goals-heading" className="chest-section-title mb-4">
          {areaName ? `${areaName} goals` : 'Your goals'}
        </h2>

        {/* The six areas show their progress and filter the goals below. */}
        <div
          role="group"
          aria-label="Show goals from one life area"
          className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"
        >
          {(data?.sixAreaSummary ?? []).map((area) => {
            const on = goalAreaFilter === area.lifeArea;
            return (
              <button
                key={area.lifeArea}
                type="button"
                aria-pressed={on}
                onClick={() => setGoalAreaFilter(on ? 'all' : area.lifeArea)}
                className={cn(
                  'rounded-[16px] border px-3.5 py-3 text-start cursor-pointer outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]',
                  on
                    ? 'border-[var(--c-tertiary)] bg-[var(--c-card-pure)]'
                    : 'border-[var(--c-border)] bg-[var(--c-card)] hover:bg-[var(--c-card-pure)]'
                )}
              >
                <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--c-tertiary)]">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: area.color }}
                    aria-hidden="true"
                  />
                  {area.label}
                </span>
                <span className="mt-1 block text-[12px] font-medium text-[var(--c-muted)] tabular">
                  {area.totalGoals === 0
                    ? 'No goals yet'
                    : `${area.totalGoals} ${area.totalGoals === 1 ? 'goal' : 'goals'}, ${area.progressPct}%`}
                </span>
                <span className="chest-meter mt-2 block !h-1.5" aria-hidden="true">
                  <span
                    className="chest-meter__fill block bg-[var(--c-secondary)]"
                    style={{ width: `${area.progressPct}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {filteredGoals.length === 0 ? (
          <EmptyState
            icon="star"
            title={areaName ? `No ${areaName} goals yet` : `What do you want from ${year}?`}
            as="h3"
            action={
              <StitchButton onClick={openGoalForm}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New goal
              </StitchButton>
            }
          >
            Add a goal, then break it into steps small enough to tick off.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
            {filteredGoals.map((goal) => {
              const prog = computeGoalProgress(goal, goal.subgoals);
              const areaMeta = LIFE_AREA_META[goal.lifeArea];
              const goalProjects = projects.filter((p) => p.goalId === goal.id);
              return (
                <li key={goal.id} className="chest-card p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-[20px] leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                        {goal.title}
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] font-semibold text-[var(--c-muted)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: areaMeta.color }}
                          aria-hidden="true"
                        />
                        {areaMeta.label},{' '}
                        {goal.targetDate
                          ? `by ${friendlyDate(goal.targetDate, 'short')}`
                          : goal.month
                            ? `${MONTH_LABELS_SHORT[goal.month - 1]} ${goal.year}`
                            : `all of ${goal.year}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleting({ kind: 'goal', id: goal.id, title: goal.title })}
                      aria-label={`Delete goal ${goal.title}`}
                      title="Delete goal"
                      className="chest-icon-action shrink-0"
                      data-tone="danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <div className="chest-meter flex-1" aria-hidden="true">
                      <div
                        className="chest-meter__fill chest-fill-in bg-[var(--c-secondary)]"
                        style={{ width: `${prog.percentage}%` }}
                      />
                    </div>
                    <span className="text-[14px] font-semibold text-[var(--c-tertiary)] tabular">
                      {prog.percentage}%
                    </span>
                    <select
                      value={goal.status}
                      aria-label={`Status for ${goal.title}`}
                      onChange={(e) =>
                        void change(
                          () => updateLifeGoal(goal.id, { status: e.target.value as GoalStatus }),
                          'Could not update that goal.'
                        )
                      }
                      className="chest-input h-9 px-2 text-[13px] font-semibold pointer-coarse:h-11"
                    >
                      <option value="not_started">Not started</option>
                      <option value="in_progress">In progress</option>
                      <option value="achieved">Reached</option>
                    </select>
                  </div>

                  {goalProjects.length > 0 && (
                    <ul className="mt-4 space-y-1.5" aria-label={`Projects for ${goal.title}`}>
                      {goalProjects.map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center gap-2 rounded-[10px] bg-[var(--c-soft)] px-3 py-2 text-[13px]"
                        >
                          <FolderKanban
                            className="h-4 w-4 shrink-0 text-[var(--c-muted)]"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                            {p.title}
                          </span>
                          <span className="font-semibold text-[var(--c-muted)] tabular">
                            {p.progress.doneTasks} of {p.progress.totalTasks} tasks
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {goal.subgoals.length > 0 && (
                    <ul className="mt-3 divide-y divide-[var(--c-border)]">
                      {goal.subgoals.map((sub) => (
                        <li key={sub.id} className="flex items-center gap-3 py-1.5">
                          <TactileCheckButton
                            size="sm"
                            checked={sub.completed}
                            onCheckedChange={() =>
                              void change(
                                () => toggleLifeSubgoal(sub.id, !sub.completed),
                                'Could not update that step.'
                              )
                            }
                            label={`${sub.completed ? 'Mark not done' : 'Mark done'}: ${sub.title}`}
                          />
                          <span
                            className={cn(
                              'min-w-0 flex-1 text-[14px] font-semibold [overflow-wrap:anywhere]',
                              sub.completed
                                ? 'text-[var(--c-muted)] line-through'
                                : 'text-[var(--c-tertiary)]'
                            )}
                          >
                            {sub.title}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void change(
                                () => deleteLifeSubgoal(sub.id),
                                'Could not remove that step.'
                              )
                            }
                            aria-label={`Remove step ${sub.title}`}
                            title="Remove step"
                            className="chest-icon-action"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form
                    className="mt-3 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleAddSubgoal(goal.id);
                    }}
                  >
                    <input
                      value={subgoalDrafts[goal.id] ?? ''}
                      onChange={(e) =>
                        setSubgoalDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      autoComplete="off"
                      placeholder="Add a step"
                      aria-label={`Add a step to ${goal.title}`}
                      className="chest-input min-h-10 min-w-0 flex-1 px-3 py-2 text-[14px] pointer-coarse:min-h-11"
                    />
                    <StitchButton
                      type="submit"
                      variant="outlined"
                      disabled={!(subgoalDrafts[goal.id] ?? '').trim()}
                      aria-label={`Add step to ${goal.title}`}
                      className="h-10 pointer-coarse:h-11"
                    >
                      Add
                    </StitchButton>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="compass-heading" className="chest-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="compass-heading" className="chest-section-title">
              Life compass
            </h2>
            <p className="mt-1 max-w-[56ch] text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
              Where each part of your life is now, and where you want it to go.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {compassItems.length > 0 && (
              <StitchSegmented<'board' | 'table'>
                ariaLabel="Compass layout"
                value={compassLayout}
                onValueChange={setCompassLayout}
                options={[
                  { value: 'board', label: 'Board' },
                  { value: 'table', label: 'Table' },
                ]}
              />
            )}
            <StitchButton variant="outlined" onClick={() => openCompassForm()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a note
            </StitchButton>
          </div>
        </div>

        {compassLayout === 'board' || compassItems.length === 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LIFE_AREAS_ORDER.map((area) => {
              const items = compassItems.filter((c) => c.lifeArea === area);
              const meta = LIFE_AREA_META[area];
              return (
                <div
                  key={area}
                  className="rounded-[18px] p-4"
                  style={{
                    // Pastel area wash (Dec 22): a light tint of the area colour.
                    backgroundColor: `color-mix(in srgb, ${meta.color} 11%, var(--c-card-pure))`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-semibold text-[var(--c-tertiary)]">
                      {meta.label}
                    </h3>
                    <button
                      type="button"
                      onClick={() => openCompassForm(area)}
                      aria-label={`Add a note to ${meta.label}`}
                      title="Add a note"
                      className="chest-icon-action -my-1.5 -me-1.5"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  {items.length > 0 && (
                    <ul className="mt-2 divide-y divide-[color-mix(in_srgb,var(--c-tertiary)_14%,transparent)]">
                      {items.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-semibold text-[var(--c-tertiary)] opacity-80">
                              {dimensionLabel(item.dimension)}
                            </p>
                            <p className="text-[14px] font-semibold leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="mt-0.5 text-[13px] font-medium leading-relaxed text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                                {item.description}
                              </p>
                            )}
                          </div>
                          {deleteNoteButton(item)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <table className="chest-ledger mt-5">
            <caption className="sr-only">Life compass notes</caption>
            <thead className="max-sm:sr-only">
              <tr>
                <th scope="col">Note</th>
                <th scope="col" className="max-sm:hidden">
                  Area
                </th>
                <th scope="col" className="max-sm:hidden">
                  Kind
                </th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {compassItems.map((item) => (
                <tr key={item.id} className="chest-ledger__row text-[var(--c-tertiary)]">
                  <td>
                    <p className="text-[14px] font-semibold [overflow-wrap:anywhere]">
                      {item.title}
                    </p>
                    {item.description && (
                      <p className="text-[13px] font-medium text-[var(--c-muted)]">
                        {item.description}
                      </p>
                    )}
                    <p className="text-[13px] font-medium text-[var(--c-muted)] sm:hidden">
                      {LIFE_AREA_META[item.lifeArea].label}, {dimensionLabel(item.dimension)}
                    </p>
                  </td>
                  <td className="text-[13px] font-semibold max-sm:hidden">
                    {LIFE_AREA_META[item.lifeArea].label}
                  </td>
                  <td className="text-[13px] font-medium max-sm:hidden">
                    {dimensionLabel(item.dimension)}
                  </td>
                  <td className="w-11">{deleteNoteButton(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <FutureLetterCard year={year} showToast={showToast} />

      <FormDialog
        open={openForm === 'goal'}
        onClose={closeForm}
        title="New goal"
        description="You can break it into steps after you save it."
      >
        <form onSubmit={handleAddGoal} className="space-y-4">
          <div>
            <label htmlFor="goal-title" className={labelClass}>
              Goal
            </label>
            <input
              id="goal-title"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              autoComplete="off"
              placeholder="e.g. Finish my thesis draft"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="goal-area" className={labelClass}>
                Life area
              </label>
              <select
                id="goal-area"
                value={goalArea}
                onChange={(e) => setGoalArea(e.target.value as LifeArea)}
                className={fieldClass}
              >
                {areaOptions}
              </select>
            </div>
            <div>
              <label htmlFor="goal-month" className={labelClass}>
                When
              </label>
              <select
                id="goal-month"
                value={goalMonth}
                onChange={(e) => setGoalMonth(e.target.value)}
                className={fieldClass}
              >
                <option value="">All of {year}</option>
                {MONTH_LABELS_SHORT.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m} {year}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="goal-date" className={labelClass}>
              Target date (optional)
            </label>
            <input
              id="goal-date"
              type="date"
              value={goalTargetDate}
              onChange={(e) => setGoalTargetDate(e.target.value)}
              className={fieldClass}
            />
          </div>
          {formError && <ErrorNote message={formError} />}
          <FormDialogActions
            onCancel={closeForm}
            submitLabel="Add goal"
            busy={addingGoal}
            disabled={!goalTitle.trim()}
          />
        </form>
      </FormDialog>

      <FormDialog open={openForm === 'word'} onClose={closeForm} title={`Word of ${year}`}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveVision();
          }}
        >
          <div>
            <label htmlFor="word-of-year" className={labelClass}>
              Your word
            </label>
            <input
              id="word-of-year"
              value={wordOfYear}
              onChange={(e) => setWordOfYear(e.target.value)}
              placeholder="e.g. Steady"
              maxLength={80}
              autoComplete="off"
              className={cn(fieldClass, 'text-[16px]')}
            />
          </div>
          <div>
            <label htmlFor="year-focus" className={labelClass}>
              What it means for you (optional)
            </label>
            <textarea
              id="year-focus"
              rows={3}
              value={yearlyFocus}
              onChange={(e) => setYearlyFocus(e.target.value)}
              maxLength={260}
              className={cn(fieldClass, 'resize-none font-hand text-[18px] leading-snug')}
            />
          </div>
          {formError && <ErrorNote message={formError} />}
          <FormDialogActions onCancel={closeForm} submitLabel="Save word" busy={savingVision} />
        </form>
      </FormDialog>

      <FormDialog open={openForm === 'compass'} onClose={closeForm} title="Add a compass note">
        <form onSubmit={handleAddCompass} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="compass-area" className={labelClass}>
                Life area
              </label>
              <select
                id="compass-area"
                value={compassArea}
                onChange={(e) => setCompassArea(e.target.value as LifeArea)}
                className={fieldClass}
              >
                {areaOptions}
              </select>
            </div>
            <div>
              <label htmlFor="compass-kind" className={labelClass}>
                Kind
              </label>
              <select
                id="compass-kind"
                value={compassDim}
                onChange={(e) => setCompassDim(e.target.value as CompassDimension)}
                className={fieldClass}
              >
                {COMPASS_DIMENSIONS.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="compass-title" className={labelClass}>
              Note
            </label>
            <input
              id="compass-title"
              value={compassTitle}
              onChange={(e) => setCompassTitle(e.target.value)}
              autoComplete="off"
              placeholder="e.g. No late fees this year"
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="compass-detail" className={labelClass}>
              Detail (optional)
            </label>
            <textarea
              id="compass-detail"
              rows={2}
              value={compassDesc}
              onChange={(e) => setCompassDesc(e.target.value)}
              className={cn(fieldClass, 'resize-none')}
            />
          </div>
          {formError && <ErrorNote message={formError} />}
          <FormDialogActions
            onCancel={closeForm}
            submitLabel="Add note"
            busy={addingCompass}
            disabled={!compassTitle.trim()}
          />
        </form>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={deleting?.kind === 'goal' ? 'Delete this goal?' : 'Delete this note?'}
        description={
          deleting?.kind === 'goal'
            ? `“${deleting.title}” and its steps are deleted. This can't be undone.`
            : `“${deleting?.title ?? ''}” is deleted from your compass. This can't be undone.`
        }
        confirmLabel={deleting?.kind === 'goal' ? 'Delete goal' : 'Delete note'}
        busy={deletingBusy}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
};
