import React, { useState } from 'react';
import {
  ErrorNote,
  FormDialog,
  FormDialogActions,
  NotebookPage,
  PencilSquares,
  StitchButton,
  StitchSegmented,
  TactileShelf,
} from '../components/ui';
import { cn } from '../lib/cn';
import { friendlyDate } from '@chestlist/domain/dates';
import { AccountWallet, ContainerSkin, SavingsGoal } from '@chestlist/domain/types';
import {
  formatPHP,
  pesosToCentavos,
  fromDbAccountType,
  getUserSafeErrorMessage,
  GENERIC_USER_ERROR,
} from '../api';
import { AlkansyaJar } from '../components/finance/AlkansyaJar';
import { CountUpNumber } from '../components/CountUpNumber';
import { ArrowLeft, Pencil, AlertTriangle } from 'lucide-react';
import { WithdrawFromGoal } from '../components/finance/WithdrawFromGoal';

interface GoalDetailViewProps {
  goal: SavingsGoal;
  accounts: AccountWallet[];
  onBack: () => void;
  onAddDeposit: (
    goalId: string,
    amountCentavos: number,
    date?: string,
    fromAccount?: string
  ) => Promise<boolean>; // returns whether goal was newly completed
  onUpdateSkin: (goalId: string, skin: ContainerSkin) => Promise<void>;
  onUpdateGoal: (
    goalId: string,
    updates: Partial<{ title: string; targetCentavos: number; deadline: string }>
  ) => Promise<void>;
  onWithdraw: (goalId: string, amountCentavos: number, toAccount: string) => Promise<void>;
}

const CONTAINER_SKIN_OPTIONS: Array<{ value: ContainerSkin; label: string }> = [
  { value: 'glass jar', label: 'Jar' },
  { value: 'bamboo', label: 'Bamboo' },
  { value: 'piggy bank', label: 'Piggy' },
];

