import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, RotateCcw } from 'lucide-react';
import { formatPHP } from '@chestlist/domain/money';
import { CategoryMedallion, EnamelStamp, StitchButton } from '../ui';

interface SampleExpense {
  id: string;
  name: string;
  category: string;
  icon: string;
  centavos: number;
  /** 0 is Monday. */
  day: number;
}

const ALLOWANCE = 500_000;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** The sample week stands on a Wednesday. */
const TODAY = 2;

const WEEK: readonly SampleExpense[] = [
  {
    id: 'rice',
    name: 'Rice and eggs',
    category: 'Groceries',
    icon: '🍲',
    centavos: 62_000,
    day: 0,
  },
  { id: 'jeep', name: 'Jeepney', category: 'Transport', icon: '🚌', centavos: 5_200, day: 1 },
  { id: 'copy', name: 'Photocopies', category: 'School', icon: '📚', centavos: 18_000, day: 1 },
  { id: 'load', name: 'Mobile load', category: 'Bills', icon: '💡', centavos: 15_000, day: 2 },
];

const TO_ADD: readonly Omit<SampleExpense, 'id' | 'day'>[] = [
  { name: 'Milk tea', category: 'Food', icon: '🍲', centavos: 12_000 },
  { name: 'Grab ride', category: 'Transport', icon: '🚌', centavos: 24_000 },
  { name: 'Lip tint', category: 'Personal care', icon: '💄', centavos: 45_000 },
];

const TOKEN: Record<string, string> = {
  Food: 'food',
  Groceries: 'groceries',
  Transport: 'transport',
  School: 'school',
  Bills: 'bills',
  'Personal care': 'care',
};

const TASKS = ['Finish the lab report', 'Pay back Mika', 'Wash uniforms'];

const sum = (list: readonly SampleExpense[]) => list.reduce((total, e) => total + e.centavos, 0);

/**
 * A working sample week for signed-out visitors (ADR-082). Every figure on it is worked out from
 * the list, so adding an expense moves the amount left, the gauge and the day bars together.
 */
