import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, Trash2 } from 'lucide-react';
import {
  EmptyState,
  ErrorNote,
  FormDialog,
  InkCheck,
  StitchButton,
  NotebookPage,
  WeekStrip,
} from '../../components/ui';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { friendlyDate, getManilaDateString, getManilaWeekBounds } from '@chestlist/domain/dates';
import { formatPHP, parsePesoToCentavos } from '@chestlist/domain/money';
import {
  MEAL_SLOTS,
  MEAL_SLOT_LABEL,
  buildMealWeek,
  mealWeekSpent,
  type MealCell,
} from '@chestlist/domain/meals';
import type { AccountWallet, Expense, MealSlot } from '@chestlist/domain/types';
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
  showToast?: (message: string) => void;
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

  const cells = buildMealWeek(weekStart, week.data?.meals ?? [], expenses);
  const spent = mealWeekSpent(cells);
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

  const dayMeals = cells.find((d) => d[0].date === shownDate) ?? cells[0];
  const plannedCount = cells.flat().filter((c) => c.planned || c.eaten.length > 0).length;

  return (
    <NotebookPage wide className="space-y-10">
      <section aria-labelledby="meals-week-heading">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <h2 id="meals-week-heading" className="nb-title">
              This week&rsquo;s meals
            </h2>
            <p className="mt-1 max-w-[56ch] text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
              Tap a meal to plan it. Food expenses logged under a meal name fill in by themselves.
            </p>
          </div>
          <p className="text-[13px] font-semibold text-[var(--c-muted)] sm:text-end">
            <span className="block font-display text-[34px] font-medium leading-none tracking-[-0.03em] text-[var(--c-tertiary)] tabular">
              {money(spent)}
            </span>
            <span className="mt-1.5 block">
              spent on meals, {plannedCount} of {MEAL_SLOTS.length * 7} filled in
            </span>
          </p>
        </header>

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
            <ul>
              {dayMeals.map((cell) => (
                <li
                  key={cell.slot}
                  className="nb-rule grid grid-cols-[84px_minmax(0,1fr)] items-center gap-3 py-1"
                >
                  <span className="text-[13px] font-bold text-[var(--c-tertiary)]">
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
            <table className="w-full min-w-[820px] table-fixed border-collapse">
              <caption className="sr-only">Meals planned and logged this week</caption>
              <thead>
                <tr>
                  <td className="w-[92px] border-b-2 border-[var(--c-tertiary)]" />
                  {cells.map((day) => {
                    const on = day[0].date === selectedDate;
                    return (
                      <th
                        key={day[0].date}
                        scope="col"
                        aria-current={on ? 'date' : undefined}
                        className={cn(
                          'border-b-2 border-[var(--c-tertiary)] px-1 pb-2 text-start text-[13px] font-semibold',
                          on ? 'text-[var(--c-tertiary)]' : 'text-[var(--c-muted)]'
                        )}
                      >
                        <span className={cn('inline-block px-2 py-1', on && 'nb-circled')}>
                          {dayLabel(day[0].date)}
                        </span>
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
                      className="nb-rule py-3 pe-2 text-start text-[13px] font-semibold text-[var(--c-tertiary)]"
                    >
                      {MEAL_SLOT_LABEL[slot]}
                    </th>
                    {cells.map((day) => (
                      <td
                        key={day[si].date}
                        className="nb-rule h-px border-s border-[var(--c-border)] align-top"
                      >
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
                className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]"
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
    </NotebookPage>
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
        'group flex h-full min-h-11 w-full flex-col items-start justify-center gap-0.5 rounded-[4px] px-2.5 py-2 text-start cursor-pointer outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-[var(--ring-focus)] md:min-h-[60px]',
        empty
          ? 'text-[var(--c-muted)] hover:bg-[var(--c-soft)]'
          : eaten
            ? 'bg-[var(--c-primary-soft)] text-[var(--c-tertiary)]'
            : 'text-[var(--c-tertiary)] hover:bg-[var(--c-soft)]'
      )}
    >
      {empty && (
        <Plus className="mx-auto h-4 w-4 opacity-70 group-hover:opacity-100" aria-hidden="true" />
      )}
      {cell.planned && <span className="nb-hand text-[19px]">{cell.planned.title}</span>}
      {cell.eaten.map((e, i) => (
        <span key={i} className="text-[13px] leading-snug [overflow-wrap:anywhere]">
          {cell.planned?.title !== e.title && <span className="font-bold">{e.title} </span>}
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
    <section
      aria-labelledby="grocery-heading"
      className="grid grid-cols-1 gap-x-14 gap-y-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
    >
      <div>
        <h2 id="grocery-heading" className="nb-title">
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
          <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[13px] font-bold text-[var(--c-tertiary)]">
            Item
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              autoComplete="off"
              placeholder="Eggs, 1 tray"
              className="nb-line nb-line--hand"
            />
          </label>
          <label className="flex w-[116px] flex-col gap-1 text-[13px] font-bold text-[var(--c-tertiary)]">
            Price (optional)
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              placeholder="₱0"
              className="nb-line w-full text-[18px] font-semibold tabular"
            />
          </label>
          <StitchButton type="submit" disabled={busy || !name.trim()}>
            Add
          </StitchButton>
        </form>
      </div>

      <div>
        {items.length === 0 ? (
          <EmptyState icon="shopping-cart" title="Your list is empty" as="h3" className="mt-6">
            Write down what you need, then tick it off at the store.
          </EmptyState>
        ) : (
          <ul className="mt-2">
            <AnimatePresence initial={false}>
              {items.map((g) => (
                <motion.li
                  key={g.id}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="nb-rule flex min-h-12 items-center gap-2 py-1"
                >
                  <InkCheck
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
                      'nb-hand min-w-0 flex-1',
                      g.bought ? 'text-[var(--c-muted)] line-through' : 'text-[var(--c-tertiary)]'
                    )}
                  >
                    {g.name}
                  </span>
                  <span className="text-[13px] font-bold text-[var(--c-muted)] tabular">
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
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] font-bold text-[var(--c-tertiary)]">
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
      </div>
    </section>
  );
};