export const GoalDetailView: React.FC<GoalDetailViewProps> = ({
  goal,
  accounts,
  onBack,
  onAddDeposit,
  onUpdateSkin,
  onUpdateGoal,
  onWithdraw,
}) => {
  const [direction, setDirection] = useState<'in' | 'out'>('in');

  // Form states
  const [depositAmountStr, setDepositAmountStr] = useState('');
  const [depositDate, setDepositDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [isTransferChecked, setIsTransferChecked] = useState(false);
  const [transferFromAccount, setTransferFromAccount] = useState(
    accounts.find((a) => a.name !== goal.backingAccount)?.name || accounts[0]?.name || 'Maya'
  );

  const [isSubmittingDeposit, setIsSubmittingDeposit] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [skinError, setSkinError] = useState<{ skin: ContainerSkin; message: string } | null>(null);

  // Edit Goal Modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(goal.title);
  const [editTargetStr, setEditTargetStr] = useState((goal.targetCentavos / 100).toString());
  const [editDeadline, setEditDeadline] = useState(goal.deadline);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  const selectedTransferAccount = isTransferChecked
    ? accounts.find((a) => a.name === transferFromAccount)
    : undefined;
  const parsedDepositAmount = parseFloat(depositAmountStr);
  const depositAmountCentavos =
    !isNaN(parsedDepositAmount) && parsedDepositAmount > 0
      ? pesosToCentavos(parsedDepositAmount)
      : 0;
  const exceedsTransferAccountBalance = Boolean(
    selectedTransferAccount && depositAmountCentavos > selectedTransferAccount.balanceCentavos
  );

  const performDeposit = async () => {
    const numericAmount = parseFloat(depositAmountStr);

    // Reject deposits of zero or less
    if (!depositAmountStr.trim() || isNaN(numericAmount) || numericAmount <= 0) {
      setDepositError('Enter an amount greater than ₱0.');
      return;
    }

    try {
      setIsSubmittingDeposit(true);
      setDepositError(null);

      const centavos = pesosToCentavos(numericAmount);
      await onAddDeposit(
        goal.id,
        centavos,
        depositDate,
        isTransferChecked ? transferFromAccount : undefined
      );

      // Reset form fields
      setDepositAmountStr('');
      setIsTransferChecked(false);
    } catch (err) {
      console.error('[Chestlist][GoalDetailView][deposit]', err);
      setDepositError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmittingDeposit(false);
    }
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performDeposit();
  };

  const performSkinUpdate = async (skin: ContainerSkin) => {
    try {
      setSkinError(null);
      await onUpdateSkin(goal.id, skin);
    } catch (err) {
      console.error('[Chestlist][GoalDetailView][updateSkin]', err);
      setSkinError({
        skin,
        message: getUserSafeErrorMessage(err),
      });
    }
  };

  const performEditGoal = async () => {
    const newTarget = parseFloat(editTargetStr);
    if (!editTitle.trim() || isNaN(newTarget) || newTarget <= 0 || !editDeadline) {
      setEditError('Please fill in all fields with valid values.');
      return;
    }

    try {
      setIsSubmittingEdit(true);
      setEditError(null);
      await onUpdateGoal(goal.id, {
        title: editTitle.trim(),
        targetCentavos: pesosToCentavos(newTarget),
        deadline: editDeadline,
      });
      setIsEditModalOpen(false);
    } catch (err) {
      console.error('[Chestlist][GoalDetailView][updateGoal]', err);
      setEditError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performEditGoal();
  };

  const pct = Math.min(100, goal.percentage);

  return (
    <>
      <NotebookPage>
        <StitchButton variant="ghost" onClick={onBack} className="-ml-3">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All savings goals
        </StitchButton>

        <section aria-labelledby="goal-heading" className="mt-4">
          <div className="flex items-start justify-between gap-3">
            <h2 id="goal-heading" className="nb-title [overflow-wrap:anywhere]">
              {goal.title}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditTitle(goal.title);
                setEditTargetStr((goal.targetCentavos / 100).toString());
                setEditDeadline(goal.deadline);
                setEditError(null);
                setIsEditModalOpen(true);
              }}
              aria-label="Edit goal"
              title="Edit goal"
              className="chest-icon-action shrink-0"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {goal.note && (
            <p className="mt-1 font-hand text-[18px] leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
              {goal.note}
            </p>
          )}

          <p className="nb-figure mt-5">
            <CountUpNumber centavos={goal.savedCentavos} />
          </p>
          <p className="mt-3 text-[16px] font-medium leading-relaxed text-[var(--c-tertiary)] tabular">
            saved of {formatPHP(goal.targetCentavos)}.{' '}
            <span className="nb-mark font-semibold">{formatPHP(goal.remainingCentavos)} to go</span>
          </p>
          <div
            role="progressbar"
            aria-label={`${goal.title} saved`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="mt-4 flex items-center gap-3"
          >
            <PencilSquares className="flex-1" percent={pct} />
            <span className="text-[14px] font-semibold text-[var(--c-tertiary)] tabular">
              {goal.percentage}%
            </span>
          </div>

          <p className="mt-4 text-[14px] font-medium leading-relaxed text-[var(--c-tertiary)]">
            {goal.isCompleted ? (
              'You reached this goal.'
            ) : goal.isDeadlinePassed ? (
              <>
                The deadline, {friendlyDate(goal.deadline, 'short')}, has passed. Edit the goal to
                pick a new date.
              </>
            ) : (
              <>
                <strong className="font-extrabold tabular">
                  {formatPHP(goal.requiredPerDayCentavos)} a day
                </strong>{' '}
                ({formatPHP(goal.requiredPerWeekCentavos)} a week) gets you there by{' '}
                {friendlyDate(goal.deadline, 'short')}, {goal.daysLeft}{' '}
                {goal.daysLeft === 1 ? 'day' : 'days'} from now.
              </>
            )}{' '}
            The money is kept in {goal.backingAccount}.
          </p>

          <div className="mt-7 flex flex-col items-center">
            <AlkansyaJar
              skin={goal.containerSkin}
              percentage={goal.percentage}
              size={200}
              className="max-sm:h-auto max-sm:w-[130px]"
            />
            <TactileShelf className="-mt-3 w-full max-w-[300px]" />
            <StitchSegmented<ContainerSkin>
              ariaLabel="Alkansya style"
              className="mt-4"
              value={goal.containerSkin}
              onValueChange={(skin) => void performSkinUpdate(skin)}
              options={CONTAINER_SKIN_OPTIONS}
            />
            {skinError && (
              <ErrorNote
                className="mt-3 w-full"
                message={skinError.message}
                onRetry={() => void performSkinUpdate(skinError.skin)}
              />
            )}
          </div>
        </section>
      </NotebookPage>

      <NotebookPage>
        <section aria-labelledby="goal-move-heading" className="space-y-5">
          <h3 id="goal-move-heading" className="nb-title">
            Move money
          </h3>
          {goal.savedCentavos > 0 && (
            <StitchSegmented<'in' | 'out'>
              ariaLabel="Move money"
              className="w-full"
              value={direction}
              onValueChange={setDirection}
              options={[
                { value: 'in', label: 'Put money in' },
                { value: 'out', label: 'Take money out' },
              ]}
            />
          )}
          {direction === 'out' && goal.savedCentavos > 0 ? (
            <WithdrawFromGoal goal={goal} accounts={accounts} onWithdraw={onWithdraw} />
          ) : (
            <form onSubmit={handleDepositSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="deposit-amount-field"
                  className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]"
                >
                  Amount
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--color-muted)]">
                    ₱
                  </span>
                  <input
                    id="deposit-amount-field"
                    type="number"
                    step="any"
                    min="1"
                    placeholder="e.g. 500"
                    value={depositAmountStr}
                    aria-invalid={depositError ? 'true' : 'false'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDepositAmountStr(val);
                      const num = parseFloat(val);
                      if (!isNaN(num) && num > 0) {
                        setDepositError(null);
                      }
                    }}
                    className="nb-line w-full pl-8 text-[20px] font-semibold tabular"
                  />
                </div>
                {depositError && (
                  <ErrorNote
                    className="mt-2"
                    message={depositError}
                    busy={isSubmittingDeposit}
                    onRetry={
                      depositError === GENERIC_USER_ERROR ? () => void performDeposit() : undefined
                    }
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="deposit-date-field"
                  className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]"
                >
                  Date
                </label>
                <input
                  id="deposit-date-field"
                  type="date"
                  value={depositDate}
                  onChange={(e) => setDepositDate(e.target.value)}
                  required
                  className="nb-line w-full text-[14px]"
                />
              </div>

              {/* Optional "Also record a transfer from [account]" checkbox */}
              <div className="pt-1">
                <label className="flex items-center gap-2 min-h-11 text-[14px] text-[var(--c-tertiary)] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isTransferChecked}
                    onChange={(e) => setIsTransferChecked(e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--c-primary-ink)] focus:ring-[var(--color-primary)]"
                  />
                  <span>Take it from one of my accounts</span>
                </label>

                {isTransferChecked && (
                  <div className="mt-2.5 pl-6 animate-in fade-in duration-150">
                    <label className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]">
                      Account
                    </label>
                    <select
                      value={transferFromAccount}
                      onChange={(e) => setTransferFromAccount(e.target.value)}
                      className="nb-line w-full cursor-pointer text-[14px]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.name}>
                          {a.name} · {fromDbAccountType(a.type)} ({formatPHP(a.balanceCentavos)})
                        </option>
                      ))}
                    </select>
                    {exceedsTransferAccountBalance && selectedTransferAccount && (
                      <p
                        role="status"
                        className="mt-1.5 text-xs text-[var(--c-sticky-muted)] bg-[var(--c-warning-soft)] border border-[var(--c-sticky-border)] rounded-[10px] px-2.5 py-2 flex items-start gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-warning)] shrink-0 mt-0.5" />
                        <span>
                          This is more than the balance in {selectedTransferAccount.name}. You can
                          still save it, but you may want to update your balance.
                        </span>
                      </p>
                    )}
                    <p className="text-[12px] text-[var(--color-muted)] mt-1">
                      Moves funds to {goal.backingAccount} while keeping all-accounts total
                      identical.
                    </p>
                  </div>
                )}
              </div>

              <StitchButton
                type="submit"
                className="w-full"
                disabled={isSubmittingDeposit || !depositAmountStr}
              >
                {isSubmittingDeposit ? 'Adding…' : 'Add to savings'}
              </StitchButton>
            </form>
          )}
        </section>
      </NotebookPage>

      <NotebookPage>
        <section aria-labelledby="goal-history-heading">
          <h3 id="goal-history-heading" className="chest-section-title nb-section">
            History
          </h3>
          {goal.deposits.length === 0 ? (
            <p className="py-2 text-[14px] font-medium text-[var(--c-muted)]">
              No deposits yet. Your first one drops the first coins in.
            </p>
          ) : (
            <table className="chest-ledger">
              <caption className="sr-only">Money in and out of {goal.title}</caption>
              <thead className="max-sm:sr-only">
                <tr>
                  <th scope="col" className="max-sm:hidden">
                    Date
                  </th>
                  <th scope="col">What</th>
                  <th scope="col" className="chest-ledger__num">
                    <span className="block text-end">Amount</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {goal.deposits.map((dep) => {
                  const out = dep.kind === 'withdrawal' || dep.amountCentavos < 0;
                  return (
                    <tr key={dep.id} className="chest-ledger__row text-[var(--c-tertiary)]">
                      <td className="text-[13px] font-medium max-sm:hidden">
                        {friendlyDate(dep.date, 'short')}
                      </td>
                      <td className="text-[14px] font-bold [overflow-wrap:anywhere]">
                        {out ? 'Taken out' : 'Deposit'}
                        {dep.fromAccount && `${out ? ' to' : ' from'} ${dep.fromAccount}`}
                        <span className="block text-[13px] font-medium text-[var(--c-muted)] sm:hidden">
                          {friendlyDate(dep.date, 'short')}
                        </span>
                      </td>
                      <td
                        className={cn(
                          'chest-ledger__num text-[14px] font-bold',
                          out && 'text-[var(--c-muted)]'
                        )}
                      >
                        {out ? '−' : '+'}
                        {formatPHP(Math.abs(dep.amountCentavos))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </NotebookPage>

      <FormDialog
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit goal"
        className="w-[min(92vw,420px)]"
      >
        <form onSubmit={handleEditSubmit} noValidate className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]">
              Name
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]">
              Target
            </label>
            <input
              type="number"
              step="any"
              min="1"
              value={editTargetStr}
              onChange={(e) => setEditTargetStr(e.target.value)}
              required
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers font-medium"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-bold text-[var(--c-tertiary)]">
              Deadline
            </label>
            <input
              type="date"
              value={editDeadline}
              onChange={(e) => setEditDeadline(e.target.value)}
              required
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
            />
          </div>

          {editError && (
            <ErrorNote
              message={editError}
              busy={isSubmittingEdit}
              onRetry={editError === GENERIC_USER_ERROR ? () => void performEditGoal() : undefined}
            />
          )}

          <FormDialogActions
            onCancel={() => setIsEditModalOpen(false)}
            busy={isSubmittingEdit}
            submitLabel="Save changes"
          />
        </form>
      </FormDialog>
    </>
  );
};