export const WeekPreview: React.FC<{ footer: React.ReactNode }> = ({ footer }) => {
  const [expenses, setExpenses] = React.useState<readonly SampleExpense[]>(WEEK);
  const [done, setDone] = React.useState<ReadonlySet<number>>(new Set([2]));

  const spent = sum(expenses);
  const left = ALLOWANCE - spent;
  const daysLeft = DAYS.length - TODAY;
  const evenByTonight = (ALLOWANCE * (TODAY + 1)) / DAYS.length;
  const isFast = spent > evenByTonight;
  const spentPercent = Math.min(100, (spent / ALLOWANCE) * 100);
  const byDay = DAYS.map((_, day) => expenses.filter((e) => e.day === day));
  const tallest = Math.max(ALLOWANCE / DAYS.length, ...byDay.map(sum));
  const changed = expenses.length > WEEK.length;

  const add = (item: (typeof TO_ADD)[number]) =>
    setExpenses((list) => [...list, { ...item, id: `${item.name}-${list.length}`, day: TODAY }]);

  return (
    <section
      aria-label="A sample week you can try"
      className="sk-card at-card !rounded-[30px] text-[var(--c-tertiary)]"
    >
      <div className="grid gap-x-7 gap-y-5 sm:grid-cols-[minmax(0,1fr)_190px]">
        <div aria-live="polite">
          <p className="text-[14px] text-[var(--c-muted)]">Left this week</p>
          <p className="tabular text-[46px] font-semibold leading-[1.1] tracking-[-0.03em]">
            {formatPHP(Math.max(0, left))}
          </p>
          <p className="mt-1 text-[14px]">
            {left > 0 ? (
              <>
                of {formatPHP(ALLOWANCE)}, so{' '}
                <span className="at-note tabular">
                  {formatPHP(Math.floor(left / daysLeft / 100) * 100)} a day
                </span>{' '}
                until Sunday
              </>
            ) : (
              <span className="at-note tabular" data-tone="alert">
                {formatPHP(-left)} over the allowance
              </span>
            )}
          </p>
        </div>

        <div aria-hidden="true" className="flex h-[104px] items-end justify-between gap-1.5">
          {DAYS.map((label, day) => (
            <div key={label} className="flex h-full flex-1 flex-col items-center gap-1.5">
              <div className="sk-well flex w-full max-w-[18px] flex-1 flex-col-reverse gap-px overflow-hidden rounded-full p-[2px]">
                {byDay[day].map((e) => (
                  <motion.span
                    key={e.id}
                    className="sk-enamel block w-full origin-bottom rounded-full"
                    style={
                      {
                        '--enamel': `var(--cat-${TOKEN[e.category]})`,
                        height: `${(e.centavos / tallest) * 100}%`,
                      } as React.CSSProperties
                    }
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                  />
                ))}
              </div>
              <span
                className={
                  day === TODAY ? 'text-[12px] font-semibold' : 'text-[12px] text-[var(--c-muted)]'
                }
              >
                {label.slice(0, 2)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <div className="at-gauge" aria-hidden="true">
          <div
            className="at-gauge__fill sk-enamel transition-[width] duration-300 ease-out"
            style={{ width: `${spentPercent}%` }}
          />
          <span
            className="at-pin"
            style={{ insetInlineStart: `${((TODAY + 1) / DAYS.length) * 100}%` }}
          />
        </div>
        <p className="tabular mt-2 text-[13px] text-[var(--c-muted)]">
          {formatPHP(spent)} spent.{' '}
          {isFast
            ? `An even week would be at ${formatPHP(Math.round(evenByTonight / 100) * 100)} tonight, so slow down.`
            : 'The brass pin marks today. You are behind it, so you have room.'}
        </p>
      </div>

      <div className="sk-well mt-5 rounded-[20px] p-3">
        <p className="mb-2 px-1 text-[13px] font-medium">Buy something and watch it move</p>
        <div className="flex flex-wrap gap-2">
          {TO_ADD.map((item) => (
            <StitchButton
              key={item.name}
              variant="outlined"
              onClick={() => add(item)}
              aria-label={`Add ${item.name}, ${formatPHP(item.centavos)}`}
              className="px-3"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {item.name} <span className="tabular font-normal">{formatPHP(item.centavos)}</span>
            </StitchButton>
          ))}
          {changed && (
            <StitchButton
              variant="ghost"
              onClick={() => setExpenses(WEEK)}
              aria-label="Start the sample week again"
              className="px-3"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Start again
            </StitchButton>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-x-7 gap-y-5 sm:grid-cols-2">
        <div>
          <h3 className="font-display text-[19px]">What I bought</h3>
          <ul className="mt-1">
            <AnimatePresence initial={false}>
              {expenses
                .slice(-3)
                .reverse()
                .map((e) => (
                  <motion.li
                    key={e.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="at-rule flex items-center gap-3 py-2"
                  >
                    <CategoryMedallion icon={e.icon} name={e.category} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{e.name}</span>
                      <span className="block text-[12px] text-[var(--c-muted)]">{e.category}</span>
                    </span>
                    <span className="tabular text-[14px] font-semibold">
                      {formatPHP(e.centavos)}
                    </span>
                  </motion.li>
                ))}
            </AnimatePresence>
          </ul>
        </div>
        <div>
          <h3 className="font-display text-[19px]">Today&rsquo;s tasks</h3>
          <ul className="mt-1">
            {TASKS.map((task, i) => (
              <li key={task} className="at-rule flex min-h-[52px] items-center gap-2 pl-1.5">
                <EnamelStamp
                  checked={done.has(i)}
                  onCheckedChange={(next) =>
                    setDone((current) => {
                      const copy = new Set(current);
                      if (next) copy.add(i);
                      else copy.delete(i);
                      return copy;
                    })
                  }
                  label={`Mark done: ${task}`}
                />
                <span
                  className={
                    done.has(i) ? 'text-[14px] text-[var(--c-muted)] line-through' : 'text-[14px]'
                  }
                >
                  {task}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--c-border)] pt-4">
        {footer}
      </div>
    </section>
  );
};
