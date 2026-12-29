import React from 'react';
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { NotebookSection, StitchButton } from '../../components/ui';
import { formatSleepDuration, type DayPlanProposal } from '@chestlist/domain/energy';
import { formatMinuteOfDay } from '@chestlist/domain/planner';
import { friendlyDate } from '@chestlist/domain/dates';

/** The day coach: a plan from sleep, energy and open tasks that only reaches the Planner on Apply. */
export const DayPlanSection: React.FC<{
  plan: DayPlanProposal | null;
  loading: boolean;
  applying: boolean;
  onGenerate: () => void;
  onApply: () => void;
  onOpenPatterns?: () => void;
}> = ({ plan, loading, applying, onGenerate, onApply, onOpenPatterns }) => (
  <NotebookSection
    title="Plan my day"
    hint={plan ? (plan.source === 'deterministic' ? 'Paced from your own logs' : 'Written by your AI coach') : undefined}
    aside={
      <StitchButton size="sm" disabled={loading} onClick={onGenerate}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
        <span>{loading ? 'Planning...' : plan ? 'Refresh plan' : 'Make a plan'}</span>
      </StitchButton>
    }
  >
    {!plan ? (
      <p className="text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
        Turns your sleep, energy and open tasks into a calm schedule. Nothing changes in your Planner until you apply it.
      </p>
    ) : (
      <>
        <div className="space-y-1">
          <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">
            {plan.energyContext}, {formatSleepDuration(plan.recommendedCapacityMinutes)} of focus
          </p>
          <p className="text-[14px] font-medium leading-relaxed text-[var(--c-tertiary)]">{plan.summary}</p>
          <p className="text-[13px] font-medium text-[var(--c-muted)]">Gentle habit: {plan.gentleHabitFocus}</p>
        </div>
        {plan.suggestedBlocks.length > 0 && (
          <ul aria-label="Suggested blocks">
            {plan.suggestedBlocks.map((b, i) => (
              <li key={`${b.title}-${i}`} className="nb-rule flex min-h-11 items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 text-[14px] font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">{b.title}</span>
                <span className="shrink-0 text-[13px] font-medium tabular-nums text-[var(--c-muted)]">
                  {formatMinuteOfDay(b.startMinute)} to {formatMinuteOfDay(b.endMinute)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {plan.suggestedDeferrals.length > 0 && (
          <div className="space-y-1">
            <p className="text-[13px] font-semibold text-[var(--c-tertiary)]">Okay to move to a stronger day</p>
            <ul className="space-y-1">
              {plan.suggestedDeferrals.map((d) => (
                <li key={d.taskId} className="text-[13px] font-medium text-[var(--c-muted)]">
                  <span className="font-semibold text-[var(--c-tertiary)]">{d.title}</span> to{' '}
                  {friendlyDate(d.suggestedDate, 'short')} ({d.reason})
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <StitchButton variant="outlined" size="sm" disabled={applying} onClick={onApply}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{applying ? 'Applying...' : 'Apply to Planner'}</span>
          </StitchButton>
          {onOpenPatterns && (
            <button type="button" onClick={onOpenPatterns} className="nb-link">
              See your patterns
            </button>
          )}
        </div>
      </>
    )}
  </NotebookSection>
);
