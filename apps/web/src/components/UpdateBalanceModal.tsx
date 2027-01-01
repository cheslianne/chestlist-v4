import React, { useState, useEffect } from 'react';
import { AccountWallet } from '@chestlist/domain/types';
import { formatPHP, pesosToCentavos, getUserSafeErrorMessage, GENERIC_USER_ERROR } from '../api';
import { ArrowUpRight, ArrowDownLeft, CheckCircle2 } from 'lucide-react';
import { ErrorNote, FormDialog, FormDialogActions } from './ui';

interface UpdateBalanceModalProps {
  account: AccountWallet | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateBalance: (accountId: string, newBalanceCentavos: number) => Promise<any>;
}

export const UpdateBalanceModal: React.FC<UpdateBalanceModalProps> = ({
  account,
  isOpen,
  onClose,
  onUpdateBalance,
}) => {
  const [balanceStr, setBalanceStr] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (account) {
      setBalanceStr((account.balanceCentavos / 100).toString());
      setError(null);
    }
  }, [account]);

  if (!isOpen || !account) return null;

  const inputNum = parseFloat(balanceStr);
  const isValidNum = !isNaN(inputNum) && inputNum >= 0;
  const inputCentavos = isValidNum ? pesosToCentavos(inputNum) : 0;
  const differenceCentavos = isValidNum ? inputCentavos - account.balanceCentavos : 0;

  const performUpdate = async () => {
    if (!balanceStr.trim() || isNaN(inputNum) || inputNum < 0) {
      setError('Enter a valid amount greater than or equal to ₱0.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onUpdateBalance(account.id, inputCentavos);
      onClose();
    } catch (err) {
      console.error('[Chestlist][UpdateBalanceModal]', err);
      setError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performUpdate();
  };

  return (
    <FormDialog
      open
      onClose={onClose}
      title="Update balance"
      description={account.name}
      className="w-[min(92vw,420px)]"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="p-3 rounded-[14px] bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between">
          <span className="text-xs text-[var(--color-muted)] font-medium">Currently recorded</span>
          <span className="text-sm font-semibold text-[var(--color-text)] tabular-numbers">
            {formatPHP(account.balanceCentavos)}
          </span>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
            Actual Current Balance (PHP)
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--color-muted)]">
              ₱
            </span>
            <input
              type="number"
              step="any"
              min="0"
              value={balanceStr}
              aria-invalid={error ? 'true' : 'false'}
              onChange={(e) => {
                setBalanceStr(e.target.value);
                const num = parseFloat(e.target.value);
                if (!isNaN(num) && num >= 0) setError(null);
              }}
              className={`chest-input w-full pl-7 pr-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers font-medium ${
                error ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
              }`}
            />
          </div>
          {error && (
            <ErrorNote
              className="mt-2"
              message={error}
              busy={isSubmitting}
              onRetry={error === GENERIC_USER_ERROR ? () => void performUpdate() : undefined}
            />
          )}
        </div>

        {/* Real-time difference explanation */}
        {isValidNum && (
          <div className="p-3 rounded-[14px] bg-[var(--c-soft)] border border-[var(--c-border-strong)] text-xs space-y-1">
            <div className="flex items-center justify-between font-semibold">
              <span className="text-[var(--c-muted)]">Adjustment entry:</span>
              <span
                className={`tabular-numbers flex items-center gap-1 ${
                  differenceCentavos > 0
                    ? 'text-[var(--c-secondary-ink)]'
                    : differenceCentavos < 0
                      ? 'text-[var(--c-alert)]'
                      : 'text-[var(--c-muted)]'
                }`}
              >
                {differenceCentavos > 0 ? (
                  <>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>+{formatPHP(differenceCentavos)}</span>
                  </>
                ) : differenceCentavos < 0 ? (
                  <>
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>-{formatPHP(Math.abs(differenceCentavos))}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>₱0 (Confirmed exact match)</span>
                  </>
                )}
              </span>
            </div>
            <p className="text-[12px] text-[var(--c-muted)]">
              {differenceCentavos !== 0
                ? 'An adjustment transaction will be saved for this difference without overwriting past history.'
                : 'Your account balance will be marked confirmed as of today.'}
            </p>
          </div>
        )}

        <FormDialogActions
          onCancel={onClose}
          busy={isSubmitting}
          busyLabel="Saving…"
          submitLabel="Confirm balance"
        />
      </form>
    </FormDialog>
  );
};
