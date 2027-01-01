import React, { useState } from 'react';
import type { AccountWallet, SavingsGoal } from '@chestlist/domain/types';
import { formatPHP, getUserSafeErrorMessage, pesosToCentavos } from '../../api';
import { StitchButton } from '../ui';

interface WithdrawFromGoalProps {
  goal: SavingsGoal;
  accounts: AccountWallet[];
  onWithdraw: (goalId: string, amountCentavos: number, toAccount: string) => Promise<void>;
}

/**
 * Take money out of a savings goal (ADR-062). Asks once, naming the amount and
 * where it goes, before anything is saved.
 */
export const WithdrawFromGoal: React.FC<WithdrawFromGoalProps> = ({
  goal,
  accounts,
  onWithdraw,
}) => {
  const active = accounts.filter((a) => !a.isArchived);
  const [amountStr, setAmountStr] = useState('');
  const [toAccount, setToAccount] = useState(goal.backingAccount);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = parseFloat(amountStr);
  const amountCentavos = !isNaN(amount) && amount > 0 ? pesosToCentavos(amount) : 0;

  const check = (): boolean => {
    if (amountCentavos <= 0) {
      setError('Enter an amount greater than ₱0.');
      return false;
    }
    if (amountCentavos > goal.savedCentavos) {
      setError(`This goal has ${formatPHP(goal.savedCentavos)} saved.`);
      return false;
    }
    setError(null);
    return true;
  };

  const confirm = async () => {
    try {
      setBusy(true);
      await onWithdraw(goal.id, amountCentavos, toAccount);
      setAmountStr('');
      setAsking(false);
    } catch (err) {
      setError(getUserSafeErrorMessage(err));
      setAsking(false);
    } finally {
      setBusy(false);
    }
  };

  if (goal.savedCentavos <= 0) return null;

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (check()) setAsking(true);
      }}
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="withdraw-amount"
            className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
          >
            Amount
          </label>
          <div className="relative">
            <span
              className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--c-muted)]"
              aria-hidden="true"
            >
              ₱
            </span>
            <input
              id="withdraw-amount"
              type="number"
              inputMode="decimal"
              step="any"
              min="1"
              value={amountStr}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? 'withdraw-error' : undefined}
              onChange={(e) => {
                setAmountStr(e.target.value);
                setAsking(false);
                setError(null);
              }}
              className="chest-input w-full pl-7 pr-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers"
            />
          </div>
        </div>
        <div>
          <label
            htmlFor="withdraw-to"
            className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
          >
            Send it to
          </label>
          <select
            id="withdraw-to"
            value={toAccount}
            onChange={(e) => {
              setToAccount(e.target.value);
              setAsking(false);
            }}
            className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] cursor-pointer"
          >
            {!active.some((a) => a.name === goal.backingAccount) && (
              <option value={goal.backingAccount}>{goal.backingAccount}</option>
            )}
            {active.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p id="withdraw-error" role="alert" className="text-xs font-semibold text-[var(--c-alert)]">
          {error}
        </p>
      )}

      {asking ? (
        <div
          role="group"
          aria-label="Confirm withdrawal"
          className="rounded-[14px] bg-[var(--c-soft)] p-4 space-y-3"
        >
          <p className="text-[14px] font-semibold text-[var(--c-tertiary)]">
            Take {formatPHP(amountCentavos)} out of {goal.title} and send it to {toAccount}?
          </p>
          <div className="flex flex-wrap gap-2">
            <StitchButton type="button" disabled={busy} onClick={() => void confirm()}>
              {busy ? 'Taking it out…' : 'Yes, take it out'}
            </StitchButton>
            <StitchButton variant="outlined" disabled={busy} onClick={() => setAsking(false)}>
              Keep it saved
            </StitchButton>
          </div>
        </div>
      ) : (
        <StitchButton type="submit" variant="outlined" disabled={!amountStr} className="w-full">
          Take it out
        </StitchButton>
      )}
    </form>
  );
};
