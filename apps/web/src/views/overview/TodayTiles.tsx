import React from 'react';
import { AlertCircle, PiggyBank } from 'lucide-react';
import {
  Icon3D,
  PencilSquares,
  StitchButton,
  type Icon3DName,
  type RingSegment,
} from '../../components/ui';
import { BUDGET_PACE_LABEL, budgetPace } from '@chestlist/domain/budget';
import { getManilaDateString, manilaDayNumber } from '@chestlist/domain/dates';
import { formatPHP } from '@chestlist/domain/money';
import { ENERGY_PRESETS, formatSleepDuration } from '@chestlist/domain/energy';
import type { EnergyLevel, FinancialHealthOverview, PrimarySpace } from '@chestlist/domain/types';
import { useCountUp } from '../../hooks/useCountUp';
import { cn } from '../../lib/cn';

export interface TodayTilesProps {
  financialHealth: FinancialHealthOverview;
  discreteMode: boolean;
  habits: { done: number; total: number; segments: RingSegment[] } | null;
  water: { cups: number; target: number } | null;
  steps: { steps: number | null; goal: number } | null;
  sleep: { minutes: number | null; quality: string | null; energy: EnergyLevel | null } | null;
  onOpenSpace: (space: PrimarySpace, subTab?: string) => void;
  onOpenQuickDeposit: () => void;
}

/** One written line: what it is, ten pencil squares, and the figure. It opens its space. */
const Line: React.FC<{
  icon: Icon3DName;
  label: string;
  /** Read out after the visible text, e.g. "Open Planner". */
  spokenHint: string;
  onClick: () => void;
  /** Leave out when there is nothing to measure against. */
  percent?: number;
  color?: string;
  children: React.ReactNode;
}> = ({ icon, label, spokenHint, onClick, percent, color, children }) => (
  <li className="nb-rule">
    <button type="button" onClick={onClick} className="nb-day-line">
      <Icon3D name={icon} size={26} />
      <span className="text-[14px] font-semibold text-[var(--c-tertiary)]">{label}</span>{' '}
      {percent !== undefined && <PencilSquares percent={percent} color={color} />}
      <span
        className={cn(
          'text-right text-[14px] font-medium text-[var(--c-muted)] tabular',
          percent === undefined && 'col-span-2'
        )}
      >
        {children}
      </span>
      <span className="sr-only"> {spokenHint}</span>
    </button>
  </li>
);

const Figure: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-[16px] font-bold text-[var(--c-tertiary)]">{children}</span>
);

