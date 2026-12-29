import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, Undo2 } from 'lucide-react';

import {
  ConfirmDialog,
  EmptyState,
  ErrorNote,
  FormDialog,
  NotebookPage,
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
  const label = 'mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]';

  return (
    <>
      <NotebookPage className="space-y-8">
        <section aria-label="Cravings summary">
          <h2 className="nb-title">Things I want</h2>
          <p className="mt-5 text-[14px] font-medium text-[var(--c-muted)]">
            Kept by saying no in {year}
          </p>
          <p className="nb-figure mt-1.5">{totals ? peso(totals.resistedTotal) : '₱–'}</p>
          <p className="mt-3 text-[14px] font-medium leading-relaxed text-[var(--c-tertiary)] tabular">
            {totals
              ? `${plural(totals.resistedCount, 'craving')} resisted, ${plural(totals.boughtCount, 'craving')} bought for ${peso(totals.boughtTotal)}. `
              : 'Adding up your year. '}
            <span className="nb-mark font-semibold">Write it down, wait a day, then decide.</span>
          </p>

          <form
            onSubmit={submit}
            className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_108px_auto]"
          >
            <div className="max-sm:col-span-2">
              <label htmlFor="craving-item" className={label}>
                I want…
              </label>
              <input
                id="craving-item"
                className="nb-line nb-line--hand w-full"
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
                className="nb-line w-full text-[18px] font-semibold tabular"
                placeholder="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
            <StitchButton type="submit" disabled={adding}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {adding ? 'Adding…' : 'Add'}
              <span className="sr-only"> craving</span>
            </StitchButton>
            {formError && <ErrorNote className="col-span-full" message={formError} />}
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
          <section aria-labelledby="cravings-waiting-heading">
            <h3 id="cravings-waiting-heading" className="chest-section-title nb-section">
              Still deciding{waiting.length > 0 && ` (${waiting.length})`}
            </h3>
            {waiting.length === 0 ? (
              <EmptyState
                icon="shopping-cart"
                title="Nothing on your mind"
                as="h4"
                className="mt-8"
              >
                The next time something tempts you, add it above before you pay for it.
              </EmptyState>
            ) : (
              <ul>
                {waiting.map((c) => {
                  const days = daysWaiting(c.wantedOn, today);
                  return (
                    <li key={c.id} className="nb-rule flex flex-col gap-2.5 py-3.5">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h4 className="nb-hand text-[var(--c-tertiary)]">{c.item}</h4>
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
                      <div className="flex items-center gap-2">
                        <StitchButton
                          size="sm"
                          disabled={busyId === c.id}
                          onClick={() => void decide(c, 'resisted')}
                          aria-label={`Resisted: ${c.item}`}
                          className="pointer-coarse:h-11 max-sm:flex-1"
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
                          className="pointer-coarse:h-11 max-sm:flex-1"
                        >
                          Bought
                        </StitchButton>
                        <button
                          type="button"
                          aria-label={`Remove ${c.item}`}
                          title="Remove"
                          onClick={() => setConfirmDelete(c.id)}
                          className="chest-icon-action sm:ml-auto"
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
        )}
      </NotebookPage>

      <NotebookPage>
        <section aria-labelledby="cravings-decided-heading">
          <h2 id="cravings-decided-heading" className="nb-title">
            Decided this year
          </h2>
          <p className="mb-3 mt-2 text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
            Expenses under Food › Cravings count as bought.
          </p>
          {decided.length === 0 && expenseOnly.length === 0 ? (
            <p className="nb-rule py-4 text-[14px] font-medium text-[var(--c-muted)]">
              Nothing decided yet. Mark a craving as resisted or bought and it moves here.
            </p>
          ) : (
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
          )}
        </section>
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
      </NotebookPage>
    </>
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
    <td className="[overflow-wrap:anywhere]">
      <span className="nb-hand">{name}</span>
      <span className="block text-[13px] font-medium text-[var(--c-muted)]">
        <span className="sm:hidden">{resisted ? 'Resisted' : 'Bought'}. </span>
        {note}
      </span>
    </td>
    <td className="max-sm:hidden">
      <span
        className={cn(
          'inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold',
          resisted ? 'nb-circled' : 'bg-[var(--c-soft)]'
        )}
      >
        {resisted ? 'Resisted' : 'Bought'}
      </span>
    </td>
    <td className="chest-ledger__num text-[14px] font-bold">{price}</td>
    <td className="w-11">{action}</td>
  </tr>
);
