import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { CopyPlus, Plus, Trash2 } from 'lucide-react';
import {
  EmptyState,
  ErrorNote,
  FormDialog,
  StitchButton,
  TactileCheckButton,
  WeekStrip,
} from '../../components/ui';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import {
  addCalendarDays,
  friendlyDate,
  getManilaDateString,
  getManilaWeekBounds,
} from '@chestlist/domain/dates';
import { formatPHP, parsePesoToCentavos } from '@chestlist/domain/money';
import {
  MEAL_SLOTS,
  MEAL_SLOT_LABEL,
  buildMealWeek,
  mealWeekSpent,
  mealsToCopy,
  usualMeals,
  type MealCell,
  type MealToCopy,
} from '@chestlist/domain/meals';
import type { AccountWallet, Expense, MealSlot } from '@chestlist/domain/types';
import type { ToastAction } from '../../components/ui/SavedToast';
import { ReceiptScanButton, type ReceiptLogInput } from './ReceiptScan';
import {
  addGroceryItem,
  clearBoughtGroceries,
  deleteGroceryItem,
  fetchMealWeek,
  saveMealPlan,
  updateGroceryItem,
} from '../../services/planner';
import { cn } from '../../lib/cn';

const mealsKey = (weekStart: string) => ['meal-week', weekStart] as const;

const dayLabel = (date: string) => {
  const day = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' });
  return `${day} ${Number(date.slice(8, 10))}`;
};

/**
 * Planner › Meals (ADR-063): breakfast, lunch, merienda, dinner and midnight snack for each day of
 * the week. A meal she logs as a Food expense under that name shows up here by itself, with its price.
 * Below it, a grocery list whose bought items she can log as one Groceries expense.
 */