/** What is left this week, then Habits, Water, Steps and Sleep as written lines (ADR-083). */
export const TodayTiles: React.FC<TodayTilesProps> = ({
  financialHealth: fh,
  discreteMode,
  habits,
  water,
  steps,
  sleep,
  onOpenSpace,
  onOpenQuickDeposit,
}) => {
  const left = useCountUp(fh.budgetLeftCentavos);
  const stepCount = useCountUp(steps?.steps ?? 0);
  const usedPct =
    fh.weeklyBudgetCentavos > 0
      ? Math.round((fh.budgetSpentCentavos / fh.weeklyBudgetCentavos) * 100)
      : 0;
  const pace = budgetPace(
    fh.weeklyBudgetCentavos,
    fh.budgetSpentCentavos,
    manilaDayNumber(getManilaDateString())
  );
  const status = pace === 'none' ? 'No allowance set' : BUDGET_PACE_LABEL[pace];
  const statusTone =
    pace === 'over'
      ? 'bg-[var(--c-alert-soft)] text-[var(--c-alert)]'
      : pace === 'tight' || pace === 'fast'
        ? 'bg-[var(--c-warning-soft)] text-[var(--c-sticky-muted)]'
        : 'bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)]';
  const reminder = fh.activeReminders[0];
  const energyLabel = sleep?.energy
    ? ENERGY_PRESETS.find((p) => p.level === sleep.energy)?.shortLabel
    : null;

  return (
    <>
      <section aria-labelledby="money-tile-heading">
        <div className="nb-section flex items-end justify-between gap-3">
          <h3 id="money-tile-heading" className="chest-section-title">
            Left this week
          </h3>
          <button
            type="button"
            onClick={() => onOpenSpace('finances', 'budget')}
            className="nb-link"
          >
            Budget
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <p className="nb-figure nb-figure--small">
            {formatPHP(Math.round(left), { discrete: discreteMode })}
          </p>
          {fh.weeklyBudgetCentavos > 0 && (
            <span className={cn('rounded-full px-2.5 py-1 text-[12px] font-semibold', statusTone)}>
              {status}
            </span>
          )}
        </div>
        {fh.weeklyBudgetCentavos > 0 ? (
          <>
            <PencilSquares
              percent={usedPct}
              color={usedPct >= 100 ? 'var(--c-alert)' : undefined}
              className="mt-3"
            />
            <p className="mt-2 text-[14px] font-medium text-[var(--c-muted)] tabular">
              Spent {formatPHP(fh.budgetSpentCentavos, { discrete: discreteMode })} of{' '}
              {formatPHP(fh.weeklyBudgetCentavos, { discrete: discreteMode })}
            </p>
          </>
        ) : (
          <p className="mt-2 text-[14px] font-medium text-[var(--c-muted)]">
            Set a weekly allowance in Finances to see your pace.
          </p>
        )}

        <div className="nb-rule mt-3 flex items-center justify-between gap-3 pb-3">
          <p className="text-[14px] font-medium text-[var(--c-muted)]">
            Alkansya{' '}
            <span className="ml-1 text-[16px] font-bold text-[var(--c-tertiary)] tabular">
              {formatPHP(fh.totalSavedCentavos, { discrete: discreteMode })}
            </span>
          </p>
          <StitchButton variant="outlined" size="sm" onClick={onOpenQuickDeposit}>
            <PiggyBank className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Deposit</span>
          </StitchButton>
        </div>

        {reminder && (
          <button
            type="button"
            onClick={() => onOpenSpace('finances', 'debt-wallet')}
            className="nb-sticky mt-4 flex w-full cursor-pointer items-start gap-2.5 text-left"
          >
            <AlertCircle
              className="mt-0.5 w-4 h-4 shrink-0 text-[var(--c-alert)]"
              aria-hidden="true"
            />
            <span className="min-w-0 text-[14px] font-semibold text-[var(--c-tertiary)]">
              {reminder.message}
            </span>
          </button>
        )}
      </section>

      <section aria-labelledby="today-so-far-heading">
        <h3 id="today-so-far-heading" className="nb-section chest-section-title">
          Today so far
        </h3>
        <ul>
          <Line
            icon="seedling"
            label="Habits"
            spokenHint={
              habits && habits.total > 0 ? 'done today. Open Planner habits' : 'Open Planner habits'
            }
            onClick={() => onOpenSpace('planner', 'habits')}
            percent={habits && habits.total > 0 ? (habits.done / habits.total) * 100 : undefined}
          >
            {habits && habits.total > 0 ? (
              <>
                <Figure>{habits.done}</Figure>/{habits.total}
              </>
            ) : (
              'Plant your first habit'
            )}
          </Line>
          <Line
            icon="droplet"
            label="Water"
            spokenHint="Open Planner"
            onClick={() => onOpenSpace('planner', 'today')}
            percent={water && water.target > 0 ? (water.cups / water.target) * 100 : 0}
            color="var(--c-water)"
          >
            <Figure>{water?.cups ?? 0}</Figure>/{water?.target ?? 8} cups
          </Line>
          <Line
            icon="running-shoe"
            label="Steps"
            spokenHint={
              steps?.steps != null
                ? `of ${steps.goal.toLocaleString('en-PH')}. Open Energy`
                : 'Open Energy'
            }
            onClick={() => onOpenSpace('energy-cycle', 'dashboard')}
            percent={
              steps?.steps != null && steps.goal > 0 ? (steps.steps / steps.goal) * 100 : undefined
            }
          >
            {steps?.steps != null ? (
              <Figure>{Math.round(stepCount).toLocaleString('en-PH')}</Figure>
            ) : (
              'Not synced yet'
            )}
          </Line>
          <Line
            icon="crescent-moon"
            label="Sleep"
            spokenHint="Open Energy"
            onClick={() => onOpenSpace('energy-cycle', 'dashboard')}
          >
            {sleep?.minutes ? <Figure>{formatSleepDuration(sleep.minutes)}</Figure> : 'Not logged'}
            {(sleep?.quality || energyLabel) && (
              <span className="block text-[13px]">
                {[sleep?.quality, energyLabel && `${energyLabel} energy`]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            )}
          </Line>
        </ul>
      </section>
    </>
  );
};
