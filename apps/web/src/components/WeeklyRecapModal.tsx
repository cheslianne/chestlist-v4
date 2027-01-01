import React from 'react';
import { ChevronRight } from 'lucide-react';
import { formatPHP } from '../api';
import type { WeekSpending } from '@chestlist/domain/budget';
import { friendlyDate } from '@chestlist/domain/dates';
import {
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
} from './ui/Dialog';

interface OtherWeeksListProps {
  otherWeeks: WeekSpending[];
  onOpenWeek: (week: WeekSpending) => void;
}

/** Every other week that has an expense, with its real total. */
export const OtherWeeksList: React.FC<OtherWeeksListProps> = ({ otherWeeks, onOpenWeek }) =>
  otherWeeks.length === 0 ? (
    <p className="mt-2 text-[14px] font-medium text-[var(--c-muted)]">
      No other weeks yet. Each week shows up here once it has an expense.
    </p>
  ) : (
    <ul className="-mx-2 mt-1 divide-y divide-[var(--c-border)]">
      {otherWeeks.map((week) => (
        <li key={week.weekStart}>
          <button
            type="button"
            onClick={() => onOpenWeek(week)}
            className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-[var(--c-soft)]"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-[var(--c-tertiary)]">
                {friendlyDate(week.weekStart, 'short')} to {friendlyDate(week.weekEnd, 'short')}
              </span>
              <span className="block text-[12px] font-medium text-[var(--c-muted)]">
                {week.count} {week.count === 1 ? 'expense' : 'expenses'}
              </span>
            </span>
            <span className="text-[14px] font-semibold text-[var(--c-tertiary)] tabular">
              {formatPHP(week.spentCentavos)}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--c-muted)]" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );

interface WeeklyRecapModalProps extends OtherWeeksListProps {
  isOpen: boolean;
  onClose: () => void;
  totalSpentCentavos: number;
  allAccountsTotalCentavos: number;
  weeklyBudgetCentavos: number;
  weekRangeLabel: string;
}

export const WeeklyRecapModal: React.FC<WeeklyRecapModalProps> = ({
  isOpen,
  onClose,
  totalSpentCentavos,
  allAccountsTotalCentavos,
  weeklyBudgetCentavos,
  weekRangeLabel,
  otherWeeks,
  onOpenWeek,
}) => (
  <StitchDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
    <StitchDialogContent className="w-[min(92vw,460px)]">
      <StitchDialogTitle className="chest-section-title">Past weeks</StitchDialogTitle>
      <StitchDialogDescription className="mt-1 text-[14px] font-medium text-[var(--c-muted)]">
        Each week starts fresh on Monday. Leftover budget does not carry over.
      </StitchDialogDescription>

      <dl className="mt-5 rounded-[18px] bg-[var(--c-soft)] px-4 text-[14px] font-semibold text-[var(--c-muted)]">
        <div className="flex items-baseline justify-between gap-3 py-3">
          <dt>This week, {weekRangeLabel}</dt>
          <dd className="shrink-0 text-right font-semibold text-[var(--c-tertiary)] tabular">
            {formatPHP(totalSpentCentavos)}
            {weeklyBudgetCentavos > 0 && (
              <span className="block text-[12px] font-medium text-[var(--c-muted)]">
                of {formatPHP(weeklyBudgetCentavos)}
              </span>
            )}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-[var(--c-border)] py-3">
          <dt>All your accounts today</dt>
          <dd className="font-semibold text-[var(--c-tertiary)] tabular">
            {formatPHP(allAccountsTotalCentavos)}
          </dd>
        </div>
      </dl>

      <h3 className="mt-6 text-[14px] font-semibold text-[var(--c-tertiary)]">Open another week</h3>
      <OtherWeeksList otherWeeks={otherWeeks} onOpenWeek={onOpenWeek} />
    </StitchDialogContent>
  </StitchDialog>
);
