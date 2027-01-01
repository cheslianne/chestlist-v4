import React, { useState } from 'react';
import { AccountType } from '@chestlist/domain/types';
import { pesosToCentavos, ACCOUNT_TYPE_OPTIONS, getUserSafeErrorMessage } from '../api';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { ErrorNote, FormDialog, FormDialogActions } from './ui';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddAccount: (data: {
    name: string;
    nickname?: string;
    type: AccountType;
    last4?: string;
    accountNumber?: string;
    startingBalanceCentavos: number;
    color: string;
    textColor?: string;
  }) => Promise<void>;
}

export const PASTEL_SWATCHES = [
  { name: 'Rose', bg: '#F7DFE2', text: '#531D28' },
  { name: 'Sky', bg: '#D9E8FA', text: '#153C66' },
  { name: 'Mint', bg: '#D9F3E5', text: '#134D31' },
  { name: 'Seafoam', bg: '#D6EFEA', text: '#134B42' },
  { name: 'Peach', bg: '#FCE3D0', text: '#5C3110' },
  { name: 'Lavender', bg: '#EAE3F7', text: '#3D275E' },
  { name: 'Butter', bg: '#FEF3CF', text: '#5A450F' },
  { name: 'Linen', bg: '#EFECE6', text: '#423C35' },
];

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  onClose,
  onAddAccount,
}) => {
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [type, setType] = useState<AccountType>('Bank');
  const [last4, setLast4] = useState('');
  // True once the user types in Last 4 Digits; until then it follows the account number.
  const [last4Touched, setLast4Touched] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [balanceStr, setBalanceStr] = useState('');
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);

  const [nameError, setNameError] = useState<string | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitAccount = async () => {
    const num = parseFloat(balanceStr);
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      const chosenColor = PASTEL_SWATCHES[selectedColorIndex] || PASTEL_SWATCHES[0];
      await onAddAccount({
        name: name.trim(),
        nickname: nickname.trim() || undefined,
        type,
        last4: last4.trim() ? last4.trim().slice(-4) : undefined,
        startingBalanceCentavos: pesosToCentavos(num),
        color: chosenColor.bg,
        textColor: chosenColor.text,
      });
      // Reset form
      setName('');
      setNickname('');
      setType('Bank');
      setLast4('');
      setLast4Touched(false);
      setAccountNumber('');
      setBalanceStr('');
      onClose();
    } catch (err) {
      console.error('[Chestlist][AddAccountModal]', err);
      setSubmitError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let hasErr = false;

    if (!name.trim()) {
      setNameError('Account name is required.');
      hasErr = true;
    } else {
      setNameError(null);
    }

    const num = parseFloat(balanceStr);
    if (!balanceStr.trim() || isNaN(num) || num < 0) {
      setBalanceError('Enter an amount greater than or equal to ₱0.');
      hasErr = true;
    } else {
      setBalanceError(null);
    }

    if (hasErr) return;
    await submitAccount();
  };

  return (
    <FormDialog
      open={isOpen}
      onClose={onClose}
      title="Add account"
      description="A bank, e-wallet or cash stash. Never your PIN, OTP or card number."
      className="w-[min(92vw,460px)]"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Account Name */}
        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
            Account Name <span className="text-[var(--c-alert)]">*</span>
          </label>
          <input
            type="text"
            placeholder="e.g. BPI, GCash, Maya, Landbank"
            value={name}
            aria-invalid={nameError ? 'true' : 'false'}
            onChange={(e) => {
              setName(e.target.value);
              if (e.target.value.trim()) setNameError(null);
            }}
            className={`chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] ${
              nameError ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
            }`}
          />
          {nameError && (
            <p
              className="mt-1.5 text-xs text-[var(--c-alert)] flex items-center gap-1 font-medium animate-in fade-in"
              role="alert"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{nameError}</span>
            </p>
          )}
        </div>

        {/* Nickname & Type Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
              Nickname (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Allowance, Daily Stash"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
              Account Type <span className="text-[var(--c-alert)]">*</span>
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] cursor-pointer"
            >
              {ACCOUNT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.dbValue} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Account Number & Last 4 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="account-number-input"
              className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
            >
              Account or Mobile No.
            </label>
            <input
              id="account-number-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 0917 123 4567"
              value={accountNumber}
              aria-describedby="account-number-hint"
              onChange={(e) => {
                const value = e.target.value;
                setAccountNumber(value);
                if (!last4Touched) {
                  // Always the LAST four digits typed so far, not the first four.
                  setLast4(value.replace(/\D/g, '').slice(-4));
                }
              }}
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
            />
            <span
              id="account-number-hint"
              className="text-[12px] text-[var(--color-muted)] mt-0.5 block"
            >
              Only the last 4 digits are saved. Never enter PINs.
            </span>
          </div>

          <div>
            <label
              htmlFor="account-last4-input"
              className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
            >
              Last 4 Digits
            </label>
            <input
              id="account-last4-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="e.g. 4821"
              value={last4}
              aria-describedby="account-last4-hint"
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                setLast4(digits);
                setLast4Touched(digits.length > 0);
              }}
              className="chest-input w-full px-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers"
            />
            <span
              id="account-last4-hint"
              className="text-[12px] text-[var(--color-muted)] mt-0.5 block"
            >
              Shown as •••• {last4.length === 4 ? last4 : '4821'} on card
            </span>
          </div>
        </div>

        {/* Starting Balance */}
        <div>
          <label className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]">
            Starting Balance (PHP) <span className="text-[var(--c-alert)]">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--color-muted)]">
              ₱
            </span>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0"
              value={balanceStr}
              aria-invalid={balanceError ? 'true' : 'false'}
              onChange={(e) => {
                setBalanceStr(e.target.value);
                const num = parseFloat(e.target.value);
                if (!isNaN(num) && num >= 0) {
                  setBalanceError(null);
                }
              }}
              className={`chest-input w-full pl-7 pr-3 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers font-medium ${
                balanceError ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
              }`}
            />
          </div>
          {balanceError && (
            <p
              className="mt-1.5 text-xs text-[var(--c-alert)] flex items-center gap-1 font-medium animate-in fade-in"
              role="alert"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{balanceError}</span>
            </p>
          )}
        </div>

        {/* Card Color (Row of 8 Pastel Swatches) */}
        <div>
          <label className="block text-xs font-semibold text-[var(--color-text)] mb-1.5">
            Card Color
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {PASTEL_SWATCHES.map((swatch, idx) => {
              const isSelected = selectedColorIndex === idx;
              return (
                <button
                  key={swatch.name}
                  type="button"
                  onClick={() => setSelectedColorIndex(idx)}
                  className={`h-9 rounded-[10px] border flex items-center justify-center transition-all cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-[var(--c-tertiary)] scale-105 border-[var(--c-tertiary)]'
                      : 'border-[var(--c-border-strong)] hover:scale-102'
                  }`}
                  style={{ backgroundColor: swatch.bg }}
                  title={swatch.name}
                  aria-label={`Select ${swatch.name} color`}
                >
                  {isSelected && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: swatch.text }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Privacy Note */}
        <div className="p-3 rounded-[14px] bg-[var(--c-soft)] border border-[var(--c-border-strong)] text-[var(--c-muted)] text-xs flex items-start gap-2 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[var(--c-secondary-ink)] shrink-0 mt-0.5" />
          <p className="text-[12px]">
            We never ask for your bank login, OTP, or full card number. You add your accounts
            yourself, and Chestlist adds up your totals.
          </p>
        </div>

        {submitError && (
          <ErrorNote message={submitError} onRetry={submitAccount} busy={isSubmitting} />
        )}

        {/* Actions */}
        <FormDialogActions
          onCancel={onClose}
          busy={isSubmitting}
          busyLabel="Adding…"
          submitLabel="Add account"
        />
      </form>
    </FormDialog>
  );
};
