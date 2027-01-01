import React, { useState } from 'react';
import {
  ErrorNote,
  FormDialog,
  FormDialogActions,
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
    <div className="space-y-6 animate-in fade-in duration-300">
      <StitchButton variant="ghost" onClick={onBack} className="-ml-3">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All savings goals
      </StitchButton>

      <section
        aria-labelledby="goal-heading"
        className="chest-panel-lead grid grid-cols-1 gap-6 overflow-hidden p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10"
      >
        <div className="flex min-w-0 flex-col">
          <div className="flex items-start justify-between gap-3">
            <h2
              id="goal-heading"
              className="font-display text-[28px] leading-tight text-[var(--c-tertiary)] [overflow-wrap:anywhere]"
            >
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

          <p className="mt-6 text-[46px] font-semibold leading-none tracking-[-0.035em] text-[var(--c-tertiary)] tabular sm:text-[56px]">
            <CountUpNumber centavos={goal.savedCentavos} />
          </p>
          <p className="mt-2 text-[14px] font-semibold text-[var(--c-muted)] tabular">
            saved of {formatPHP(goal.targetCentavos)}
          </p>
          <div
            role="progressbar"
            aria-label={`${goal.title} saved`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="chest-meter mt-5 !h-4"
          >
            <div
              className="chest-meter__fill chest-fill-in bg-[var(--c-secondary)]"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[13px] font-semibold text-[var(--c-muted)] tabular">
            <span>{goal.percentage}% there</span>
            <span>{formatPHP(goal.remainingCentavos)} to go</span>
          </p>

          <p className="mt-5 border-t border-[var(--c-border)] pt-4 text-[14px] font-medium leading-relaxed text-[var(--c-tertiary)]">
            {goal.isCompleted ? (
              'You reached this goal.'
            ) : goal.isDeadlinePassed ? (
              <>
                The deadline, {friendlyDate(goal.deadline, 'short')}, has passed. Edit the goal to
                pick a new date.
              </>
            ) : (
              <>
                <strong className="font-semibold tabular">
                  {formatPHP(goal.requiredPerDayCentavos)} a day
                </strong>{' '}
                ({formatPHP(goal.requiredPerWeekCentavos)} a week) gets you there by{' '}
                {friendlyDate(goal.deadline, 'short')}, {goal.daysLeft}{' '}
                {goal.daysLeft === 1 ? 'day' : 'days'} from now.
              </>
            )}{' '}
            The money is kept in {goal.backingAccount}.
          </p>
        </div>

        <div className="flex flex-col items-center justify-end max-lg:order-first">
          <AlkansyaJar
            skin={goal.containerSkin}
            percentage={goal.percentage}
            size={230}
            className="max-lg:h-auto max-lg:w-[150px]"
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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section
          aria-labelledby="goal-history-heading"
          className="chest-card p-4 max-lg:order-1 sm:p-6"
        >
          <h3 id="goal-history-heading" className="chest-section-title mb-3">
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
                      <td className="text-[14px] font-semibold [overflow-wrap:anywhere]">
                        {out ? 'Taken out' : 'Deposit'}
                        {dep.fromAccount && `${out ? ' to' : ' from'} ${dep.fromAccount}`}
                        <span className="block text-[13px] font-medium text-[var(--c-muted)] sm:hidden">
                          {friendlyDate(dep.date, 'short')}
                        </span>
                      </td>
                      <td
                        className={cn(
                          'chest-ledger__num text-[14px] font-semibold',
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

        <section aria-label="Move money" className="chest-card space-y-5 p-5 sm:p-6">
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
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Amount
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[var(--color-muted)]">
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
                    className={`chest-input w-full pl-8 pr-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers font-medium ${
                      depositError ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
                    }`}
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
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Date
                </label>
                <input
                  id="deposit-date-field"
                  type="date"
                  value={depositDate}
                  onChange={(e) => setDepositDate(e.target.value)}
                  required
                  className="chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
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
                    <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
                      Account
                    </label>
                    <select
                      value={transferFromAccount}
                      onChange={(e) => setTransferFromAccount(e.target.value)}
                      className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] cursor-pointer"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.name}>
                          {a.name}, {fromDbAccountType(a.type)} ({formatPHP(a.balanceCentavos)})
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
      </div>

      <FormDialog
        open={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit goal"
        className="w-[min(92vw,420px)]"
      >
        <form onSubmit={handleEditSubmit} noValidate className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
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
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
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
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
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
    </div>
  );
};