export const MealsView: React.FC<{
  selectedDate: string;
  expenses: Expense[];
  discreteMode: boolean;
  onLogGroceries: (input: { title: string; amountCentavos: number }) => Promise<void>;
  accounts?: AccountWallet[];
  onLogReceipt?: (input: ReceiptLogInput) => Promise<void>;
  showToast?: (message: string, actions?: ToastAction[]) => void;
}> = ({
  selectedDate,
  expenses,
  discreteMode,
  onLogGroceries,
  accounts = [],
  onLogReceipt,
  showToast,
}) => {
  const qc = useQueryClient();
  const { weekStart } = getManilaWeekBounds(selectedDate);
  const week = useQuery({
    queryKey: mealsKey(weekStart),
    queryFn: () => fetchMealWeek(selectedDate),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: mealsKey(weekStart) });
  const lastWeekStart = addCalendarDays(weekStart, -7);
  const lastWeek = useQuery({
    queryKey: mealsKey(lastWeekStart),
    queryFn: () => fetchMealWeek(lastWeekStart),
  });

  const cells = buildMealWeek(weekStart, week.data?.meals ?? [], expenses);
  const spent = mealWeekSpent(cells);
  const today = getManilaDateString();
  // Wait for both weeks: copying before this week has loaded could replace what is planned.
  const copyable =
    week.data && lastWeek.data
      ? mealsToCopy(buildMealWeek(lastWeekStart, lastWeek.data.meals, expenses), cells, today)
      : [];
  const money = (c: number) => formatPHP(c, { discrete: discreteMode });

  const [editing, setEditing] = useState<{
    date: string;
    slot: MealSlot;
    text: string;
    hadPlan: boolean;
  } | null>(null);
  const startEdit = (cell: MealCell) =>
    setEditing({
      date: cell.date,
      slot: cell.slot,
      text: cell.planned?.title ?? '',
      hadPlan: Boolean(cell.planned),
    });
  // Phones show one day at a time. A new day picked elsewhere in Planner wins.
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [picked, setPicked] = useState({ from: selectedDate, date: selectedDate });
  const shownDate = picked.from === selectedDate ? picked.date : selectedDate;
  const setPickedDate = (date: string) => setPicked({ from: selectedDate, date });
  const [saving, setSaving] = useState(false);

  const saveMeal = async (title: string) => {
    if (!editing) return;
    setSaving(true);
    try {
      await saveMealPlan(editing.date, editing.slot, title);
      setEditing(null);
      await refresh();
    } catch {
      showToast?.('Could not save that meal. Try again.');
    } finally {
      setSaving(false);
    }
  };

  /** Saves a few at a time. Returns the ones that were saved. */
  const saveMeals = async (meals: MealToCopy[]): Promise<MealToCopy[]> => {
    const saved: MealToCopy[] = [];
    for (let i = 0; i < meals.length; i += 5) {
      const batch = meals.slice(i, i + 5);
      const results = await Promise.allSettled(
        batch.map((m) => saveMealPlan(m.date, m.slot, m.title))
      );
      saved.push(...batch.filter((_, n) => results[n].status === 'fulfilled'));
    }
    await refresh();
    return saved;
  };

  const [copying, setCopying] = useState(false);
  const copyLastWeek = async () => {
    setCopying(true);
    try {
      const saved = await saveMeals(copyable);
      const missed = copyable.length - saved.length;
      if (saved.length === 0) {
        showToast?.('Could not copy last week. Try again.');
        return;
      }
      showToast?.(
        `Copied ${saved.length} meal${saved.length === 1 ? '' : 's'} from last week.${
          missed ? ` ${missed} did not save, so tap it again.` : ''
        }`,
        [
          {
            label: 'Undo',
            onClick: () =>
              void saveMeals(saved.map((m) => ({ ...m, title: '' }))).then((cleared) =>
                showToast?.(
                  cleared.length === saved.length
                    ? 'Copied meals removed.'
                    : 'Some copied meals could not be removed.'
                )
              ),
          },
        ]
      );
    } finally {
      setCopying(false);
    }
  };

  const suggestions = editing ? usualMeals(editing.slot, expenses) : [];

  const dayMeals = cells.find((d) => d[0].date === shownDate) ?? cells[0];
  const plannedCount = cells.flat().filter((c) => c.planned || c.eaten.length > 0).length;

  return (
    <div className="space-y-7">
      <section aria-labelledby="meals-week-heading" className="chest-panel-lead p-5 sm:p-7">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <h2 id="meals-week-heading" className="chest-section-title">
              This week&rsquo;s meals
            </h2>
            <p className="mt-1 max-w-[56ch] text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
              Tap a meal to plan it. Food expenses logged under a meal name fill in by themselves.
            </p>
          </div>
          <p className="text-[13px] font-semibold text-[var(--c-muted)] sm:text-end">
            <span className="block text-[30px] font-semibold leading-none tracking-[-0.03em] text-[var(--c-tertiary)] tabular">
              {money(spent)}
            </span>
            <span className="mt-1.5 block">
              spent on meals, {plannedCount} of {MEAL_SLOTS.length * 7} filled in
            </span>
          </p>
        </header>

        {(copyable.length > 0 || copying) && (
          <StitchButton
            variant="outlined"
            size="sm"
            className="mb-4"
            disabled={copying}
            onClick={() => void copyLastWeek()}
          >
            <CopyPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {copying
              ? 'Copying…'
              : `Copy last week (${copyable.length} meal${copyable.length === 1 ? '' : 's'})`}
          </StitchButton>
        )}

        {week.isError && (
          <ErrorNote
            className="mb-4"
            message="Could not load your meal plan. Your logged meals still show below."
            onRetry={() => void week.refetch()}
          />
        )}

        {isPhone ? (
          <>
            <WeekStrip
              selectedDate={shownDate}
              todayDate={getManilaDateString()}
              onSelectDate={setPickedDate}
              openCount={() => 0}
              className="-mx-3 mb-3"
            />
            <ul className="divide-y divide-[var(--c-border)]">
              {dayMeals.map((cell) => (
                <li
                  key={cell.slot}
                  className="grid grid-cols-[92px_minmax(0,1fr)] items-center gap-3 py-2"
                >
                  <span className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                    {MEAL_SLOT_LABEL[cell.slot]}
                  </span>
                  <MealCellView cell={cell} money={money} onEdit={startEdit} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div
            role="region"
            aria-label="Meal plan by day"
            tabIndex={0}
            className="-mx-2 overflow-x-auto px-2 outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)]"
          >
            <table className="w-full min-w-[820px] table-fixed border-separate border-spacing-1.5">
              <caption className="sr-only">Meals planned and logged this week</caption>
              <thead>
                <tr>
                  <td className="w-[84px]" />
                  {cells.map((day) => {
                    const on = day[0].date === selectedDate;
                    return (
                      <th
                        key={day[0].date}
                        scope="col"
                        aria-current={on ? 'date' : undefined}
                        className={cn(
                          'rounded-[10px] px-2.5 py-1.5 text-start text-[13px] font-semibold',
                          on
                            ? 'bg-[var(--c-primary-btn)] text-[var(--c-on-primary)]'
                            : 'text-[var(--c-muted)]'
                        )}
                      >
                        {dayLabel(day[0].date)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {MEAL_SLOTS.map((slot, si) => (
                  <tr key={slot}>
                    <th
                      scope="row"
                      className="pt-3 align-top text-start text-[13px] font-semibold text-[var(--c-tertiary)]"
                    >
                      {MEAL_SLOT_LABEL[slot]}
                    </th>
                    {cells.map((day) => (
                      <td key={day[si].date} className="h-px align-top">
                        <MealCellView cell={day[si]} money={money} onEdit={startEdit} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <GroceryList
        items={week.data?.groceries ?? []}
        money={money}
        onChanged={refresh}
        onLogGroceries={onLogGroceries}
        accounts={accounts}
        onLogReceipt={onLogReceipt}
        showToast={showToast}
      />

      <FormDialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Plan ${MEAL_SLOT_LABEL[editing.slot].toLowerCase()}` : 'Plan a meal'}
        description={editing && friendlyDate(editing.date)}
        className="w-[min(92vw,400px)]"
      >
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveMeal(editing.text);
            }}
          >
            <div>
              <label
                htmlFor="meal-plan"
                className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
              >
                What will you eat?
              </label>
              <input
                id="meal-plan"
                autoComplete="off"
                maxLength={80}
                value={editing.text}
                onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                placeholder="e.g. Tapsilog"
                className="chest-input min-h-[42px] w-full px-3 py-2 text-[14px] pointer-coarse:min-h-11"
              />
            </div>
            {suggestions.length > 0 && (
              <div role="group" aria-labelledby="usual-meals">
                <p
                  id="usual-meals"
                  className="mb-1.5 text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Your usual
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((title) => (
                    <button
                      key={title}
                      type="button"
                      disabled={saving}
                      onClick={() => void saveMeal(title)}
                      className="min-h-9 max-w-full cursor-pointer rounded-full bg-[var(--c-soft)] px-3.5 py-1.5 text-start text-[13px] font-semibold text-[var(--c-tertiary)] transition-colors [overflow-wrap:anywhere] hover:bg-[var(--c-primary-soft)] pointer-coarse:min-h-11"
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 max-sm:flex-col-reverse">
              {editing.hadPlan && (
                <StitchButton
                  variant="outlined"
                  disabled={saving}
                  onClick={() => void saveMeal('')}
                >
                  Clear the plan
                </StitchButton>
              )}
              <StitchButton type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save meal'}
              </StitchButton>
            </div>
          </form>
        )}
      </FormDialog>
    </div>
  );
};

const MealCellView: React.FC<{
  cell: MealCell;
  money: (c: number) => string;
  onEdit: (cell: MealCell) => void;
}> = ({ cell, money, onEdit }) => {
  const label = `${MEAL_SLOT_LABEL[cell.slot]} on ${dayLabel(cell.date)}`;
  const empty = !cell.planned && cell.eaten.length === 0;
  const eaten = cell.eaten.length > 0;
  return (
    <button
      type="button"
      onClick={() => onEdit(cell)}
      aria-label={
        empty
          ? `Add ${label}`
          : `${label}: ${[
              cell.planned ? `planned ${cell.planned.title}` : '',
              ...cell.eaten.map((e) => `logged ${e.title}, ${money(e.amountCentavos)}`),
            ]
              .filter(Boolean)
              .join('; ')}. Edit the plan`
      }
      className={cn(
        'group flex h-full min-h-11 w-full flex-col items-start justify-center gap-0.5 rounded-[12px] px-2.5 py-2 text-start cursor-pointer outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] md:min-h-[60px]',
        empty
          ? 'bg-[var(--c-soft)]/55 text-[var(--c-muted)] hover:bg-[var(--c-soft)]'
          : eaten
            ? 'bg-[var(--c-primary-soft)] text-[var(--c-tertiary)]'
            : 'border border-[var(--c-border-strong)] bg-[var(--c-card-pure)] text-[var(--c-tertiary)]'
      )}
    >
      {empty && (
        <Plus className="mx-auto h-4 w-4 opacity-70 group-hover:opacity-100" aria-hidden="true" />
      )}
      {cell.planned && (
        <span className="text-[13px] font-semibold leading-snug [overflow-wrap:anywhere]">
          {cell.planned.title}
        </span>
      )}
      {cell.eaten.map((e, i) => (
        <span key={i} className="text-[13px] leading-snug [overflow-wrap:anywhere]">
          {cell.planned?.title !== e.title && <span className="font-semibold">{e.title} </span>}
          <span className="font-semibold text-[var(--c-primary-ink)] tabular">
            {money(e.amountCentavos)}
          </span>
        </span>
      ))}
    </button>
  );
};

const GroceryList: React.FC<{
  items: Array<{ id: string; name: string; priceCentavos: number; bought: boolean }>;
  money: (c: number) => string;
  onChanged: () => Promise<void>;
  onLogGroceries: (input: { title: string; amountCentavos: number }) => Promise<void>;
  accounts: AccountWallet[];
  onLogReceipt?: (input: ReceiptLogInput) => Promise<void>;
  showToast?: (message: string) => void;
}> = ({ items, money, onChanged, onLogGroceries, accounts, onLogReceipt, showToast }) => {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const bought = items.filter((g) => g.bought);
  const boughtTotal = bought.reduce((s, g) => s + g.priceCentavos, 0);

  const run = async (fn: () => Promise<void>, failMessage: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      await onChanged();
    } catch {
      showToast?.(failMessage);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="grocery-heading" className="chest-card p-5 sm:p-6">
      <h2 id="grocery-heading" className="chest-section-title">
        Grocery list
      </h2>
      <p className="mt-1 text-[13px] font-medium text-[var(--c-muted)]">
        Tick what you bought, then log it all as one Groceries expense, or scan the receipt.
      </p>
      {onLogReceipt && (
        <div className="mt-3">
          <ReceiptScanButton
            accounts={accounts}
            money={money}
            onLogReceipt={onLogReceipt}
            showToast={showToast}
          />
        </div>
      )}

      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          const cents = price.trim() ? parsePesoToCentavos(price) : 0;
          void run(async () => {
            await addGroceryItem(n, Math.max(0, cents));
            setName('');
            setPrice('');
          }, 'Could not add that item.');
        }}
      >
        <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[13px] font-semibold text-[var(--c-tertiary)]">
          Item
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            autoComplete="off"
            placeholder="Eggs, 1 tray"
            className="chest-input min-h-[42px] pointer-coarse:min-h-11 px-3 py-2 text-[14px]"
          />
        </label>
        <label className="flex w-[130px] flex-col gap-1 text-[13px] font-semibold text-[var(--c-tertiary)]">
          Price (optional)
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder="₱0"
            className="chest-input min-h-[42px] pointer-coarse:min-h-11 px-3 py-2 text-[14px] tabular-numbers"
          />
        </label>
        <StitchButton type="submit" disabled={busy || !name.trim()}>
          Add
        </StitchButton>
      </form>

      {items.length === 0 ? (
        <EmptyState icon="cart" title="Your list is empty" as="h3" className="mt-6">
          Add what you need above, then tick it off at the store.
        </EmptyState>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--c-border)]">
          <AnimatePresence initial={false}>
            {items.map((g) => (
              <motion.li
                key={g.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex min-h-12 items-center gap-3 py-1.5"
              >
                <TactileCheckButton
                  checked={g.bought}
                  onCheckedChange={() =>
                    void run(
                      () => updateGroceryItem(g.id, { bought: !g.bought }),
                      'Could not update that item.'
                    )
                  }
                  label={`${g.bought ? 'Not bought' : 'Bought'}: ${g.name}`}
                />
                <span
                  className={cn(
                    'flex-1 text-[14px] font-semibold',
                    g.bought ? 'text-[var(--c-muted)] line-through' : 'text-[var(--c-tertiary)]'
                  )}
                >
                  {g.name}
                </span>
                <span className="text-[13px] font-medium text-[var(--c-muted)] tabular">
                  {g.priceCentavos ? money(g.priceCentavos) : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void run(() => deleteGroceryItem(g.id), 'Could not remove that item.')
                  }
                  aria-label={`Remove ${g.name}`}
                  className="chest-icon-action"
                  data-tone="danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {bought.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--c-border)] pt-4">
          <p className="text-[14px] font-semibold text-[var(--c-tertiary)]">
            Bought: {bought.length} item{bought.length === 1 ? '' : 's'}, {money(boughtTotal)}
          </p>
          <StitchButton
            disabled={busy || boughtTotal === 0}
            onClick={() =>
              void run(async () => {
                await onLogGroceries({
                  title: `Groceries: ${bought.map((g) => g.name).join(', ')}`.slice(0, 120),
                  amountCentavos: boughtTotal,
                });
                await clearBoughtGroceries();
              }, 'Could not log the groceries. Your list is unchanged.')
            }
          >
            Log {money(boughtTotal)} as Groceries
          </StitchButton>
          {boughtTotal === 0 && (
            <p className="w-full text-[12px] font-semibold text-[var(--c-muted)]">
              Add prices to the ticked items to log them as an expense.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
