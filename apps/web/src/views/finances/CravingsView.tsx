import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, Undo2 } from 'lucide-react';

import {
  ConfirmDialog,
  EmptyState,
  ErrorNote,
  FormDialog,
  StitchButton,
} from '../../components/ui';
import { cn } from '../../lib/cn';
import { friendlyDate, getManilaDateString } from '@chestlist/domain/dates';
import {
  combineCravingsWithExpenses,
  daysWaiting,
  isCravingExpense,
  MAX_CRAVING_ITEM,
  MAX_CRAVING_PRICE,
} from '@chestlist/domain/achievementsCravings';
import { formatPHP } from '@chestlist/domain/money';
import { addCraving, decideCraving, listCravings, removeCraving } from '../../services/extras';
import type {
  AccountWallet,
  Craving,
  CravingStatus,
  CravingTotals,
  Expense,
} from '@chestlist/domain/types';

/** What the Bought flow sends to Add expense (Food › Cravings, ADR-042). */
export interface CravingExpenseInput {
  title: string;
  amountCentavos: number;
  category: 'Food';
  subcategoryLabel: string;
  categoryUserConfirmed: boolean;
  date: string;
  account?: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const CravingsView: React.FC<{
  showToast?: (m: string) => void;
  discreteMode?: boolean;
  /** Expenses under Food › Cravings count as Bought (ADR-042). */
  expenses?: Expense[];
  accounts?: AccountWallet[];
  onLogExpense?: (data: CravingExpenseInput) => Promise<void>;
}> = ({ showToast, discreteMode = false, expenses = [], accounts = [], onLogExpense }) => {
  const peso = (n: number) => formatPHP(Math.round(n * 100), { discrete: discreteMode });
  const today = getManilaDateString();
  const year = Number(today.slice(0, 4));
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{
    key: number;
    data: { cravings: Craving[]; totals: CravingTotals } | null;
    error: string | null;
  } | null>(null);
  const [item, setItem] = useState('');
  const [price, setPrice] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const [logAccount, setLogAccount] = useState('');

  useEffect(() => {
    let ignore = false;
    const key = reloadKey;
    listCravings(year)
      .then((data) => !ignore && setResult({ key, data, error: null }))
      .catch(
        (err: unknown) =>
          !ignore &&
          setResult({
            key,
            data: null,
            error: err instanceof Error ? err.message : 'Could not load your cravings.',
          })
      );
    return () => {
      ignore = true;
    };
  }, [reloadKey, year]);

  const current = result?.key === reloadKey ? result : null;
  const data = current?.data ?? null;
  const waiting = (data?.cravings ?? []).filter((c) => c.status === 'waiting');
  const decided = (data?.cravings ?? []).filter((c) => c.status !== 'waiting');
  const combined = data
    ? combineCravingsWithExpenses(
        data.cravings,
        expenses.filter(isCravingExpense).map((e) => ({
          id: e.id,
          title: e.title,
          amountCentavos: e.amountCentavos,
          date: e.date,
        })),
        year
      )
    : null;
  const totals = combined?.totals ?? data?.totals ?? null;
  const expenseOnly = combined?.expenseOnly ?? [];

  /** Marks a craving Bought and logs it as a Food › Cravings expense. */
  const buyAndLog = async (c: Craving) => {
    if (!onLogExpense) return;
    setBusyId(c.id);
    try {
      await onLogExpense({
        title: c.item,
        amountCentavos: Math.round(c.price * 100),
        category: 'Food',
        subcategoryLabel: 'Cravings',
        categoryUserConfirmed: true,
        date: today,
        account: logAccount || activeAccounts[0]?.name || undefined,
      });
      await decideCraving(c.id, 'bought');
      setLoggingId(null);
      setReloadKey((k) => k + 1);
      showToast?.(`Bought and logged ${peso(c.price)} under Food › Cravings.`);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not log that expense.');
    } finally {
      setBusyId(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(price);
    if (!item.trim()) return setFormError('What do you want to buy?');
    if (!Number.isFinite(amount) || amount < 0 || amount > MAX_CRAVING_PRICE) {
      return setFormError('Enter the price in pesos.');
    }
    setAdding(true);
    setFormError(null);
    try {
      await addCraving(item.trim(), Math.round(amount * 100) / 100);
      setItem('');
      setPrice('');
      setReloadKey((k) => k + 1);
      showToast?.('Added. Sleep on it, then decide tomorrow.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add that.');
    } finally {
      setAdding(false);
    }
  };

  const decide = async (c: Craving, status: CravingStatus) => {
    setBusyId(c.id);
    try {
      await decideCraving(c.id, status);
      setReloadKey((k) => k + 1);
      if (status === 'resisted') showToast?.(`Nice! You kept ${peso(c.price)}.`);
      if (status === 'bought') {
        setLoggingId(null);
        showToast?.('Marked as bought.');
      }
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not update that.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (c: Craving) => {
    setBusyId(c.id);
    try {
      await removeCraving(c.id);
      setConfirmDelete(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not remove that.');
    } finally {
      setBusyId(null);
    }
  };

  const logging = waiting.find((c) => c.id === loggingId);
  const removing = waiting.find((c) => c.id === confirmDelete);
  const field =
    'chest-input min-h-[42px] w-full min-w-0 px-3 py-2 text-[14px] pointer-coarse:min-h-11';
  const label = 'mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]';

  return (
    <div className="space-y-7">
      <section
        aria-label="Cravings summary"
        className="chest-panel-lead grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-10"
      >
        <div className="flex min-w-0 flex-col">
          <p className="text-[14px] font-medium text-[var(--c-muted)]">
            Kept by saying no in {year}
          </p>
          <p className="mt-1.5 text-[46px] font-semibold leading-none tracking-[-0.035em] text-[var(--c-tertiary)] tabular sm:text-[60px]">
            {totals ? peso(totals.resistedTotal) : '₱–'}
          </p>
          <p className="mt-3 text-[14px] font-semibold text-[var(--c-muted)] tabular">
            {totals
              ? `${plural(totals.resistedCount, 'craving')} resisted, ${plural(totals.boughtCount, 'craving')} bought for ${peso(totals.boughtTotal)}`
              : 'Adding up your year'}
          </p>
          <p className="mt-5 max-w-[52ch] border-t border-[var(--c-border)] pt-4 text-[14px] font-medium leading-relaxed text-[var(--c-tertiary)]">
            Write down what you want, wait a day, then decide. Expenses under Food › Cravings count
            as bought.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="grid grid-cols-[minmax(0,1fr)_112px] content-start gap-x-3 gap-y-4 max-lg:border-t max-lg:border-[var(--c-border)] max-lg:pt-5"
        >
          <div>
            <label htmlFor="craving-item" className={label}>
              I want…
            </label>
            <input
              id="craving-item"
              className={field}
              maxLength={MAX_CRAVING_ITEM}
              autoComplete="off"
              placeholder="e.g. New sneakers"
              value={item}
              onChange={(e) => setItem(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="craving-price" className={label}>
              Price (₱)
            </label>
            <input
              id="craving-price"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              className={field}
              placeholder="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          {formError && <ErrorNote className="col-span-2" message={formError} />}
          <StitchButton type="submit" disabled={adding} className="col-span-2">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {adding ? 'Adding…' : 'Add craving'}
          </StitchButton>
        </form>
      </section>

      {current?.error ? (
        <ErrorNote message={current.error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data ? (
        <p
          role="status"
          className="flex items-center justify-center gap-2 py-10 text-[13px] font-semibold text-[var(--c-muted)]"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading your cravings…
        </p>
      ) : (
        <>
          <section aria-labelledby="cravings-waiting-heading">
            <h2 id="cravings-waiting-heading" className="chest-section-title mb-4">
              Still deciding{waiting.length > 0 && ` (${waiting.length})`}
            </h2>
            {waiting.length === 0 ? (
              <EmptyState icon="cart" title="Nothing on your mind" as="h3">
                The next time something tempts you, add it above before you pay for it.
              </EmptyState>
            ) : (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {waiting.map((c) => {
                  const days = daysWaiting(c.wantedOn, today);
                  return (
                    <li key={c.id} className="chest-card flex flex-col gap-4 p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-[19px] leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                            {c.item}
                          </h3>
                          <p className="mt-0.5 text-[13px] font-semibold text-[var(--c-muted)]">
                            {days === 0
                              ? 'Added today. Sleep on it first.'
                              : `Waiting ${plural(days, 'day')}. Time to decide.`}
                          </p>
                        </div>
                        <p className="pt-0.5 text-[18px] font-semibold text-[var(--c-tertiary)] tabular">
                          {peso(c.price)}
                        </p>
                      </div>
                      <div className="mt-auto flex items-center gap-2">
                        <StitchButton
                          size="sm"
                          disabled={busyId === c.id}
                          onClick={() => void decide(c, 'resisted')}
                          aria-label={`Resisted: ${c.item}`}
                          className="flex-1 pointer-coarse:h-11"
                        >
                          Resisted
                        </StitchButton>
                        <StitchButton
                          size="sm"
                          variant="outlined"
                          disabled={busyId === c.id}
                          aria-label={`Bought: ${c.item}`}
                          onClick={() =>
                            onLogExpense ? setLoggingId(c.id) : void decide(c, 'bought')
                          }
                          className="flex-1 pointer-coarse:h-11"
                        >
                          Bought
                        </StitchButton>
                        <button
                          type="button"
                          aria-label={`Remove ${c.item}`}
                          title="Remove"
                          onClick={() => setConfirmDelete(c.id)}
                          className="chest-icon-action"
                          data-tone="danger"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {(decided.length > 0 || expenseOnly.length > 0) && (
            <section aria-labelledby="cravings-decided-heading" className="chest-card p-4 sm:p-6">
              <h2 id="cravings-decided-heading" className="chest-section-title mb-3">
                Decided this year
              </h2>
              <table className="chest-ledger">
                <caption className="sr-only">Cravings you decided on in {year}</caption>
                <thead className="max-sm:sr-only">
                  <tr>
                    <th scope="col">Craving</th>
                    <th scope="col" className="max-sm:hidden">
                      Decision
                    </th>
                    <th scope="col" className="chest-ledger__num">
                      <span className="block text-end">Price</span>
                    </th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {expenseOnly.map((e) => (
                    <DecidedRow
                      key={`exp-${e.id}`}
                      name={e.title}
                      note={`From expenses, ${friendlyDate(e.date, 'short')}`}
                      resisted={false}
                      price={formatPHP(e.amountCentavos, { discrete: discreteMode })}
                    />
                  ))}
                  {decided.map((c) => (
                    <DecidedRow
                      key={c.id}
                      name={c.item}
                      resisted={c.status === 'resisted'}
                      price={peso(c.price)}
                      action={
                        <button
                          type="button"
                          aria-label={`Undo decision for ${c.item}`}
                          title="Undo"
                          disabled={busyId === c.id}
                          onClick={() => void decide(c, 'waiting')}
                          className="chest-icon-action"
                        >
                          <Undo2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      }
                    />
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}

      <FormDialog
        open={Boolean(logging)}
        onClose={() => setLoggingId(null)}
        title="Bought it"
        description={
          logging &&
          `${logging.item}, ${peso(logging.price)}. Log it under Food › Cravings so your budget stays right.`
        }
        className="w-[min(92vw,420px)]"
      >
        {logging && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void buyAndLog(logging);
            }}
          >
            {activeAccounts.length > 0 && (
              <div>
                <label htmlFor="craving-account" className={label}>
                  Paid with
                </label>
                <select
                  id="craving-account"
                  className={field}
                  value={logAccount || activeAccounts[0].name}
                  onChange={(e) => setLogAccount(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 max-sm:flex-col-reverse">
              <StitchButton
                variant="outlined"
                disabled={busyId === logging.id}
                onClick={() => void decide(logging, 'bought')}
              >
                Only mark as bought
              </StitchButton>
              <StitchButton type="submit" disabled={busyId === logging.id}>
                {busyId === logging.id ? 'Logging…' : 'Log expense'}
              </StitchButton>
            </div>
          </form>
        )}
      </FormDialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Remove this craving?"
        description={
          removing
            ? `“${removing.item}” leaves your list. It won't count as resisted or bought.`
            : ''
        }
        confirmLabel="Remove craving"
        busyLabel="Removing…"
        busy={Boolean(removing) && busyId === removing?.id}
        onConfirm={() => removing && void remove(removing)}
      />
    </div>
  );
};

const DecidedRow: React.FC<{
  name: string;
  note?: string;
  resisted: boolean;
  price: string;
  action?: React.ReactNode;
}> = ({ name, note, resisted, price, action }) => (
  <tr className="chest-ledger__row text-[var(--c-tertiary)]">
    <td className="text-[14px] font-semibold [overflow-wrap:anywhere]">
      {name}
      <span className="block text-[13px] font-medium text-[var(--c-muted)]">
        <span className="sm:hidden">{resisted ? 'Resisted' : 'Bought'}. </span>
        {note}
      </span>
    </td>
    <td className="max-sm:hidden">
      <span
        className={cn(
          'inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold',
          resisted ? 'bg-[var(--c-secondary-soft)]' : 'bg-[var(--c-soft)]'
        )}
      >
        {resisted ? 'Resisted' : 'Bought'}
      </span>
    </td>
    <td className="chest-ledger__num text-[14px] font-semibold">{price}</td>
    <td className="w-11">{action}</td>
  </tr>
);
