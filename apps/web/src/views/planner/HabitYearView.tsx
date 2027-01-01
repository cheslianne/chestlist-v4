import React from 'react';
import { formatSleepDuration } from '@chestlist/domain/energy';
import type { YearlyHabitDashboard } from '@chestlist/domain/habits';
import type { TreeIconPack } from '@chestlist/domain/types';
import { HabitTreeIllustration } from '../../components/HabitTreeIllustration';
import { AnimatedLineChart } from '../../components/ui';

/** A year of habits: totals, the monthly line and one card per month that opens its grid. */
export const HabitYearView: React.FC<{
  data: YearlyHabitDashboard;
  treeIconPack: TreeIconPack;
  onOpenMonth: (month: number) => void;
}> = ({ data, treeIconPack, onOpenMonth }) => {
  const n = data.yearInNumbers;
  const facts = [
    { label: 'Best streak', value: `${n.bestStreak} ${n.bestStreak === 1 ? 'day' : 'days'}` },
    {
      label: 'Best month',
      value: n.bestMonthLabel ? `${n.bestMonthLabel}, ${n.bestMonthPct}%` : 'Not yet',
    },
    { label: 'Full bloom days', value: String(n.perfectDaysCount) },
    { label: 'Average sleep', value: formatSleepDuration(n.avgSleepMinutes) },
  ];
  const tracked = data.months.filter((m) => m.doneCount + m.leftCount > 0);

  return (
    <div className="space-y-7">
      <section
        aria-label={`Habits in ${data.year}`}
        className="chest-panel-lead grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10"
      >
        <div>
          <p className="text-[14px] font-medium text-[var(--c-muted)]">
            Habits ticked in {data.year}
          </p>
          <p className="mt-1.5 text-[46px] font-semibold leading-none tracking-[-0.035em] text-[var(--c-tertiary)] tabular sm:text-[60px]">
            {n.habitsTicked}
          </p>
          <p className="mt-3 text-[14px] font-semibold text-[var(--c-muted)] tabular">
            on {n.daysTracked} {n.daysTracked === 1 ? 'day' : 'days'}
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--c-border)] pt-4">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-[13px] font-semibold text-[var(--c-muted)]">{f.label}</dt>
                <dd className="mt-0.5 text-[16px] font-semibold text-[var(--c-tertiary)] tabular">
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="min-w-0 max-lg:border-t max-lg:border-[var(--c-border)] max-lg:pt-5">
          <h2 className="mb-1 text-[14px] font-semibold text-[var(--c-tertiary)]">
            Done each month
          </h2>
          <AnimatedLineChart
            label={`Habits done each month of ${data.year}`}
            points={tracked.map((m) => ({ label: m.label, value: m.percentage }))}
            format={(v) => `${Math.round(v)}%`}
            color="var(--c-secondary)"
            height={230}
          />
        </div>
      </section>

      <section aria-labelledby="habit-forest-heading">
        <h2 id="habit-forest-heading" className="chest-section-title">
          Your {data.year} forest
        </h2>
        <p className="mb-4 mt-1 text-[13px] font-medium text-[var(--c-muted)]">
          Each month grows a tree. Open one to see its days.
        </p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {data.months.map((m) => (
            <li key={m.month}>
              <button
                type="button"
                onClick={() => onOpenMonth(m.month)}
                className="chest-card flex h-full w-full cursor-pointer flex-col items-center gap-1 px-3 pb-4 pt-3 text-center outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] motion-reduce:transform-none"
              >
                <HabitTreeIllustration stage={m.treeStage} size="md" pack={treeIconPack} />
                <span className="font-display text-[18px] text-[var(--c-tertiary)]">{m.label}</span>
                <span className="text-[14px] font-semibold text-[var(--c-tertiary)] tabular">
                  {m.percentage}%
                </span>
                {m.doneCount > 0 ? (
                  <span className="text-[12px] font-medium leading-relaxed text-[var(--c-muted)] tabular">
                    {m.doneCount} ticks
                    {m.topMood && (
                      <>
                        <br />
                        Mostly {m.topMood.toLowerCase()}
                      </>
                    )}
                    {m.avgSleepMinutes != null && (
                      <>
                        <br />
                        {formatSleepDuration(m.avgSleepMinutes)} of sleep
                      </>
                    )}
                  </span>
                ) : (
                  <span className="text-[12px] font-medium text-[var(--c-muted)]">No ticks</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
