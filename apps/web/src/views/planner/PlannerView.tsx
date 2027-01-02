import React, { useMemo, useRef, useState } from 'react';
import {
  Cake,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  CheckCircle2,
  Circle,
  ListPlus,
  Target,
  Upload,
  X,
  Pencil,
  Check,
} from 'lucide-react';
import {
  SpacePage,
  DateBlock,
  StitchButton,
  StitchCard,
  StitchProgressTrack,
  StitchSegmented,
  TactilePushpin,
  WeekStrip,
} from '../../components/ui';
import { AffirmationStickyNote } from '../../components/AffirmationStickyNote';
import { BibleVerseCard } from '../../components/BibleVerseCard';
import { TaskRow, type TaskPatch } from '../../components/TaskRow';
import { HydrationGlass } from '../../components/HydrationGlass';
import { activityColor } from '@chestlist/domain/activityHues';
import { CategoryChip, CategoryPicker } from '../../components/CategoryPicker';
import { useActivityCategories } from '../../hooks/useActivityCategories';
import {
  calendarDay,
  canStarTask,
  isTopPriority,
  overdueLabel,
  splitTaskList,
  starPlace,
  starredPriority,
  taskDay,
  type TaskMove,
} from '@chestlist/domain/taskList';
import type { AccountWallet, Expense, PlannerTask } from '@chestlist/domain/types';
import { CompactFocusTimer } from '../../components/CompactFocusTimer';
import {
  friendlyDate,
  addCalendarDays,
  getManilaDateString,
  getManilaWeekBounds,
} from '@chestlist/domain/dates';
import { formatPHP } from '@chestlist/domain/money';
import { MAX_ICS_BYTES } from '@chestlist/domain/ics';
import type { YearlyHabitDashboard } from '@chestlist/domain/habits';
import {
  buildQuietFinanceMarkers,
  formatMinuteOfDay,
  LIFE_AREA_META,
  PRIORITY_META,
} from '@chestlist/domain/planner';
import {
  addTimeBlockToTasks,
  commitIcsImport,
  createPlannerProject,
  createPlannerTask,
  createTimeBlock,
  deletePlannerProject,
  setPlannerProjectGoal,
  deletePlannerTask,
  deleteTimeBlock,
  previewIcsImport,
  saveDailyPlan,
  updatePlannerTask,
  updateTimeBlock,
  type PlannerDashboardPayload,
} from '../../services/planner';
import type { MonthlyHabitsPayload } from '../../services/habits';
import type { CompassGoalsPayload } from '../../services/compass';
import type {
  ChecklistItem,
  DebtItem,
  ExternalCalendarEvent,
  IcsPreviewEvent,
  LifeArea,
  PlannerSubTab,
  SavingsGoal,
  TaskPriority,
  TreeIconPack,
} from '@chestlist/domain/types';
import { HabitsSubView } from './HabitsSubView';
import { GoogleCalendarCard } from './GoogleCalendarCard';
import { GoalsSubView } from './GoalsSubView';
import type { ReceiptLogInput } from './ReceiptScan';
import { DayTaskList } from './DayTaskList';
import { TimeGrid } from './TimeGrid';
import { MealsView } from './MealsView';
import { RoutinesCard } from './RoutinesCard';
import { cn } from '../../lib/cn';
import { inkSafeFill } from '@chestlist/domain/colorContrast';
import { ConfirmDeleteButton } from '../../components/ui/ConfirmDeleteButton';
import { PhoneFold } from '../../components/ui/PhoneFold';
import { PHONE_QUERY } from '../../hooks/useMediaQuery';

/** Same day in the month `delta` months away, clamped to that month's length (Jan 31 → Feb 28). */
function shiftMonth(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

const formatUtcDate = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });

/** Dot colour for a Google event: its calendar's colour from Google, else the theme accent. */
const googleColor = (e: ExternalCalendarEvent): string => e.color ?? 'var(--c-secondary)';

/** Small leading mark: a cake for birthdays, a colour dot for everything else. */
const GoogleEventMark: React.FC<{ event: ExternalCalendarEvent }> = ({ event }) =>
  event.kind === 'birthday' ? (
    <Cake
      className="inline w-3 h-3 shrink-0 -mt-0.5"
      style={{ color: googleColor(event) }}
      aria-label="Birthday"
    />
  ) : (
    <span
      aria-hidden="true"
      className="inline-block w-2 h-2 rounded-full shrink-0"
      style={{ backgroundColor: googleColor(event) }}
    />
  );

/** Time label for a read-only Google Calendar event on one day. */
function googleEventTime(e: ExternalCalendarEvent): string {
  if (e.allDay) return 'All day';
  if (e.startMinute != null) return formatMinuteOfDay(e.startMinute);
  return e.endMinute != null ? `Until ${formatMinuteOfDay(e.endMinute)}` : 'All day';
}

interface PlannerViewProps {
  activeSubTab: PlannerSubTab;
  onSubTabChange: (tab: PlannerSubTab) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  discreteMode: boolean;
  treeIconPack?: TreeIconPack;
  showFinanceOnCalendar: boolean;
  onToggleFinanceOnCalendar: (enabled: boolean) => void;
  data: PlannerDashboardPayload | null;
  checklistItems: ChecklistItem[];
  debts: DebtItem[];
  savingsGoals: SavingsGoal[];
  habitsYear: number;
  habitsMonth: number;
  onChangeHabitsYearMonth: (year: number, month: number) => void;
  habitsData: MonthlyHabitsPayload | null;
  yearlyHabitsData: YearlyHabitDashboard | null;
  loadingYearlyHabits: boolean;
  onLoadYearlyHabits: (year: number) => Promise<void>;
  onRefreshHabits: () => Promise<void>;
  goalsYear: number;
  onChangeGoalsYear: (year: number) => void;
  compassData: CompassGoalsPayload | null;
  onRefreshCompass: () => Promise<void>;
  onRefreshPlanner: () => Promise<void>;
  onRefreshChecklist: () => Promise<void>;
  onJumpToFinances: (subTab: 'savings' | 'debt-wallet') => void;
  showToast?: (message: string) => void;
  /** Meals tab (ADR-063): Food expenses fill the meal slots; bought groceries log as one expense. */
  expenses?: Expense[];
  onLogGroceries?: (input: { title: string; amountCentavos: number }) => Promise<void>;
  /** Wallets for the receipt scan, and how a checked receipt is logged (ADR-063). */
  accounts?: AccountWallet[];
  onLogReceipt?: (input: ReceiptLogInput) => Promise<void>;
}

const PLANNER_PANEL_ID = 'planner-subtab-panel';
const PLANNER_TABS = [
  { value: 'today', label: 'Today' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'habits', label: 'Habits' },
  { value: 'goals', label: 'Goals' },
  { value: 'meals', label: 'Meals' },
];
const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PRIORITY_ORDER: readonly TaskPriority[] = ['very_high', 'high', 'medium', 'low'];

function timeStringToMinutes(val: string): number {
  const [hStr, mStr] = val.split(':');
  return Math.max(0, Math.min(1439, Number(hStr || 0) * 60 + Number(mStr || 0)));
}

