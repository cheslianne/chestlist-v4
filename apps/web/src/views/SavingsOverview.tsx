import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Plus, Wallet } from 'lucide-react';
import type { AccountWallet, SavingsGoal } from '@chestlist/domain/types';
import { formatPHP } from '@chestlist/domain/money';
import {
  AnimatedLineChart,
  NotebookPage,
  PencilSquares,
  StitchButton,
  TactileShelf,
} from '../components/ui';
import { savingsGrowth } from '@chestlist/domain/savings';
import { getManilaDateString } from '@chestlist/domain/dates';
import { AlkansyaJar } from '../components/finance/AlkansyaJar';
import { useCountUp } from '../hooks/useCountUp';
import { cn } from '../lib/cn';

interface SavingsOverviewProps {
  goals: SavingsGoal[];
  accounts: AccountWallet[];
  totalSavedCentavos: number;
  onSelectGoal: (goalId: string) => void;
  onOpenCreateModal: () => void;
  onOpenDepositModal: (goalId: string) => void;
  onOpenWallet: () => void;
}

const formatDeadline = (dateStr: string) => {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
};

/**
 * Savings (ADR-052): each goal is an alkansya standing on a wooden shelf, filling with coins.
 */
export const SavingsOverview: React.FC<SavingsOverviewProps> = ({
  goals,
  totalSavedCentavos,
  onSelectGoal,
  onOpenCreateModal,
  onOpenDepositModal,
  onOpenWallet,
}) => {
  const total = useCountUp(totalSavedCentavos);
  const growth = React.useMemo(() => savingsGrowth(goals, getManilaDateString(), 12), [goals]);
  const shortDate = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const lastWeekAdded =
    growth.length > 1
      ? growth[growth.length - 1].savedCentavos - growth[growth.length - 2].savedCentavos
      : 0;
  const ahead = growth.length
    ? growth[growth.length - 1].savedCentavos - growth[growth.length - 1].paceCentavos
    : 0;

  const targetTotal = goals.reduce((sum, g) => sum + g.targetCentavos, 0);
  const reachedPercent =
    targetTotal > 0 ? Math.min(100, Math.round((totalSavedCentavos / targetTotal) * 100)) : 0;

  if (goals.length === 0) {
    return (
      <NotebookPage wide className="flex flex-col items-center gap-3 text-center">
        <AlkansyaJar skin="bamboo" percentage={0} size={120} />
        <TactileShelf className="-mt-3 w-56" />
        <h2 className="mt-3 font-display text-[24px] leading-tight text-[var(--c-tertiary)]">
          Start your first alkansya
        </h2>
        <p className="max-w-[40ch] text-[14px] font-medium leading-relaxed text-[var(--c-muted)]">
          Save for a trip, a gadget or an emergency. Each deposit drops coins into the jar.
        </p>
        <StitchButton onClick={onOpenCreateModal} className="mt-2">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create a goal
        </StitchButton>
      </NotebookPage>
    );
  }

  return (
    <>
      <NotebookPage>
        <section aria-label="Savings summary">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <h2 className="nb-title">Saved so far</h2>
            <StitchButton onClick={onOpenCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New goal
            </StitchButton>
          </div>
          <p className="nb-figure mt-5">{formatPHP(Math.round(total))}</p>
          <p className="mt-3 text-[16px] font-medium leading-relaxed text-[var(--c-tertiary)] tabular">
            {reachedPercent}% of {formatPHP(targetTotal)} across {goals.length}{' '}
            {goals.length === 1 ? 'goal' : 'goals'}.{' '}
            <span className="nb-mark font-semibold">
              {formatPHP(Math.abs(ahead))} {ahead >= 0 ? 'ahead of pace' : 'behind pace'}
            </span>
          </p>
          <p className="mt-2 text-[13px] font-medium text-[var(--c-muted)] tabular">
            {lastWeekAdded >= 0 ? '+' : '−'}
            {formatPHP(Math.abs(lastWeekAdded))} in the last 7 days
          </p>
        </section>
      </NotebookPage>

      <NotebookPage>
        <section aria-labelledby="goals-shelf-heading">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="goals-shelf-heading" className="nb-title">
              Your alkansya shelf
            </h2>
            <StitchButton variant="ghost" onClick={onOpenWallet}>
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Wallet
            </StitchButton>
          </div>

          <ul>
            {goals.map((goal) => {
              const pct = Math.min(100, goal.percentage);
              const status = goal.isCompleted
                ? {
                    Icon: CheckCircle2,
                    text: 'Goal reached',
                    className: 'bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)]',
                  }
                : goal.isDeadlinePassed
                  ? {
                      Icon: AlertTriangle,
                      text: 'The deadline has passed',
                      className: 'bg-[var(--c-alert-soft)] text-[var(--c-alert)]',
                    }
                  : goal.isOffPace
                    ? {
                        Icon: Clock,
                        text: `${formatPHP(goal.requiredPerDayCentavos)} a day gets you there`,
                        className: 'bg-[var(--c-warning-soft)] text-[var(--c-tertiary)]',
                      }
                    : null;
              return (
                <li
                  key={goal.id}
                  className="nb-rule grid grid-cols-[92px_minmax(0,1fr)] gap-x-4 py-5 sm:grid-cols-[136px_minmax(0,1fr)] sm:gap-x-6"
                >
                  {/* The jar on its shelf */}
                  <div className="flex flex-col items-center justify-end self-center">
                    <AlkansyaJar
                      skin={goal.containerSkin}
                      percentage={pct}
                      size={124}
                      className="max-sm:h-auto max-sm:w-[84px]"
                    />
                    <TactileShelf className="-mt-2 w-full" />
                  </div>

                  <div className="flex min-w-0 flex-col gap-3">
                    <div>
                      <h3 className="nb-hand text-[var(--c-tertiary)]">{goal.title}</h3>
                      <p className="mt-0.5 text-[13px] font-semibold text-[var(--c-muted)]">
                        {formatDeadline(goal.deadline)}
                        {goal.daysLeft > 0 &&
                          `, ${goal.daysLeft} ${goal.daysLeft === 1 ? 'day' : 'days'} left`}
                      </p>
                    </div>

                    <div>
                      <p className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] font-semibold text-[var(--c-muted)] tabular">
                        <span className="text-[20px] font-extrabold leading-none tracking-[-0.02em] text-[var(--c-tertiary)]">
                          {formatPHP(goal.savedCentavos)}
                        </span>
                        of {formatPHP(goal.targetCentavos)}
                        <span className="ml-auto font-bold text-[var(--c-tertiary)]">
                          {goal.percentage}%
                        </span>
                      </p>
                      <PencilSquares className="mt-2.5" percent={pct} />
                    </div>

                    {status && (
                      <p
                        className={cn(
                          'flex items-start gap-2 rounded-[10px] px-3 py-2 text-[13px] font-semibold tabular',
                          status.className
                        )}
                      >
                        <status.Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        {status.text}
                      </p>
                    )}

                    <div className="mt-auto flex gap-2 pt-1">
                      <StitchButton
                        size="sm"
                        onClick={() => onOpenDepositModal(goal.id)}
                        className="flex-1 pointer-coarse:h-11"
                      >
                        Deposit
                        <span className="sr-only"> to {goal.title}</span>
                      </StitchButton>
                      <StitchButton
                        variant="outlined"
                        size="sm"
                        onClick={() => onSelectGoal(goal.id)}
                        className="pointer-coarse:h-11"
                      >
                        Details
                        <span className="sr-only"> for {goal.title}</span>
                      </StitchButton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </NotebookPage>

      <NotebookPage>
        <section aria-labelledby="savings-growth-heading">
          <h3 id="savings-growth-heading" className="chest-section-title nb-section mb-3">
            Last 12 weeks
          </h3>
          <AnimatedLineChart
            label="Total saved across goals, last 12 weeks"
            points={growth.map((g) => ({ label: shortDate(g.date), value: g.savedCentavos }))}
            pace={growth.map((g) => ({ label: shortDate(g.date), value: g.paceCentavos }))}
            format={(v) => formatPHP(v)}
            height={200}
          />
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-semibold text-[var(--c-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="h-1 w-5 rounded-full bg-[var(--c-secondary)]" aria-hidden="true" />
              Saved
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-5 border-t-2 border-dashed border-[var(--c-muted)]"
                aria-hidden="true"
              />
              Even pace to your deadlines
            </span>
          </p>
        </section>
      </NotebookPage>
    </>
  );
};
