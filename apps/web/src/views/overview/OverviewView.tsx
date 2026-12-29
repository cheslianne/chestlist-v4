import React, { useMemo, useRef, useState } from 'react';
import { CalendarCheck2, ShieldCheck } from 'lucide-react';
import { Icon3D, Notebook, NotebookPage, StitchButton, WeekStrip } from '../../components/ui';
import { ChestyClosetModal } from '../../components/ChestyClosetModal';
import { AffirmationStickyNote } from '../../components/AffirmationStickyNote';
import { FitnessStreakChip } from '../../components/FitnessStreakChip';
import { checkinCompanion, fetchCompanionDashboard } from '../../services/companion';
import {
  friendlyDate,
  getManilaDateString,
  getManilaHour,
  getManilaWeekBounds,
} from '@chestlist/domain/dates';
import { isEveningHour } from '@chestlist/domain/checkins';
import { formatPHP } from '@chestlist/domain/money';
import { splitTaskList } from '@chestlist/domain/taskList';
import { formatSleepDuration } from '@chestlist/domain/energy';
import type { EnergyCycleDashboardPayload } from '../../services/energyCycle';
import { updateTimeBlock, type PlannerDashboardPayload } from '../../services/planner';
import type { MonthlyHabitsPayload } from '../../services/habits';
import type {
  ChecklistItem,
  CompanionDashboardPayload,
  EnergyLevel,
  FinancialHealthOverview,
  PrimarySpace,
  TimeBlock,
  TreeIconPack,
} from '@chestlist/domain/types';
import { SundayResetModal } from './SundayResetModal';
import { DailyCheckinCard } from './DailyCheckinCard';
import { NewYearCard } from './NewYearCard';
import { DayTimeline } from './DayTimeline';
import { TodayTiles } from './TodayTiles';
import { ChestyStrip } from './ChestyStrip';
import { VisionBoard } from './VisionBoard';
import { YearDashboard } from './YearDashboard';
import { isHabitDueOn } from '@chestlist/domain/habits';
import { BELOW_LAPTOP_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';

interface OverviewViewProps {
  userName?: string;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  discreteMode: boolean;
  treeIconPack?: TreeIconPack;
  financialHealth: FinancialHealthOverview;
  checklist: ChecklistItem[];
  plannerData: PlannerDashboardPayload | null;
  energyData: EnergyCycleDashboardPayload | null;
  habitsData: MonthlyHabitsPayload | null;
  companionData: CompanionDashboardPayload | null;
  onCompanionUpdated: (next: CompanionDashboardPayload) => void;
  onQuickAddTask: (title: string) => Promise<void>;
  onToggleTaskDone: (taskId: string, currentlyDone: boolean) => Promise<void>;
  onQuickSetEnergy: (level: EnergyLevel) => Promise<void>;
  onQuickTickHabit: (habitId: string, currentlyDone: boolean) => Promise<void>;
  /** Adds a Planner daily habit from the check-in. */
  onQuickAddHabit?: (title: string) => Promise<void>;
  onOpenSpace: (space: PrimarySpace, subTab?: string) => void;
  /** Switch Planner → Goals to a given year (New Year card). */
  onOpenGoalsForYear?: (year: number) => void;
  onOpenQuickDeposit: () => void;
  onRefreshAll: () => Promise<void>;
  showToast?: (message: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  userName,
  selectedDate,
  onSelectDate,
  discreteMode,
  // Kept in the props for App; the habit tree now lives in Planner → Habits.
  treeIconPack: _treeIconPack,
  financialHealth,
  plannerData,
  energyData,
  habitsData,
  companionData,
  onCompanionUpdated,
  onQuickAddTask,
  onToggleTaskDone,
  // Energy is set in the morning check-in (shared answers, ADR-034).
  onQuickSetEnergy: _onQuickSetEnergy,
  onQuickTickHabit,
  onQuickAddHabit,
  onOpenSpace,
  onOpenGoalsForYear,
  onOpenQuickDeposit,
  onRefreshAll,
  showToast,
}) => {
  // Shared answers (ADR-034): the check-in reloads when these change on this page.
  const checkinSyncKey = [
    energyData?.dailyLog?.energyLevel ?? '',
    ...(plannerData?.tasks ?? [])
      .filter((t) => t.isTopThree && t.scheduledDate === selectedDate)
      .map((t) => `${t.id}:${t.status}`),
  ].join('|');
  const [isSundayModalOpen, setIsSundayModalOpen] = useState(false);
  const isBelowLaptop = useMediaQuery(BELOW_LAPTOP_QUERY);
  const [view, setView] = useState<'today' | 'year'>('today');
  const [isClosetOpen, setIsClosetOpen] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);

  const refreshCompanion = async () => {
    try {
      onCompanionUpdated(await fetchCompanionDashboard());
    } catch {
      // Chesty's card simply keeps its last state.
    }
  };

  // In the evening, Say Hi opens tonight's check-in instead of a separate hello (ADR-034).
  const [nightSignal, setNightSignal] = useState(0);
  const [checkinExpandSignal, setCheckinExpandSignal] = useState(0);
  const checkinRef = useRef<HTMLDivElement>(null);
  const sayHiOpensNight = selectedDate === getManilaDateString() && isEveningHour(getManilaHour());
  const openNightCheckin = () => {
    setNightSignal((n) => n + 1);
    checkinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    requestAnimationFrame(() => document.getElementById('checkin-tab-night')?.focus());
  };

  const handleChestyCheckin = async () => {
    if (sayHiOpensNight) {
      openNightCheckin();
      return;
    }
    if (checkingIn) return;
    setCheckingIn(true);
    try {
      const res = await checkinCompanion();
      onCompanionUpdated(res.dashboard);
      if (res.starsAwarded > 0) {
        showToast?.(`${res.dashboard.companion.name} is smiling! +${res.starsAwarded} ★ earned.`);
      } else {
        showToast?.(`You already checked in with ${res.dashboard.companion.name} today.`);
      }
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not check in with Chesty.');
    } finally {
      setCheckingIn(false);
    }
  };

  const { isSunday } = useMemo(() => getManilaWeekBounds(selectedDate), [selectedDate]);

  // One task list (ADR-046): the day's tasks first (starred on top), then overdue ones.
  const taskSplit = useMemo(
    () => splitTaskList(plannerData?.tasks ?? [], selectedDate, getManilaDateString()),
    [plannerData, selectedDate]
  );

  const activeEnergy = energyData?.dailyLog?.energyLevel ?? null;
  const cycleStatus = energyData?.cycleStatus;
  const cycleBadgeText = useMemo(() => {
    if (!cycleStatus || !cycleStatus.trackingEnabled) {
      return 'Cycle tracking off (opt-in)';
    }
    if (!cycleStatus.hasLogs || !cycleStatus.phase) {
      return 'Cycle tracking on · Log start date';
    }
    if (discreteMode) {
      return cycleStatus.discreteLabel;
    }
    return `${cycleStatus.phase} · Day ${cycleStatus.cycleDay}`;
  }, [cycleStatus, discreteMode]);

  const todayStr = getManilaDateString();
  const manilaHour = getManilaHour();
  const greeting =
    manilaHour < 12 ? 'Good morning' : manilaHour < 18 ? 'Good afternoon' : 'Good evening';
  const dailyHabits = (habitsData?.habits ?? []).filter(
    (h) =>
      h.cadence === 'daily' &&
      !h.isArchived &&
      isHabitDueOn(h, habitsData?.todayStr ?? selectedDate)
  );
  const habitDone = (id: string) =>
    (habitsData?.logs ?? []).some(
      (l) => l.habitId === id && l.logDate === habitsData?.todayStr && l.completed
    );
  const habitsTile = habitsData
    ? {
        done: dailyHabits.filter((h) => habitDone(h.id)).length,
        total: dailyHabits.length,
        segments: dailyHabits.map((h) => ({
          key: h.id,
          label: h.title,
          progress: habitDone(h.id) ? 1 : 0,
          color: h.color,
        })),
      }
    : null;

  const handleToggleBlock = async (block: TimeBlock) => {
    try {
      await updateTimeBlock(block.id, { isCompleted: !block.isCompleted });
      await onRefreshAll();
    } catch {
      showToast?.('Could not update that block. Try again.');
    }
  };

  // Phones open on the greeting and the day, so the board waits further down (ADR-075).
  const visionBoard = <VisionBoard year={Number(selectedDate.slice(0, 4))} showToast={showToast} />;

  const weeklyResetDue = isSunday && !plannerData?.sundayResetCompleted;
  const yearLabel = selectedDate.slice(0, 4);
  const glance = [
    {
      label: 'Left this week',
      value: discreteMode ? '₱••••' : formatPHP(financialHealth.budgetLeftCentavos),
      open: () => onOpenSpace('finances', 'budget'),
    },
    {
      label: 'Today’s plan',
      value: `${taskSplit.day.filter((t) => t.status === 'done').length}/${taskSplit.day.length} done`,
      open: () => onOpenSpace('planner', 'today'),
    },
    ...(habitsTile
      ? [
          {
            label: 'Daily habits',
            value: `${habitsTile.done}/${habitsTile.total} ticked`,
            open: () => onOpenSpace('planner', 'habits'),
          },
        ]
      : []),
    {
      label: 'Energy & rhythm',
      value: activeEnergy ? `Energy ${activeEnergy}%` : cycleBadgeText,
      open: () => onOpenSpace('energy-cycle', 'dashboard'),
    },
  ];

  return (
    <>
      <Notebook
        title="Overview"
        tabs={[
          { value: 'today', label: 'Today' },
          { value: 'year', label: `${yearLabel} in numbers` },
        ]}
        activeTab={view}
        onTabChange={(v) => setView(v === 'year' ? 'year' : 'today')}
        tabsLabel="Overview view"
        panelId="overview-panel"
        spread
        // The corkboard photo hangs above the notebook on laptops (ADR-051)
        notice={!isBelowLaptop && <div className="mb-7">{visionBoard}</div>}
      >
        {view === 'year' ? (
          <NotebookPage wide>
            <YearDashboard
              year={Number(yearLabel)}
              today={todayStr}
              tasks={plannerData?.tasks ?? []}
              savedCentavos={financialHealth.totalSavedCentavos}
              discreteMode={discreteMode}
              onOpenSpace={onOpenSpace}
            />
          </NotebookPage>
        ) : (
          <>
            <NotebookPage className="space-y-7">
              <header className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[var(--c-muted)]">
                      {friendlyDate(selectedDate)}
                      {isSunday ? ', reset day' : ''}
                    </p>
                    <h2 className="nb-title mt-1">
                      {greeting}
                      {userName ? `, ${userName.split(' ')[0]}` : ''}
                    </h2>
                  </div>
                  <StitchButton
                    id="sunday-reset-button"
                    variant={weeklyResetDue ? 'primary' : 'outlined'}
                    size="sm"
                    onClick={() => setIsSundayModalOpen(true)}
                    className="shrink-0"
                  >
                    <CalendarCheck2 className="w-4 h-4" aria-hidden="true" />
                    <span>{plannerData?.sundayResetCompleted ? 'Weekly reset' : 'Reset'}</span>
                  </StitchButton>
                </div>

                <ul className="nb-glance" aria-label="Daily rhythm at a glance">
                  {glance.map((g) => (
                    <li key={g.label}>
                      <button type="button" onClick={g.open}>
                        <span className="block text-[12px] font-medium text-[var(--c-muted)]">
                          {g.label}
                        </span>{' '}
                        <span className="block text-[14px] font-semibold text-[var(--c-tertiary)] tabular [overflow-wrap:anywhere]">
                          {g.value}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </header>

              {weeklyResetDue && (
                <section className="nb-sticky flex items-center gap-3">
                  <Icon3D name="bubbles" size={40} />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-[19px] text-[var(--c-tertiary)]">
                      Sunday Reset
                    </h3>
                    <p className="text-[13px] font-medium text-[var(--c-tertiary)]">
                      Carry or let go of this week&rsquo;s open tasks.
                    </p>
                  </div>
                  <StitchButton
                    size="sm"
                    onClick={() => setIsSundayModalOpen(true)}
                    className="shrink-0"
                  >
                    Start
                  </StitchButton>
                </section>
              )}

              {/* Daily check-in, morning and night (ADR-030). It comes before the day. */}
              <div
                ref={checkinRef}
                id="daily-checkin"
                tabIndex={-1}
                onFocus={(e) => {
                  if (e.target === e.currentTarget) setCheckinExpandSignal((n) => n + 1);
                }}
                className="nb-flat scroll-mt-4 outline-none"
              >
                <DailyCheckinCard
                  date={selectedDate}
                  openNightSignal={nightSignal}
                  expandSignal={checkinExpandSignal}
                  habits={dailyHabits.map((h) => ({
                    id: h.id,
                    title: h.title,
                    color: h.color,
                    done: habitDone(h.id),
                  }))}
                  onToggleHabit={onQuickTickHabit}
                  onAddHabit={onQuickAddHabit}
                  showToast={showToast}
                  onStarsAwarded={() => {
                    void refreshCompanion();
                  }}
                  onOpenTrackers={() => onOpenSpace('energy-cycle', 'trackers')}
                  syncKey={checkinSyncKey}
                  onSaved={() => {
                    void onRefreshAll();
                  }}
                />
              </div>

              <WeekStrip
                selectedDate={selectedDate}
                todayDate={todayStr}
                onSelectDate={onSelectDate}
                openCount={(date) =>
                  (plannerData?.tasks ?? []).filter(
                    (t) => t.scheduledDate === date && t.status !== 'done'
                  ).length
                }
              />

              <DayTimeline
                selectedDate={selectedDate}
                todayDate={todayStr}
                blocks={plannerData ? plannerData.todayBlocks : null}
                dayTasks={taskSplit.day}
                overdueTasks={taskSplit.overdue}
                onToggleTask={onToggleTaskDone}
                onToggleBlock={handleToggleBlock}
                onAddTask={onQuickAddTask}
                onOpenPlanner={() => onOpenSpace('planner', 'today')}
              />
            </NotebookPage>

            <NotebookPage className="space-y-8">
              <AffirmationStickyNote
                selectedDate={selectedDate}
                affirmation={plannerData?.dailyPlan?.affirmation ?? ''}
                onSaved={onRefreshAll}
                showToast={showToast}
              />
              <TodayTiles
                financialHealth={financialHealth}
                discreteMode={discreteMode}
                habits={habitsTile}
                water={
                  plannerData
                    ? {
                        cups: plannerData.dailyPlan.hydrationCups,
                        target: plannerData.dailyPlan.hydrationTarget,
                      }
                    : null
                }
                steps={
                  energyData
                    ? {
                        steps: energyData.dailyLog?.steps ?? null,
                        goal: energyData.fitness?.settings.dailyStepGoal ?? 8000,
                      }
                    : null
                }
                sleep={
                  energyData
                    ? {
                        minutes: energyData.dailyLog?.sleepMinutes ?? null,
                        quality: energyData.dailyLog?.sleepMinutes
                          ? energyData.sleepQuality.label || null
                          : null,
                        energy: activeEnergy,
                      }
                    : null
                }
                onOpenSpace={onOpenSpace}
                onOpenQuickDeposit={onOpenQuickDeposit}
              />
              {/* New Year nudge: goals + letter to future me (ADR-032), Dec 26 – Jan 14 only */}
              <NewYearCard
                onOpenGoals={(year) => {
                  onOpenGoalsForYear?.(year);
                  onOpenSpace('planner', 'goals');
                }}
                showToast={showToast}
              />

              {isBelowLaptop && visionBoard}
              {companionData && (
                <ChestyStrip
                  data={companionData}
                  checkingIn={checkingIn}
                  sayHiLabel={sayHiOpensNight ? 'Night check-in (+5 ★)' : 'Say hi (+5 ★)'}
                  onSayHi={() => void handleChestyCheckin()}
                  onOpenCloset={() => setIsClosetOpen(true)}
                />
              )}
            </NotebookPage>

            <NotebookPage>
              <section aria-labelledby="overview-energy-heading">
                <div className="nb-section flex items-end justify-between gap-3">
                  <h3 id="overview-energy-heading" className="chest-section-title">
                    Energy &amp; cycle
                  </h3>
                  <button
                    type="button"
                    onClick={() => onOpenSpace('energy-cycle', 'dashboard')}
                    className="nb-link"
                  >
                    Open<span className="sr-only"> Energy &amp; Cycle</span>
                  </button>
                </div>
                <p className="mt-3 text-[14px] font-medium text-[var(--c-tertiary)]">
                  {cycleBadgeText}
                </p>
                <p className="mt-1 text-[14px] font-medium text-[var(--c-muted)]">
                  Focus budget today:{' '}
                  <span className="font-semibold text-[var(--c-tertiary)] tabular">
                    {formatSleepDuration(energyData?.recommendedCapacityMinutes ?? 180)}
                  </span>
                </p>
                {energyData?.fitness && (
                  <div className="mt-3">
                    <FitnessStreakChip
                      streak={energyData.fitness.streak}
                      onClick={() => onOpenSpace('energy-cycle', 'dashboard')}
                    />
                  </div>
                )}
                {discreteMode && (
                  <p className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--c-secondary-ink)]">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Discrete Mode is on: amounts and cycle labels stay hidden.</span>
                  </p>
                )}
              </section>
            </NotebookPage>
          </>
        )}
      </Notebook>

      <SundayResetModal
        open={isSundayModalOpen}
        onOpenChange={setIsSundayModalOpen}
        date={selectedDate}
        financialHealth={financialHealth}
        discreteMode={discreteMode}
        habitCompletionPct={habitsData?.analytics.momentumRings.last7DaysPct ?? 0}
        onCompleted={onRefreshAll}
        showToast={showToast}
      />

      {companionData && (
        <ChestyClosetModal
          open={isClosetOpen}
          onOpenChange={setIsClosetOpen}
          data={companionData}
          onUpdated={onCompanionUpdated}
          showToast={showToast}
        />
      )}
    </>
  );
};