function minutesToTimeString(min: number): string {
  const safe = Math.max(0, Math.min(1439, Math.round(min)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  activeSubTab,
  onSubTabChange,
  selectedDate,
  onSelectDate,
  discreteMode,
  treeIconPack = 'botanical',
  showFinanceOnCalendar,
  onToggleFinanceOnCalendar,
  data,
  debts,
  savingsGoals,
  habitsYear,
  habitsMonth,
  onChangeHabitsYearMonth,
  habitsData,
  yearlyHabitsData,
  loadingYearlyHabits,
  onLoadYearlyHabits,
  onRefreshHabits,
  goalsYear,
  onChangeGoalsYear,
  compassData,
  onRefreshCompass,
  onRefreshPlanner,
  onJumpToFinances,
  showToast,
  expenses,
  onLogGroceries,
  accounts,
  onLogReceipt,
}) => {
  // Add Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('high');
  const [taskTopThree, setTaskTopThree] = useState(false);
  const [taskEstimate, setTaskEstimate] = useState('');
  const [taskProjectId, setTaskProjectId] = useState<string>('');
  const [taskCategory, setTaskCategory] = useState<string>('General');
  const { categories, reload: reloadCategories } = useActivityCategories();
  const [blockCategory, setBlockCategory] = useState<string | null>(null);
  const [editBlockCategory, setEditBlockCategory] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [addingTask, setAddingTask] = useState(false);

  // Add Time Block form state
  const [blockTitle, setBlockTitle] = useState('');
  const [blockStart, setBlockStart] = useState('09:00');
  const [blockEnd, setBlockEnd] = useState('10:00');
  const [blockPriority, setBlockPriority] = useState<TaskPriority>('high');
  const [addingBlock, setAddingBlock] = useState(false);

  // Inline Edit Time Block state
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [taskDetailsOpen, setTaskDetailsOpen] = useState(false);
  const [blockFormOpen, setBlockFormOpen] = useState(false);
  const [blockView, setBlockView] = useState<'grid' | 'list'>(() =>
    window.matchMedia?.(PHONE_QUERY).matches ? 'list' : 'grid'
  );
  const [editBlockTitle, setEditBlockTitle] = useState('');
  const [editBlockStart, setEditBlockStart] = useState('09:00');
  const [editBlockEnd, setEditBlockEnd] = useState('10:00');
  const [editBlockPriority, setEditBlockPriority] = useState<TaskPriority>('high');
  const [savingBlockEdit, setSavingBlockEdit] = useState(false);
  const [listingBlockId, setListingBlockId] = useState<string | null>(null);

  // Daily Plan form state (Hydration, Notes, End-of-Day; Daily Affirmation is handled by AffirmationStickyNote)
  const [hydrationTarget, setHydrationTarget] = useState(8);
  const [hydrationCups, setHydrationCups] = useState(0);
  const hydrationSaveTimer = useRef<number | null>(null);
  const [hydrationPending, setHydrationPending] = useState(false);
  const [dailyNotes, setDailyNotes] = useState('');
  const [eodWin, setEodWin] = useState('');
  const [eodGratitude, setEodGratitude] = useState('');
  const [eodTomorrowPlan, setEodTomorrowPlan] = useState('');
  const [savingDailyPlan, setSavingDailyPlan] = useState(false);

  // Google Calendar connection panel (read-only feed, ADR-028)
  const [googlePanelOpen, setGooglePanelOpen] = useState(false);
  const googleEvents = data?.googleEvents ?? [];
  const googleConnected = Boolean(data?.googleCalendar?.connected);

  // Calendar sub-view state
  const [calendarMode, setCalendarMode] = useState<'week' | 'month'>('week');
  const [activeQueue, setActiveQueue] = useState<'today' | 'yesterday' | 'overdue' | 'inbox'>(
    'today'
  );

  // Lightweight .ics Calendar Import state (ADR-022)
  const icsInputRef = useRef<HTMLInputElement>(null);
  const [icsRawText, setIcsRawText] = useState<string | null>(null);
  const [icsPreviewEvents, setIcsPreviewEvents] = useState<IcsPreviewEvent[]>([]);
  const [icsSelectedUids, setIcsSelectedUids] = useState<Set<string>>(() => new Set());
  const [icsWarnings, setIcsWarnings] = useState<string[]>([]);
  const [icsError, setIcsError] = useState<string | null>(null);
  const [icsBusy, setIcsBusy] = useState(false);

  // New Project form state
  const [projectTitle, setProjectTitle] = useState('');
  const [projectArea, setProjectArea] = useState<LifeArea>('career');
  const [projectTargetDate, setProjectTargetDate] = useState('');
  const [projectGoalId, setProjectGoalId] = useState('');
  const [addingProject, setAddingProject] = useState(false);

  const handleIcsFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIcsError(null);
    setIcsWarnings([]);

    if (file.size > MAX_ICS_BYTES) {
      setIcsError('Calendar file is over 1 MB. Export one term or month instead.');
      return;
    }

    setIcsBusy(true);
    try {
      const text = await file.text();
      const preview = await previewIcsImport(text, selectedDate);
      if (preview.events.length === 0) {
        setIcsError('No calendar events were found inside that .ics file.');
        setIcsRawText(null);
        setIcsPreviewEvents([]);
        return;
      }
      setIcsRawText(text);
      setIcsPreviewEvents(preview.events);
      setIcsSelectedUids(new Set(preview.events.map((ev) => ev.externalIcsUid)));
      setIcsWarnings(preview.warnings);
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Could not read that .ics file.');
    } finally {
      setIcsBusy(false);
    }
  };

  const handleToggleIcsUid = (uid: string) => {
    setIcsSelectedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleConfirmIcsImport = async () => {
    if (!icsRawText || icsSelectedUids.size === 0) return;
    setIcsBusy(true);
    setIcsError(null);
    try {
      const res = await commitIcsImport({
        icsContent: icsRawText,
        referenceDate: selectedDate,
        selectedUids: Array.from(icsSelectedUids),
      });
      setIcsRawText(null);
      setIcsPreviewEvents([]);
      setIcsSelectedUids(new Set());
      setIcsWarnings([]);
      await onRefreshPlanner();
      showToast?.(
        res.importedCount > 0
          ? `Added ${res.importedCount} calendar ${res.importedCount === 1 ? 'block' : 'blocks'}${res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} already on calendar)` : ''}.`
          : 'All selected events were already on your calendar.'
      );
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Could not save imported blocks.');
    } finally {
      setIcsBusy(false);
    }
  };

  const dailyPlanSyncKey = data?.dailyPlan
    ? `${data.dailyPlan.planDate}:${data.dailyPlan.updatedAt}`
    : '';
  const [lastPlanSyncKey, setLastPlanSyncKey] = useState<string>('');
  const [lastPlanDate, setLastPlanDate] = useState<string>('');
  if (data?.dailyPlan && dailyPlanSyncKey !== lastPlanSyncKey) {
    setLastPlanSyncKey(dailyPlanSyncKey);
    const dp = data.dailyPlan;
    if (dp.planDate !== lastPlanDate) {
      setLastPlanDate(dp.planDate);
      setDailyNotes(dp.dailyNotes || '');
      setEodWin(dp.eodWin || '');
      setEodGratitude(dp.eodGratitude || '');
      setEodTomorrowPlan(dp.eodTomorrowPlan || '');
    }
    setHydrationTarget(dp.hydrationTarget || 8);
    if (!hydrationPending) setHydrationCups(dp.hydrationCups || 0);
  }

  // Quiet Cross-Space Finance Markers (ADR-022)
  const financeMarkers = useMemo(() => {
    if (!showFinanceOnCalendar) return [];
    return buildQuietFinanceMarkers({ debts, savingsGoals });
  }, [showFinanceOnCalendar, debts, savingsGoals]);

  const { weekStart } = useMemo(() => getManilaWeekBounds(selectedDate), [selectedDate]);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addCalendarDays(weekStart, i)),
    [weekStart]
  );

  // Monthly Calendar cells for selectedDate's month
  const monthGrid = useMemo(() => {
    const year = Number(selectedDate.slice(0, 4));
    const month = Number(selectedDate.slice(5, 7));
    const firstDayOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstWeekdayMondayBased = (firstDayOfMonth.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
    const cells: Array<{ date: string | null; dayNum?: number; isSunday?: boolean }> = [];
    for (let i = 0; i < firstWeekdayMondayBased; i++) cells.push({ date: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const date = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
      cells.push({ date, dayNum: d, isSunday: dow === 0 });
    }
    return { year, month, cells };
  }, [selectedDate]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskTitle.trim();
    if (!trimmed || addingTask) return;
    const star =
      taskTopThree &&
      canStarTask(data?.tasks ?? [], {
        id: '',
        isTopThree: false,
        scheduledDate: selectedDate,
        dueDate: selectedDate,
      });
    setAddingTask(true);
    try {
      await createPlannerTask({
        title: trimmed,
        category: taskCategory,
        priority: star ? starredPriority(taskPriority) : taskPriority,
        isTopThree: star,
        scheduledDate: selectedDate,
        dueDate: selectedDate,
        estimatedMinutes: taskEstimate.trim()
          ? Math.max(5, Math.min(360, Number(taskEstimate) || 30))
          : null,
        projectId: taskProjectId || null,
      });
      setTaskTitle('');
      await onRefreshPlanner();
      showToast?.(
        taskTopThree && !star
          ? 'Task added. You already have 3 in your Top 3, so it wasn’t starred.'
          : 'Task added to your plan.'
      );
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not add task.');
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleTask = async (id: string, currentStatus: string) => {
    try {
      await updatePlannerTask(id, {
        status: currentStatus === 'done' ? 'not_started' : 'done',
      });
      await onRefreshPlanner();
    } catch {
      showToast?.('Could not update task.');
    }
  };

  const handleToggleStar = async (task: PlannerTask) => {
    const tasks = data?.tasks ?? [];
    const priority = starredPriority(task.priority);
    try {
      if (!canStarTask(tasks, task)) {
        // A 4th star: it becomes High and waits right below the starred ones (ADR-083).
        if (!isTopPriority(task)) {
          await updatePlannerTask(task.id, { priority });
          await onRefreshPlanner();
        }
        showToast?.(
          'You already have 3 stars, so this one is High priority, listed after the starred tasks.'
        );
        return;
      }
      await updatePlannerTask(
        task.id,
        task.isTopThree
          ? { isTopThree: false }
          : { isTopThree: true, priority, sortOrder: starPlace(tasks, task) }
      );
      await onRefreshPlanner();
    } catch {
      showToast?.('Could not update your Top 3.');
    }
  };

  const handleArrangeTasks = async (moves: TaskMove[]) => {
    try {
      await Promise.all(moves.map(({ id, ...patch }) => updatePlannerTask(id, patch)));
      const changed = moves.find((m) => m.priority);
      if (changed?.priority) {
        const title = data?.tasks.find((t) => t.id === changed.id)?.title ?? 'Task';
        showToast?.(`${title} is now ${PRIORITY_META[changed.priority].shortLabel}.`);
      }
    } catch {
      showToast?.('Could not save the new order. Try again.');
    }
    await onRefreshPlanner();
  };

  const handleUpdateTask = async (task: PlannerTask, patch: TaskPatch): Promise<boolean> => {
    // Moving a starred task onto a day that already has 3 stars unstars it.
    const movedDay = patch.scheduledDate !== undefined && patch.scheduledDate !== taskDay(task);
    const dayIsFull =
      movedDay && !canStarTask(data?.tasks ?? [], { ...task, isTopThree: false, ...patch });
    // A star means top priority, so lowering the priority takes the star off.
    const lowered =
      patch.priority !== undefined &&
      patch.priority !== task.priority &&
      !isTopPriority({ priority: patch.priority });
    const keepStar = !task.isTopThree || (!dayIsFull && !lowered);
    try {
      await updatePlannerTask(task.id, keepStar ? patch : { ...patch, isTopThree: false });
      await onRefreshPlanner();
      showToast?.(
        keepStar
          ? 'Task updated.'
          : dayIsFull
            ? 'Task updated. That day already has 3 stars, so it was unstarred.'
            : 'Task updated. It is no longer High, so it was unstarred.'
      );
      return true;
    } catch {
      showToast?.('Could not update task.');
      return false;
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await deletePlannerTask(id);
      await onRefreshPlanner();
      showToast?.('Task removed.');
    } catch {
      showToast?.('Could not remove task.');
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = blockTitle.trim();
    const startMinute = timeStringToMinutes(blockStart);
    const endMinute = timeStringToMinutes(blockEnd);
    if (!trimmed || endMinute <= startMinute) {
      showToast?.('Pick an end time after the start time.');
      return;
    }
    setAddingBlock(true);
    try {
      await createTimeBlock({
        planDate: selectedDate,
        taskId: null,
        title: trimmed,
        lifeArea: null,
        category: blockCategory,
        priority: blockPriority,
        startMinute,
        endMinute,
        color: PRIORITY_META[blockPriority].dotColor,
        source: 'manual',
        isCompleted: false,
        addToTasks: true,
      });
      setBlockTitle('');
      await onRefreshPlanner();
      showToast?.('Added to your time plan and tasks.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not add time block.');
    } finally {
      setAddingBlock(false);
    }
  };

  const handleListBlock = async (id: string) => {
    setListingBlockId(id);
    try {
      await addTimeBlockToTasks(id);
      await onRefreshPlanner();
      showToast?.('Added to your tasks.');
    } catch {
      showToast?.('Could not add it to your tasks. Try again.');
    } finally {
      setListingBlockId(null);
    }
  };

  const startEditBlock = (block: {
    id: string;
    title: string;
    startMinute: number;
    endMinute: number;
    priority: TaskPriority;
    category?: string | null;
  }) => {
    setEditingBlockId(block.id);
    setEditBlockTitle(block.title);
    setEditBlockStart(minutesToTimeString(block.startMinute));
    setEditBlockEnd(minutesToTimeString(block.endMinute));
    setEditBlockPriority(block.priority);
    setEditBlockCategory(block.category ?? null);
  };

  const handleSaveBlockEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const trimmed = editBlockTitle.trim();
    const startMinute = timeStringToMinutes(editBlockStart);
    const endMinute = timeStringToMinutes(editBlockEnd);
    if (!trimmed || endMinute <= startMinute) {
      showToast?.('Pick an end time after the start time.');
      return;
    }
    setSavingBlockEdit(true);
    try {
      await updateTimeBlock(id, {
        title: trimmed,
        startMinute,
        endMinute,
        priority: editBlockPriority,
        category: editBlockCategory,
        color: PRIORITY_META[editBlockPriority].dotColor,
      });
      setEditingBlockId(null);
      await onRefreshPlanner();
      showToast?.('Time block updated.');
    } catch {
      showToast?.('Could not update time block.');
    } finally {
      setSavingBlockEdit(false);
    }
  };

  // Water: the glass updates instantly; quick taps are saved once, 600 ms after the last tap,
  // without reloading the whole Planner (that reload used to reset the count mid-tap).
  const handleSetHydration = (nextCups: number) => {
    setHydrationCups(nextCups);
    setHydrationPending(true);
    if (hydrationSaveTimer.current) window.clearTimeout(hydrationSaveTimer.current);
    const date = selectedDate;
    const target = hydrationTarget;
    hydrationSaveTimer.current = window.setTimeout(() => {
      hydrationSaveTimer.current = null;
      saveDailyPlan(date, { hydrationCups: nextCups, hydrationTarget: target })
        .catch(() => showToast?.('Could not save your water. Tap again to retry.'))
        .finally(() => setHydrationPending(false));
    }, 600);
  };

  const handleSaveReflection = async () => {
    setSavingDailyPlan(true);
    try {
      await saveDailyPlan(selectedDate, {
        hydrationTarget,
        hydrationCups,
        dailyNotes,
        eodWin,
        eodGratitude,
        eodTomorrowPlan,
      });
      await onRefreshPlanner();
      showToast?.('Daily notes & reflection saved.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save daily reflection.');
    } finally {
      setSavingDailyPlan(false);
    }
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = projectTitle.trim();
    if (!trimmed || addingProject) return;
    setAddingProject(true);
    try {
      await createPlannerProject({
        title: trimmed,
        lifeArea: projectArea,
        color: LIFE_AREA_META[projectArea].color,
        targetDate: projectTargetDate || null,
        goalId: projectGoalId || null,
      });
      setProjectTitle('');
      setProjectTargetDate('');
      setProjectGoalId('');
      await onRefreshPlanner();
      showToast?.('Project created.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setAddingProject(false);
    }
  };

  // Goals a project can serve: this year's goals that aren't finished yet, plus any already linked.
  const linkedGoalIds = new Set((data?.projects ?? []).map((p) => p.goalId).filter(Boolean));
  const goalOptions = (compassData?.goals ?? []).filter(
    (g) => g.status !== 'achieved' || linkedGoalIds.has(g.id)
  );

  const realToday = getManilaDateString();
  const { day: todayTasks, overdue: overdueTasks } = useMemo(
    () => splitTaskList(data?.tasks ?? [], selectedDate, realToday),
    [data?.tasks, selectedDate, realToday]
  );
  // Filter chips: only categories used by the day's tasks (ADR-048).
  const categoryOptions = useMemo(() => {
    const used = [...new Set(todayTasks.map((t) => t.category).filter(Boolean))];
    return ['All', ...used];
  }, [todayTasks]);
  const shownTasks =
    categoryFilter === 'All' ? todayTasks : todayTasks.filter((t) => t.category === categoryFilter);
  const taskRowHandlers = {
    onToggleDone: (t: PlannerTask) => void handleToggleTask(t.id, t.status),
    onToggleStar: (t: PlannerTask) => void handleToggleStar(t),
    onSave: handleUpdateTask,
    onDelete: (t: PlannerTask) => void handleDeleteTask(t.id),
    categories,
    onCategoryCreated: reloadCategories,
  };

  const taskIds = useMemo(() => new Set((data?.tasks ?? []).map((t) => t.id)), [data?.tasks]);
  const queueTasks = data?.queues?.[activeQueue] ?? [];

  const doneCount = todayTasks.filter((t) => t.status === 'done').length;
  const topThree = todayTasks.filter((t) => t.isTopThree);
  const plannedMinutes = (data?.todayBlocks ?? []).reduce(
    (sum, b) => sum + (b.endMinute - b.startMinute),
    0
  );

  return (
    <SpacePage
      title="Planner"
      icon="calendar"
      tabs={PLANNER_TABS}
      activeTab={activeSubTab}
      onTabChange={(v) => onSubTabChange(v as PlannerSubTab)}
      tabsLabel="Planner sections"
      panelId={PLANNER_PANEL_ID}
    >
      {/* SUB-TAB 1: TODAY, the day and its list on the left, its hours on the right (ADR-082) */}
      {activeSubTab === 'today' && (
        <div className="at-stack at-stack--pair">
          <div className="at-stack">
            <div className="chest-panel-lead at-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <div className="flex items-center gap-4">
                  <DateBlock date={selectedDate} />
                  <h2
                    className="font-display text-[24px] font-medium leading-tight text-[var(--c-tertiary)] sm:text-[28px]"
                    aria-live="polite"
                  >
                    {friendlyDate(selectedDate)}
                  </h2>
                </div>
                <div className="flex items-center gap-0.5 max-sm:w-full">
                  <button
                    type="button"
                    aria-label="Previous week"
                    onClick={() => onSelectDate(addCalendarDays(selectedDate, -7))}
                    className="chest-icon-action"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <label htmlFor="planner-date-picker" className="sr-only">
                    Planning date
                  </label>
                  <input
                    id="planner-date-picker"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => e.target.value && onSelectDate(e.target.value)}
                    className="chest-input min-h-11 px-3 text-[13px] font-medium tabular max-sm:min-w-0 max-sm:flex-1"
                  />
                  <button
                    type="button"
                    aria-label="Next week"
                    onClick={() => onSelectDate(addCalendarDays(selectedDate, 7))}
                    className="chest-icon-action"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {selectedDate !== realToday && (
                    <StitchButton size="sm" variant="ghost" onClick={() => onSelectDate(realToday)}>
                      Today
                    </StitchButton>
                  )}
                </div>
              </div>
              <WeekStrip
                selectedDate={selectedDate}
                todayDate={realToday}
                onSelectDate={onSelectDate}
                openCount={(date) =>
                  (data?.tasks ?? []).filter((t) => t.scheduledDate === date && t.status !== 'done')
                    .length
                }
              />
            </div>

            <section aria-labelledby="day-tasks-heading" className="sk-card at-card">
              <h3 id="day-tasks-heading" className="chest-section-title mb-3">
                Tasks
              </h3>
              <form onSubmit={handleAddTask}>
                <div className="sk-well flex items-center gap-2 rounded-[18px] p-2.5">
                  <input
                    id="new-task-title"
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="What needs doing?"
                    aria-label="New task title"
                    className="chest-input min-h-11 px-3.5 py-2 text-[15px] min-w-0 flex-1"
                  />
                  <StitchButton type="submit" disabled={addingTask || !taskTitle.trim()}>
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>
                      Add<span className="sr-only"> task</span>
                    </span>
                  </StitchButton>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <button
                    type="button"
                    aria-expanded={taskDetailsOpen}
                    aria-controls="new-task-details"
                    onClick={() => setTaskDetailsOpen((open) => !open)}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-[var(--c-tertiary)] pointer-coarse:min-h-11"
                  >
                    <ChevronDown
                      className={cn('h-4 w-4', taskDetailsOpen && 'rotate-180')}
                      aria-hidden="true"
                    />
                    Task details
                  </button>
                  <p className="text-[13px] font-medium text-[var(--c-muted)] tabular">
                    {doneCount} of {todayTasks.length} done
                    {topThree.length > 0 &&
                      `, top 3: ${topThree.filter((t) => t.status === 'done').length} of ${topThree.length}`}
                  </p>
                </div>
                <div id="new-task-details" hidden={!taskDetailsOpen} className="at-rule pb-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      aria-label="Task priority"
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                      className="chest-input min-h-[42px] pointer-coarse:min-h-11 px-3 py-1.5 text-[13px]"
                    >
                      <option value="very_high">Urgent</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                    <CategoryPicker
                      label="Task category"
                      value={taskCategory}
                      onChange={(v) => setTaskCategory(v ?? 'General')}
                      categories={categories}
                      onCreated={reloadCategories}
                    />
                    <label className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--c-muted)]">
                      <span>Takes</span>
                      <input
                        type="number"
                        min={5}
                        max={360}
                        value={taskEstimate}
                        onChange={(e) => setTaskEstimate(e.target.value)}
                        placeholder="optional"
                        className="chest-input min-h-[42px] pointer-coarse:min-h-11 w-[104px] px-3 py-1.5 text-[13px] tabular"
                      />
                      <span>min</span>
                    </label>

                    {(data?.projects ?? []).length > 0 && (
                      <select
                        aria-label="Link project"
                        value={taskProjectId}
                        onChange={(e) => setTaskProjectId(e.target.value)}
                        className="chest-input min-h-[42px] pointer-coarse:min-h-11 px-3 py-1.5 text-[13px]"
                      >
                        <option value="">No project</option>
                        {(data?.projects ?? []).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}

                    <label className="inline-flex items-center gap-1.5 min-h-[42px] pointer-coarse:min-h-11 text-[13px] font-semibold text-[var(--c-tertiary)] cursor-pointer sm:ml-auto">
                      <input
                        type="checkbox"
                        checked={taskTopThree}
                        onChange={(e) => setTaskTopThree(e.target.checked)}
                        className="accent-[var(--c-primary-btn)]"
                      />
                      <span>Top 3</span>
                    </label>
                  </div>
                </div>
              </form>

              {categoryOptions.length > 2 && (
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Filter tasks by category"
                >
                  {categoryOptions.map((c) => {
                    const count =
                      c === 'All'
                        ? todayTasks.length
                        : todayTasks.filter((t) => t.category === c).length;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategoryFilter(c)}
                        aria-pressed={categoryFilter === c}
                        className={cn(
                          'min-h-9 cursor-pointer rounded-[11px] px-3 text-[13px] font-semibold pointer-coarse:min-h-11',
                          categoryFilter === c
                            ? 'at-picked text-[var(--c-tertiary)]'
                            : 'text-[var(--c-muted)] hover:text-[var(--c-tertiary)]'
                        )}
                      >
                        {c} <span className="tabular">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {todayTasks.length === 0 ? (
                <p className="py-4 text-[14px] font-medium text-[var(--c-muted)]">
                  No tasks for {friendlyDate(selectedDate)} yet. Add one above and star up to 3.
                </p>
              ) : shownTasks.length === 0 ? (
                <p className="py-4 text-[14px] font-medium text-[var(--c-muted)]">
                  No {categoryFilter} tasks on this day.{' '}
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('All')}
                    className="underline font-semibold text-[var(--c-primary-ink)] cursor-pointer"
                  >
                    Show all
                  </button>
                </p>
              ) : (
                <DayTaskList
                  key={selectedDate}
                  label={`Tasks for ${friendlyDate(selectedDate)}`}
                  tasks={shownTasks}
                  topThree={topThree}
                  canArrange={categoryFilter === 'All'}
                  onArrange={handleArrangeTasks}
                  rowProps={taskRowHandlers}
                />
              )}
            </section>

            {overdueTasks.length > 0 && (
              <section aria-labelledby="overdue-tasks-title" className="sk-card at-card">
                <div className="at-rule pb-2 flex items-baseline justify-between gap-3">
                  <h3 id="overdue-tasks-title" className="chest-section-title">
                    Left from before
                  </h3>
                  <span className="text-[13px] font-medium text-[var(--c-muted)] tabular">
                    {overdueTasks.length} not done yet
                  </span>
                </div>
                <ul>
                  {overdueTasks.map((task) => (
                    <TaskRow
                      key={`${task.id}-${task.status}-${task.isTopThree}`}
                      task={task}
                      {...taskRowHandlers}
                      overdueText={overdueLabel(taskDay(task) ?? realToday, realToday)}
                      onMoveToToday={(t) =>
                        void handleUpdateTask(t, {
                          scheduledDate: realToday,
                          dueDate: realToday,
                        })
                      }
                    />
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="water-heading" className="sk-card at-card space-y-3">
              <h3 id="water-heading" className="chest-section-title">
                Water
              </h3>
              <HydrationGlass
                cups={hydrationCups}
                target={hydrationTarget}
                onChange={handleSetHydration}
              />
            </section>

            <RoutinesCard date={selectedDate} showToast={showToast} />
            <PhoneFold label="Focus timer" kind="more">
              <CompactFocusTimer
                selectedDate={selectedDate}
                todayBlocks={data?.todayBlocks ?? []}
                todayTasks={todayTasks}
                sessions={data?.focusSessions ?? []}
                plannedVsActual={data?.plannedVsActual ?? null}
                onRefreshPlanner={onRefreshPlanner}
                showToast={showToast}
              />
            </PhoneFold>
          </div>

          <div className="at-stack">
            <section aria-labelledby="time-plan-heading" className="sk-card at-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="time-plan-heading" className="chest-section-title">
                    Time plan
                  </h2>
                  <p className="text-[13px] font-medium text-[var(--c-muted)] tabular">
                    {plannedMinutes >= 60 && `${Math.floor(plannedMinutes / 60)}h `}
                    {(plannedMinutes % 60 > 0 || plannedMinutes === 0) &&
                      `${plannedMinutes % 60}m `}
                    planned
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {/* Grid (like a real day planner) or list with edit controls (ADR-055) */}
                  <StitchSegmented<'grid' | 'list'>
                    ariaLabel="Show time blocks as"
                    value={blockView}
                    onValueChange={setBlockView}
                    options={[
                      { value: 'grid', label: 'Grid' },
                      { value: 'list', label: 'List' },
                    ]}
                  />
                  <StitchButton
                    size="sm"
                    variant="ghost"
                    aria-expanded={blockFormOpen}
                    aria-controls="add-time-block"
                    onClick={() => setBlockFormOpen((open) => !open)}
                  >
                    {blockFormOpen ? (
                      <X className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                    {blockFormOpen ? 'Close' : 'Add block'}
                  </StitchButton>
                </div>
              </div>

              <form
                id="add-time-block"
                hidden={!blockFormOpen}
                onSubmit={handleAddBlock}
                className="at-rule space-y-3 pb-5"
              >
                <input
                  type="text"
                  value={blockTitle}
                  onChange={(e) => setBlockTitle(e.target.value)}
                  placeholder="What is this time for?"
                  aria-label="Time block title"
                  className="chest-input min-h-11 px-3.5 py-2 text-[15px] w-full"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="min-w-0 space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                      Start
                    </span>
                    <input
                      type="time"
                      value={blockStart}
                      onChange={(e) => setBlockStart(e.target.value)}
                      aria-label="Start time"
                      className="chest-input min-h-11 w-full px-3 py-2 text-[14px] tabular"
                    />
                  </label>
                  <label className="min-w-0 space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">End</span>
                    <input
                      type="time"
                      value={blockEnd}
                      onChange={(e) => setBlockEnd(e.target.value)}
                      aria-label="End time"
                      className="chest-input min-h-11 w-full px-3 py-2 text-[14px] tabular"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={blockPriority}
                    onChange={(e) => setBlockPriority(e.target.value as TaskPriority)}
                    aria-label="Block priority"
                    className="chest-input min-h-[42px] pointer-coarse:min-h-11 px-3 py-1.5 text-[13px]"
                  >
                    <option value="very_high">Urgent</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <CategoryPicker
                    label="Time block category"
                    value={blockCategory}
                    onChange={setBlockCategory}
                    categories={categories}
                    onCreated={reloadCategories}
                    allowNone
                  />
                  <StitchButton
                    type="submit"
                    disabled={addingBlock || !blockTitle.trim()}
                    className="ml-auto max-sm:w-full"
                  >
                    Add block
                  </StitchButton>
                </div>
              </form>

              {blockView === 'list' && googleEvents.some((e) => e.date === selectedDate) && (
                <div className="space-y-1.5">
                  <p className="text-[13px] font-semibold text-[var(--c-muted)] flex items-center gap-1">
                    <CalendarDays className="w-3 h-3 text-[var(--c-secondary-ink)]" />
                    From Google Calendar
                  </p>
                  {googleEvents
                    .filter((e) => e.date === selectedDate)
                    .map((e) => (
                      <div
                        key={e.id}
                        className="rounded-[12px] px-3 py-2 bg-[var(--c-card-pure)] border border-dashed border-[var(--c-secondary)]/60 flex items-center justify-between gap-2"
                        style={{ borderLeft: `4px solid ${googleColor(e)}` }}
                      >
                        <span className="text-xs font-semibold text-[var(--c-tertiary)] truncate flex items-center gap-1.5 min-w-0">
                          <GoogleEventMark event={e} />
                          <span className="truncate">
                            {e.title}
                            {e.location && (
                              <span className="font-semibold text-[var(--c-muted)]">
                                , {e.location}
                              </span>
                            )}
                            {e.calendarName && (
                              <span className="font-semibold text-[var(--c-muted)]">
                                , {e.calendarName}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="text-[12px] font-semibold tabular-numbers text-[var(--c-secondary-ink)] shrink-0">
                          {googleEventTime(e)}
                          {e.startMinute != null && e.endMinute != null
                            ? `–${formatMinuteOfDay(e.endMinute)}`
                            : ''}
                        </span>
                      </div>
                    ))}
                </div>
              )}

              {blockView === 'grid' ? (
                <TimeGrid
                  blocks={data?.todayBlocks ?? []}
                  googleEvents={googleEvents.filter((e) => e.date === selectedDate)}
                  isToday={selectedDate === getManilaDateString()}
                  onEditBlock={(b) => {
                    setBlockView('list');
                    startEditBlock(b);
                  }}
                  onMoveBlock={(b, startMinute, endMinute) => {
                    void (async () => {
                      try {
                        await updateTimeBlock(b.id, { startMinute, endMinute });
                        await onRefreshPlanner();
                        showToast?.(`Moved ${b.title} to ${formatMinuteOfDay(startMinute)}.`);
                      } catch {
                        showToast?.('Could not move that block. Try again.');
                      }
                    })();
                  }}
                />
              ) : (data?.todayBlocks ?? []).length === 0 ? (
                <p className="py-4 text-[14px] font-medium text-[var(--c-muted)]">
                  No blocks yet for {friendlyDate(selectedDate)}.
                </p>
              ) : (
                <div className="space-y-2">
                  {(data?.todayBlocks ?? []).map((block) => {
                    const isEditing = editingBlockId === block.id;
                    if (isEditing) {
                      return (
                        <div key={block.id} className="at-rule bg-[var(--c-soft)]/60 p-3">
                          <form
                            onSubmit={(e) => void handleSaveBlockEdit(e, block.id)}
                            className="space-y-2.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editBlockTitle}
                              onChange={(e) => setEditBlockTitle(e.target.value)}
                              aria-label="Edit time block title"
                              className="w-full chest-input px-3 py-2 text-xs font-semibold"
                            />
                            <CategoryPicker
                              label="Edit time block category"
                              value={editBlockCategory}
                              onChange={setEditBlockCategory}
                              categories={categories}
                              onCreated={reloadCategories}
                              allowNone
                            />
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              <input
                                type="time"
                                value={editBlockStart}
                                onChange={(e) => setEditBlockStart(e.target.value)}
                                aria-label="Edit start time"
                                className="w-full min-w-[116px] chest-input px-2.5 py-1.5 text-xs tabular-numbers"
                              />
                              <input
                                type="time"
                                value={editBlockEnd}
                                onChange={(e) => setEditBlockEnd(e.target.value)}
                                aria-label="Edit end time"
                                className="w-full min-w-[116px] chest-input px-2.5 py-1.5 text-xs tabular-numbers"
                              />
                              <select
                                value={editBlockPriority}
                                onChange={(e) =>
                                  setEditBlockPriority(e.target.value as TaskPriority)
                                }
                                aria-label="Edit block priority"
                                className="col-span-2 sm:col-span-1 w-full chest-input px-2.5 py-1.5 text-xs"
                              >
                                <option value="very_high">Urgent</option>
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                              </select>
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingBlockId(null)}
                                className="px-2.5 py-1.5 rounded-[9px] text-xs font-medium text-[var(--c-muted)] hover:bg-[var(--c-soft)] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <StitchButton
                                type="submit"
                                size="sm"
                                disabled={savingBlockEdit || !editBlockTitle.trim()}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{savingBlockEdit ? 'Saving...' : 'Save'}</span>
                              </StitchButton>
                            </div>
                          </form>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={block.id}
                        className="at-rule py-2 flex flex-wrap items-center justify-between gap-x-3"
                      >
                        <div className="flex min-w-[min(100%,190px)] flex-1 items-center gap-3">
                          <span
                            className="w-2.5 h-9 rounded-full shrink-0"
                            style={{ backgroundColor: activityColor(block.category, block.title) }}
                          />
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'text-[15px] font-medium leading-snug [overflow-wrap:anywhere]',
                                block.isCompleted
                                  ? 'line-through text-[var(--c-muted)]'
                                  : 'text-[var(--c-tertiary)]'
                              )}
                            >
                              {block.title}
                            </p>
                            <p className="text-[13px] font-medium text-[var(--c-muted)] tabular">
                              {formatMinuteOfDay(block.startMinute)} –{' '}
                              {formatMinuteOfDay(block.endMinute)}
                              {block.priority === 'very_high' || block.priority === 'high'
                                ? `, ${PRIORITY_META[block.priority].shortLabel}`
                                : ''}
                              {block.source === 'ai_plan' ? ', from Energy Coach' : ''}
                            </p>
                            {block.category && (
                              <div className="mt-0.5">
                                <CategoryChip name={block.category} />
                              </div>
                            )}
                            {!(block.taskId && taskIds.has(block.taskId)) && (
                              <button
                                type="button"
                                disabled={listingBlockId !== null}
                                onClick={() => void handleListBlock(block.id)}
                                aria-label={`Add to tasks: ${block.title}`}
                                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-[var(--c-tertiary)] underline decoration-[var(--c-border-strong)] underline-offset-4 disabled:opacity-60 pointer-coarse:min-h-11"
                              >
                                <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                {listingBlockId === block.id ? 'Adding…' : 'Add to tasks'}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="ml-auto flex shrink-0 items-center">
                          <button
                            type="button"
                            onClick={() =>
                              void updateTimeBlock(block.id, {
                                isCompleted: !block.isCompleted,
                              })
                                .then(onRefreshPlanner)
                                .catch(() => showToast?.('Could not update time block.'))
                            }
                            aria-label={`${block.isCompleted ? 'Mark not done' : 'Mark done'}: ${block.title}`}
                            aria-pressed={block.isCompleted}
                            className="chest-icon-action !text-[var(--c-secondary-ink)]"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditBlock(block)}
                            aria-label={`Edit time block: ${block.title}`}
                            className="chest-icon-action"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <ConfirmDeleteButton
                            itemLabel={`time block: ${block.title}`}
                            onConfirm={() => {
                              if (editingBlockId === block.id) setEditingBlockId(null);
                              void deleteTimeBlock(block.id)
                                .then(onRefreshPlanner)
                                .catch(() => showToast?.('Could not remove time block.'));
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <AffirmationStickyNote
              key={selectedDate}
              selectedDate={selectedDate}
              affirmation={data?.dailyPlan?.affirmation ?? ''}
              onSaved={onRefreshPlanner}
              showToast={showToast}
            />

            <div className="sk-card at-card">
              <BibleVerseCard
                key={`verse-${selectedDate}`}
                selectedDate={selectedDate}
                showToast={showToast}
              />
            </div>

            <section aria-labelledby="day-notes-heading" className="sk-card at-card space-y-3">
              <h3 id="day-notes-heading" className="chest-section-title">
                Notes and end of day
              </h3>
              <PhoneFold label="Write in today’s notes" kind="more">
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                      Notes
                    </span>
                    <textarea
                      rows={2}
                      value={dailyNotes}
                      onChange={(e) => setDailyNotes(e.target.value)}
                      placeholder="Quick reminders or study notes..."
                      className="chest-input font-hand min-h-11 px-3.5 py-2 text-[19px] leading-snug w-full resize-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                      Today’s win
                    </span>
                    <input
                      type="text"
                      value={eodWin}
                      onChange={(e) => setEodWin(e.target.value)}
                      placeholder="One thing you’re glad you finished"
                      className="chest-input font-hand min-h-11 px-3.5 py-2 text-[19px] leading-snug w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                      Gratitude
                    </span>
                    <input
                      type="text"
                      value={eodGratitude}
                      onChange={(e) => setEodGratitude(e.target.value)}
                      placeholder="A small moment you appreciated today"
                      className="chest-input font-hand min-h-11 px-3.5 py-2 text-[19px] leading-snug w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                      First thing tomorrow
                    </span>
                    <input
                      type="text"
                      value={eodTomorrowPlan}
                      onChange={(e) => setEodTomorrowPlan(e.target.value)}
                      placeholder="Start with this"
                      className="chest-input font-hand min-h-11 px-3.5 py-2 text-[19px] leading-snug w-full"
                    />
                  </label>

                  <StitchButton
                    disabled={savingDailyPlan}
                    onClick={() => void handleSaveReflection()}
                  >
                    {savingDailyPlan ? 'Saving…' : 'Save notes'}
                  </StitchButton>
                </div>
              </PhoneFold>
            </section>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CALENDAR (Weekly Grid, Monthly Grid, Quiet Finance Markers, 4 Priority Buckets, Queues & Projects) */}
      {activeSubTab !== 'today' && (
        <div className="space-y-6">
          {activeSubTab === 'calendar' && (
            <div className="space-y-6">
              {/* Calendar Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <StitchSegmented<'week' | 'month'>
                  ariaLabel="Calendar view"
                  value={calendarMode}
                  onValueChange={setCalendarMode}
                  options={[
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                  ]}
                />

                {/* Quiet Cross-Space Finance Markers Toggle (ADR-022) + Lightweight .ics Timetable Import */}
                <div className="flex flex-wrap items-center gap-2 max-sm:contents">
                  <label className="inline-flex min-h-9 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 px-1 text-[13px] font-semibold text-[var(--c-tertiary)]">
                    <input
                      type="checkbox"
                      checked={showFinanceOnCalendar}
                      onChange={(e) => onToggleFinanceOnCalendar(e.target.checked)}
                      className="accent-[var(--c-secondary)]"
                    />
                    <span>Debt and savings dates</span>
                  </label>

                  <StitchButton
                    type="button"
                    size="sm"
                    variant="outlined"
                    aria-expanded={googlePanelOpen}
                    onClick={() => setGooglePanelOpen((open) => !open)}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>
                      <span className={'max-sm:sr-only'}>
                        {googleConnected ? 'Synced: ' : 'Connect '}
                      </span>
                      Google Calendar
                    </span>
                  </StitchButton>

                  <input
                    ref={icsInputRef}
                    type="file"
                    accept=".ics,text/calendar"
                    onChange={handleIcsFileSelected}
                    className="hidden"
                    aria-label="Import .ics calendar file"
                  />
                  <StitchButton
                    type="button"
                    size="sm"
                    variant="outlined"
                    disabled={icsBusy}
                    onClick={() => icsInputRef.current?.click()}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {icsBusy ? (
                        'Reading file…'
                      ) : (
                        <>
                          Import <span className="max-sm:sr-only">timetable </span>(.ics)
                        </>
                      )}
                    </span>
                  </StitchButton>
                </div>
              </div>

              {googlePanelOpen && (
                <GoogleCalendarCard
                  status={data?.googleCalendar}
                  onChanged={onRefreshPlanner}
                  onClose={() => setGooglePanelOpen(false)}
                  showToast={showToast}
                />
              )}

              {/* .ics Calendar Import Preview & Confirmation Card (ADR-022) */}
              {icsError && (
                <div className="rounded-[14px] bg-[var(--c-alert-soft)] border border-[var(--c-alert)]/30 px-4 py-2.5 text-xs font-semibold text-[var(--c-alert)] flex items-center justify-between gap-2">
                  <span>{icsError}</span>
                  <button
                    type="button"
                    onClick={() => setIcsError(null)}
                    aria-label="Dismiss calendar import error"
                    className="p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {icsPreviewEvents.length > 0 && (
                <StitchCard tone="secondarySoft" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--c-secondary-ink)]">
                        Confirm .ics Import ({icsSelectedUids.size} of {icsPreviewEvents.length}{' '}
                        selected)
                      </p>
                      <p className="text-[12px] font-semibold text-[var(--c-muted)]">
                        Review your classes or events before adding them as Time Blocks. Duplicates
                        are skipped automatically.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StitchButton
                        type="button"
                        size="sm"
                        disabled={icsBusy || icsSelectedUids.size === 0}
                        onClick={() => void handleConfirmIcsImport()}
                      >
                        {icsBusy ? 'Importing...' : `Add ${icsSelectedUids.size} to Calendar`}
                      </StitchButton>
                      <StitchButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setIcsRawText(null);
                          setIcsPreviewEvents([]);
                          setIcsSelectedUids(new Set());
                        }}
                      >
                        Cancel
                      </StitchButton>
                    </div>
                  </div>

                  {icsWarnings.length > 0 && (
                    <p className="text-[12px] font-semibold text-[var(--c-primary-ink)]">
                      {icsWarnings.join(' ')}
                    </p>
                  )}

                  <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                    {icsPreviewEvents.map((ev) => {
                      const checked = icsSelectedUids.has(ev.externalIcsUid);
                      return (
                        <li key={ev.externalIcsUid}>
                          <label className="flex items-start gap-2 rounded-[12px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-2.5 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleIcsUid(ev.externalIcsUid)}
                              className="mt-0.5 accent-[var(--c-secondary)]"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--c-tertiary)] truncate">
                                {ev.title}
                              </p>
                              <p className="text-[12px] font-medium text-[var(--c-muted)] tabular-numbers">
                                {friendlyDate(ev.planDate, 'short')},{' '}
                                {formatMinuteOfDay(ev.startMinute)}–
                                {formatMinuteOfDay(ev.endMinute)}
                              </p>
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </StitchCard>
              )}

              {/* Tear-off header with week / month navigation (ADR-077) */}
              {(() => {
                const today = getManilaDateString();
                const isWeek = calendarMode === 'week';
                const label = isWeek
                  ? `${formatUtcDate(weekDates[0], { month: 'short', day: 'numeric' })} – ${formatUtcDate(
                      weekDates[6],
                      { month: 'short', day: 'numeric', year: 'numeric' }
                    )}`
                  : formatUtcDate(selectedDate, { month: 'long', year: 'numeric' });
                const step = (dir: -1 | 1) =>
                  onSelectDate(
                    isWeek ? addCalendarDays(selectedDate, dir * 7) : shiftMonth(selectedDate, dir)
                  );
                const showingToday = isWeek
                  ? weekDates.includes(today)
                  : selectedDate.slice(0, 7) === today.slice(0, 7);
                return (
                  <div className="sk-calendar-head flex items-center justify-between gap-2 px-4 pb-4 pt-5 sm:px-5">
                    <TactilePushpin
                      tone="var(--c-sticky-border)"
                      className="absolute -top-2 left-5"
                    />
                    <TactilePushpin
                      tone="var(--c-sticky-border)"
                      className="absolute -top-2 right-5"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => step(-1)}
                        aria-label={isWeek ? 'Previous week' : 'Previous month'}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-[var(--c-border-strong)] bg-[var(--c-card-pure)] text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => step(1)}
                        aria-label={isWeek ? 'Next week' : 'Next month'}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-[var(--c-border-strong)] bg-[var(--c-card-pure)] text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <h2
                        className="ml-1 font-display text-[18px] leading-tight sm:ml-1.5 sm:text-[24px]"
                        aria-live="polite"
                      >
                        {label}
                      </h2>
                    </div>
                    {!showingToday && (
                      <StitchButton
                        size="sm"
                        variant="outlined"
                        onClick={() => onSelectDate(today)}
                      >
                        Today
                      </StitchButton>
                    )}
                  </div>
                );
              })()}

              {/* Weekly or Monthly Calendar View */}
              {calendarMode === 'week' ? (
                <div className="chest-card -mt-6 grid grid-cols-1 overflow-hidden !rounded-t-none max-md:divide-y md:min-h-[260px] md:grid-cols-7 md:divide-x divide-[var(--c-border)]">
                  {weekDates.map((d, idx) => {
                    const isSunday = idx === 6;
                    // Only top priority plans show here; the rest stay in Today (ADR-083).
                    const {
                      blocks: dayBlocks,
                      tasks: dayTasks,
                      hiddenCount,
                    } = calendarDay(data?.tasks ?? [], data?.weekBlocks ?? [], d);
                    const dayMarkers = financeMarkers.filter((m) => m.date === d);
                    const dayGoogle = googleEvents.filter((e) => e.date === d);
                    const isSelected = d === selectedDate;
                    const isEmpty =
                      dayBlocks.length + dayTasks.length + dayMarkers.length + dayGoogle.length ===
                      0;

                    return (
                      <section
                        key={d}
                        aria-label={friendlyDate(d)}
                        className={cn(
                          'min-w-0 p-2.5 max-md:flex max-md:gap-3',
                          isSunday && 'bg-[var(--c-primary-soft)]/45'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectDate(d)}
                          aria-pressed={isSelected}
                          className={cn(
                            'flex cursor-pointer flex-col items-center self-start rounded-[14px] px-2 py-1.5 transition-colors max-md:w-14 max-md:shrink-0 md:w-full',
                            isSelected
                              ? 'bg-[var(--c-primary-btn)] text-[var(--c-on-primary)] sk-btn'
                              : 'text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
                          )}
                        >
                          <span className="sr-only">
                            {friendlyDate(d)}
                            {isSunday && ', reset day'}
                          </span>
                          <span
                            aria-hidden="true"
                            className={cn(
                              'text-[12px] font-semibold',
                              !isSelected && 'text-[var(--c-muted)]'
                            )}
                          >
                            {WEEKDAY_NAMES[idx]}
                          </span>
                          <span
                            aria-hidden="true"
                            className="text-[17px] font-semibold leading-tight tabular"
                          >
                            {Number(d.slice(8, 10))}
                          </span>
                        </button>

                        <ul className="min-w-0 flex-1 space-y-1.5 self-center text-[13px] font-semibold leading-snug text-[var(--c-tertiary)] md:mt-2.5">
                          {dayBlocks.map((b) => (
                            <li
                              key={b.id}
                              className="rounded-[10px] px-2 py-1.5 [overflow-wrap:anywhere]"
                              style={{
                                backgroundColor: `color-mix(in srgb, ${activityColor(b.category, b.title)} var(--block-fill), var(--block-base))`,
                              }}
                            >
                              <span className="block text-[12px] font-medium text-[var(--c-tertiary)] tabular">
                                {formatMinuteOfDay(b.startMinute)}
                              </span>
                              {b.title}
                            </li>
                          ))}
                          {dayGoogle.map((e) => (
                            <li
                              key={e.id}
                              title={e.calendarName ?? 'Google Calendar'}
                              className="rounded-[10px] border border-dashed border-[var(--c-border-strong)] px-2 py-1.5 [overflow-wrap:anywhere]"
                            >
                              <span className="flex items-center gap-1 text-[12px] font-medium text-[var(--c-muted)] tabular">
                                <GoogleEventMark event={e} />
                                {e.allDay ? 'All day' : googleEventTime(e)}
                              </span>
                              {e.title}
                            </li>
                          ))}
                          {dayTasks.map((t) => (
                            <li key={t.id} className="flex gap-1.5 px-1 py-0.5">
                              <Circle
                                className="mt-[3px] h-3 w-3 shrink-0 text-[var(--c-muted)]"
                                aria-hidden="true"
                              />
                              <span className="min-w-0 [overflow-wrap:anywhere]">{t.title}</span>
                            </li>
                          ))}
                          {dayMarkers.map((m) => (
                            <li key={m.id}>
                              <button
                                type="button"
                                onClick={() =>
                                  onJumpToFinances(
                                    m.targetSubTab === 'savings' ? 'savings' : 'debt-wallet'
                                  )
                                }
                                className="w-full cursor-pointer rounded-[10px] bg-[var(--c-secondary-soft)] px-2 py-1.5 text-left text-[var(--c-secondary-ink)] [overflow-wrap:anywhere] hover:underline"
                              >
                                <span className="block text-[12px] font-medium tabular">
                                  {formatPHP(m.amountCentavos, { discrete: discreteMode })}
                                </span>
                                {m.title}
                              </button>
                            </li>
                          ))}
                          {isEmpty && (
                            <li className="px-1 font-medium text-[var(--c-muted)] md:text-center">
                              {hiddenCount > 0
                                ? 'No top priority'
                                : isSunday
                                  ? 'Reset day'
                                  : 'Open'}
                            </li>
                          )}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <StitchCard className="-mt-6 space-y-3 !rounded-t-none max-sm:!p-3">
                  <p className="text-[13px] font-medium text-[var(--c-muted)]">
                    Pick a day to open it in Today.
                  </p>
                  <div className="grid grid-cols-7 gap-1 text-center sm:gap-1.5 text-[12px] font-semibold text-[var(--c-muted)]">
                    {WEEKDAY_NAMES.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {monthGrid.cells.map((cell, idx) => {
                      if (!cell.date) {
                        return (
                          <div
                            key={`empty-${idx}`}
                            className="min-h-[56px] rounded-[12px] bg-[var(--c-soft)]/40 sm:min-h-[92px]"
                          />
                        );
                      }
                      const date = cell.date;
                      const plans = calendarDay(
                        data?.tasks ?? [],
                        data?.monthBlocks ?? data?.weekBlocks ?? [],
                        date
                      );
                      const countTasks = plans.tasks.length;
                      const dayMarkers = financeMarkers.filter((m) => m.date === date);
                      const dayGoogle = googleEvents
                        .filter((e) => e.date === date)
                        .sort((a, b) => Number(b.allDay) - Number(a.allDay));
                      const dayBlocksInMonth = plans.blocks.sort(
                        (a, b) => a.startMinute - b.startMinute
                      );
                      // One list, activities first, so month and week show the same things.
                      const monthItems = [
                        ...dayBlocksInMonth.map((b) => ({
                          key: `b-${b.id}`,
                          title: `${formatMinuteOfDay(b.startMinute)} ${b.title}`,
                          tooltip: `${formatMinuteOfDay(b.startMinute)}–${formatMinuteOfDay(b.endMinute)}, ${b.title}`,
                          block: b,
                          event: null as (typeof dayGoogle)[number] | null,
                        })),
                        ...dayGoogle.map((e) => ({
                          key: `g-${e.id}`,
                          title: e.title,
                          tooltip: `${e.title} (${e.calendarName ?? 'Google Calendar'})`,
                          block: null,
                          event: e,
                        })),
                      ];
                      const shownItems = monthItems.slice(0, 3);
                      const hiddenCount = monthItems.length - shownItems.length;

                      return (
                        <button
                          key={date}
                          type="button"
                          onClick={() => {
                            onSelectDate(date);
                            onSubTabChange('today');
                          }}
                          className={cn(
                            'min-h-[56px] min-w-0 rounded-[12px] p-1.5 text-left border transition-colors cursor-pointer flex flex-col gap-1 pointer-coarse:min-w-0 sm:min-h-[92px] sm:p-2',
                            date === selectedDate
                              ? 'bg-[var(--c-primary-soft)] border-[var(--c-primary-btn)]'
                              : cell.isSunday
                                ? 'bg-[var(--c-primary-soft)]/40 border-[var(--c-border)]'
                                : 'bg-[var(--c-card-pure)] border-[var(--c-border)] hover:bg-[var(--c-soft)]'
                          )}
                        >
                          <span className="sr-only">
                            {[
                              friendlyDate(date),
                              cell.isSunday && 'reset day',
                              countTasks > 0 &&
                                `${countTasks} open task${countTasks === 1 ? '' : 's'}`,
                              ...monthItems.map((item) => item.title),
                              ...dayMarkers.map((m) => m.title),
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                          <span className="contents" aria-hidden="true">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold tabular-numbers text-[var(--c-tertiary)]">
                                {cell.dayNum}
                              </span>
                              {cell.isSunday && (
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 rounded-full bg-[var(--c-secondary)]"
                                />
                              )}
                            </div>
                            <span className="flex flex-wrap gap-0.5 sm:hidden" aria-hidden="true">
                              {Array.from(
                                {
                                  length: Math.min(
                                    4,
                                    countTasks + monthItems.length + dayMarkers.length
                                  ),
                                },
                                (_, k) => (
                                  <span
                                    key={k}
                                    className="h-1.5 w-1.5 rounded-full bg-[var(--c-primary)]"
                                  />
                                )
                              )}
                            </span>
                            <div className="space-y-0.5 max-sm:hidden">
                              {countTasks > 0 && (
                                <span className="block text-[12px] font-semibold text-[var(--c-primary-ink)]">
                                  {countTasks} task{countTasks === 1 ? '' : 's'}
                                </span>
                              )}
                              {shownItems.map((item) => (
                                <span
                                  key={item.key}
                                  title={item.tooltip}
                                  className="flex items-center gap-1 text-[12px] font-semibold text-[var(--c-tertiary)] min-w-0"
                                >
                                  {item.event ? (
                                    <GoogleEventMark event={item.event} />
                                  ) : (
                                    <span
                                      aria-hidden="true"
                                      className="w-0.5 h-3 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: item.block?.color ?? 'var(--c-primary)',
                                      }}
                                    />
                                  )}
                                  <span className="truncate">{item.title}</span>
                                </span>
                              ))}
                              {hiddenCount > 0 && (
                                <span className="block text-[12px] font-semibold text-[var(--c-muted)]">
                                  +{hiddenCount} more
                                </span>
                              )}
                              {dayMarkers.length > 0 && (
                                <span className="block text-[12px] font-semibold text-[var(--c-secondary-ink)] truncate">
                                  ₱ {dayMarkers[0].title}
                                </span>
                              )}
                            </div>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </StitchCard>
              )}

              {/* Smart Queues (Today / Yesterday / Overdue / Inbox) + 4 Priority Buckets */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Smart Queues */}
                <StitchCard className="lg:col-span-5 space-y-4">
                  <h2 className="chest-section-title">Open tasks</h2>
                  <StitchSegmented<'today' | 'yesterday' | 'overdue' | 'inbox'>
                    ariaLabel="Which open tasks"
                    className="grid w-full grid-cols-2 sm:grid-cols-4"
                    value={activeQueue}
                    onValueChange={setActiveQueue}
                    options={(
                      [
                        ['today', 'Today'],
                        ['yesterday', 'Yesterday'],
                        ['overdue', 'Overdue'],
                        ['inbox', 'No date'],
                      ] as const
                    ).map(([value, label]) => ({
                      value,
                      label: `${label} ${data?.queues?.[value]?.length ?? 0}`,
                    }))}
                  />

                  {queueTasks.length === 0 ? (
                    <p className="text-xs font-semibold text-[var(--c-muted)] py-3 text-center">
                      Nothing here.
                    </p>
                  ) : (
                    <ul className="max-h-72 divide-y divide-[var(--c-border)] overflow-y-auto">
                      {queueTasks.map((task) => (
                        <li
                          key={task.id}
                          className="flex items-center justify-between gap-3 py-2.5 text-[14px]"
                        >
                          <button
                            type="button"
                            onClick={() => void handleToggleTask(task.id, task.status)}
                            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                          >
                            <Circle
                              className="h-4 w-4 shrink-0 text-[var(--c-muted)]"
                              aria-hidden="true"
                            />
                            <span className="sr-only">Mark done: </span>
                            <span className="font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                              {task.title}
                            </span>
                          </button>
                          {activeQueue !== 'today' && (
                            <button
                              type="button"
                              onClick={() =>
                                void updatePlannerTask(task.id, {
                                  scheduledDate: selectedDate,
                                }).then(onRefreshPlanner)
                              }
                              className="shrink-0 cursor-pointer text-[13px] font-semibold text-[var(--c-primary-ink)] hover:underline"
                            >
                              Move here
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </StitchCard>

                {/* 4 Color-Coded Priority Levels */}
                <StitchCard className="lg:col-span-7 space-y-4">
                  <h2 className="chest-section-title">By priority</h2>
                  <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                    {PRIORITY_ORDER.map((priority) => {
                      const meta = PRIORITY_META[priority];
                      const items = data?.priorityBuckets?.[priority] ?? [];
                      return (
                        <div key={priority} className="min-w-0 space-y-2">
                          <div className="flex items-center justify-between">
                            <span
                              className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full"
                              style={{ backgroundColor: meta.softBg, color: meta.inkColor }}
                            >
                              {meta.shortLabel}
                            </span>
                            <span className="text-xs font-semibold tabular-numbers text-[var(--c-muted)]">
                              {items.length}
                            </span>
                          </div>
                          {items.length === 0 ? (
                            <p className="text-[12px] font-semibold text-[var(--c-muted)]">Clear</p>
                          ) : (
                            <ul className="space-y-1">
                              {items.slice(0, 4).map((t) => (
                                <li
                                  key={t.id}
                                  className="text-[14px] font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]"
                                >
                                  {t.title}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </StitchCard>
              </div>

              {/* Projects: short pushes with tasks and a deadline, each serving a goal (ADR-063) */}
              <StitchCard className="space-y-4">
                <div>
                  <h2 className="chest-section-title">Projects</h2>
                  <p className="mt-0.5 text-[14px] font-medium text-[var(--c-muted)]">
                    Short pushes with tasks and a deadline. Pick the goal each one serves.
                  </p>
                </div>

                <PhoneFold label="Add a project">
                  <form
                    onSubmit={handleAddProject}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                  >
                    <input
                      type="text"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      placeholder="Project name"
                      aria-label="New project name"
                      className="sm:col-span-3 chest-input px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[13px]"
                    />
                    <select
                      value={projectGoalId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setProjectGoalId(id);
                        const goal = goalOptions.find((g) => g.id === id);
                        if (goal) setProjectArea(goal.lifeArea);
                      }}
                      aria-label="Goal this project serves"
                      className="sm:col-span-3 chest-input px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[13px]"
                    >
                      <option value="">No goal</option>
                      {goalOptions.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={projectArea}
                      onChange={(e) => setProjectArea(e.target.value as LifeArea)}
                      aria-label="Project life area"
                      className="sm:col-span-2 chest-input px-2 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[13px]"
                    >
                      {Object.entries(LIFE_AREA_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={projectTargetDate}
                      onChange={(e) => setProjectTargetDate(e.target.value)}
                      aria-label="Target date"
                      className="sm:col-span-2 chest-input px-2.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[13px]"
                    />
                    <StitchButton
                      type="submit"
                      disabled={addingProject || !projectTitle.trim()}
                      className="sm:col-span-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add project</span>
                    </StitchButton>
                  </form>
                </PhoneFold>

                {(data?.projects ?? []).length === 0 ? (
                  <p className="text-xs font-semibold text-[var(--c-muted)] text-center py-2">
                    No active projects yet. Create one above to group related tasks!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(data?.projects ?? []).map((proj) => (
                      <div
                        key={proj.id}
                        className="rounded-[16px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className="inline-block text-[12px] font-semibold px-2 py-0.5 rounded-full text-[var(--c-on-primary)]"
                              style={{ backgroundColor: inkSafeFill(proj.color) }}
                            >
                              {LIFE_AREA_META[proj.lifeArea]?.label || proj.lifeArea}
                            </span>
                            <h3 className="mt-2 text-[16px] font-semibold leading-snug text-[var(--c-tertiary)]">
                              {proj.title}
                            </h3>
                          </div>
                          <ConfirmDeleteButton
                            itemLabel={`project: ${proj.title}`}
                            onConfirm={() =>
                              void deletePlannerProject(proj.id).then(onRefreshPlanner)
                            }
                          />
                        </div>

                        <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--c-muted)]">
                          <Target className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          <span className="sr-only">Goal for {proj.title}</span>
                          <select
                            value={proj.goalId ?? ''}
                            onChange={(e) =>
                              void setPlannerProjectGoal(proj.id, e.target.value || null)
                                .then(onRefreshPlanner)
                                .catch((err: unknown) =>
                                  showToast?.(
                                    err instanceof Error ? err.message : 'Could not link the goal.'
                                  )
                                )
                            }
                            className="min-w-0 flex-1 bg-transparent truncate cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] rounded-[6px]"
                          >
                            <option value="">No goal</option>
                            {goalOptions.map((g) => (
                              <option key={g.id} value={g.id}>
                                For: {g.title}
                              </option>
                            ))}
                          </select>
                        </label>

                        <StitchProgressTrack
                          value={proj.progress.percent}
                          tone="secondary"
                          label={`${proj.title} progress`}
                        />

                        <div className="flex items-center justify-between text-[12px] font-medium text-[var(--c-muted)] tabular-numbers">
                          <span>
                            {proj.progress.doneTasks}/{proj.progress.totalTasks} done
                          </span>
                          <span>
                            {proj.progress.daysLeft != null
                              ? proj.progress.daysLeft >= 0
                                ? `${proj.progress.daysLeft}d left`
                                : `${Math.abs(proj.progress.daysLeft)}d past`
                              : 'Flexible date'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </StitchCard>
            </div>
          )}

          {/* SUB-TAB 3: HABITS (12-Month Grid, Growing Habit Tree, Daily Forest, W/M/Y & Yearly) */}
          {activeSubTab === 'habits' && (
            <HabitsSubView
              year={habitsYear}
              month={habitsMonth}
              treeIconPack={treeIconPack}
              onChangeYearMonth={onChangeHabitsYearMonth}
              monthlyData={habitsData}
              yearlyData={yearlyHabitsData}
              loadingYearly={loadingYearlyHabits}
              onLoadYearly={onLoadYearlyHabits}
              onRefresh={onRefreshHabits}
              showToast={showToast}
            />
          )}

          {/* SUB-TAB 4: GOALS (6 Areas of Life Compass, Goals & Sub-Goals, Word of the Year) */}
          {activeSubTab === 'meals' && (
            <MealsView
              selectedDate={selectedDate}
              expenses={expenses ?? []}
              discreteMode={discreteMode}
              onLogGroceries={
                onLogGroceries ??
                (async () => {
                  showToast?.('Logging groceries is not available here.');
                })
              }
              accounts={accounts ?? []}
              onLogReceipt={onLogReceipt}
              showToast={showToast}
            />
          )}

          {activeSubTab === 'goals' && (
            <GoalsSubView
              year={goalsYear}
              onChangeYear={onChangeGoalsYear}
              data={compassData}
              projects={data?.projects ?? []}
              onRefresh={onRefreshCompass}
              showToast={showToast}
            />
          )}
        </div>
      )}
    </SpacePage>
  );
};
