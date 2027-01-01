import React, { useState } from 'react';
import { AccountWallet, ContainerSkin } from '@chestlist/domain/types';
import {
  pesosToCentavos,
  getManilaDateString,
  fromDbAccountType,
  getUserSafeErrorMessage,
} from '../api';
import { AlkansyaJar } from './finance/AlkansyaJar';
import { AlertCircle } from 'lucide-react';
import { ErrorNote, FormDialog, FormDialogActions } from './ui';

interface CreateGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: AccountWallet[];
  onCreateGoal: (data: {
    title: string;
    targetCentavos: number;
    deadline: string;
    backingAccount: string;
    containerSkin: ContainerSkin;
    note?: string;
    emoji?: string;
  }) => Promise<void>;
}

const CONTAINER_SKINS: Array<{
  id: ContainerSkin;
  label: string;
  description: string;
}> = [
  { id: 'glass jar', label: 'Glass jar', description: 'See every coin' },
  { id: 'bamboo', label: 'Bamboo', description: 'Classic alkansya' },
  { id: 'piggy bank', label: 'Glass piggy', description: 'Cute and see-through' },
];

export const CreateGoalModal: React.FC<CreateGoalModalProps> = ({
  isOpen,
  onClose,
  accounts,
  onCreateGoal,
}) => {
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [backingAccount, setBackingAccount] = useState(
    activeAccounts[0]?.name || accounts[0]?.name || 'GCash'
  );
  const [containerSkin, setContainerSkin] = useState<ContainerSkin>('glass jar');
  const [note, setNote] = useState('');

  // Inline validation errors
  const [errors, setErrors] = useState<{
    title?: string;
    targetAmount?: string;
    deadline?: string;
    backingAccount?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Tomorrow as minimum date for future deadlines
  const todayStr = getManilaDateString();
  const [y, m, d] = todayStr.split('-').map(Number);
  const tomorrowDate = new Date(y, m - 1, d + 1);
  const minDateStr = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;

  const validate = () => {
    const errs: typeof errors = {};

    if (!title.trim()) {
      errs.title = 'Please enter a goal name.';
    }

    const numTarget = parseFloat(targetAmount);
    if (!targetAmount || isNaN(numTarget) || numTarget <= 0) {
      errs.targetAmount = 'Enter an amount greater than ₱0.';
    }

    if (!deadline) {
      errs.deadline = 'Please choose a target deadline.';
    } else if (deadline <= todayStr) {
      errs.deadline = 'Deadline must be a future date.';
    }

    if (!backingAccount) {
      errs.backingAccount = 'Please select a backing account.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const performCreateGoal = async () => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      await onCreateGoal({
        title: title.trim(),
        targetCentavos: pesosToCentavos(parseFloat(targetAmount)),
        deadline,
        backingAccount,
        containerSkin,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      console.error('[Chestlist][CreateGoalModal]', err);
      setSubmitError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || isSubmitting) return;
    await performCreateGoal();
  };

  return (
    <FormDialog
      open={isOpen}
      onClose={onClose}
      title="New savings goal"
      description="Pick a target and the account that holds the money."
      className="w-[min(92vw,500px)]"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Goal Name */}
        <div>
          <label
            htmlFor="goal-title-input"
            className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
          >
            Goal Name
          </label>
          <input
            id="goal-title-input"
            type="text"
            placeholder="e.g. Siargao Trip, Laptop Fund, Emergency Buffer"
            value={title}
            aria-invalid={errors.title ? 'true' : 'false'}
            onChange={(e) => {
              const val = e.target.value;
              setTitle(val);
              if (val.trim()) setErrors((prev) => ({ ...prev, title: undefined }));
            }}
            className={`chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] ${
              errors.title ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
            }`}
          />
          {errors.title && (
            <p
              className="text-xs text-[var(--c-alert)] mt-1.5 flex items-center gap-1 font-medium animate-in fade-in"
              role="alert"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.title}</span>
            </p>
          )}
        </div>

        {/* Target Amount & Deadline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="goal-target-input"
              className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
            >
              Target Amount (PHP)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--color-muted)]">
                ₱
              </span>
              <input
                id="goal-target-input"
                type="number"
                step="any"
                min="1"
                placeholder="5,000"
                value={targetAmount}
                aria-invalid={errors.targetAmount ? 'true' : 'false'}
                onChange={(e) => {
                  const val = e.target.value;
                  setTargetAmount(val);
                  const num = parseFloat(val);
                  if (!isNaN(num) && num > 0) {
                    setErrors((prev) => ({ ...prev, targetAmount: undefined }));
                  }
                }}
                className={`chest-input w-full pl-8 pr-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers font-medium ${
                  errors.targetAmount ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
                }`}
              />
            </div>
            {errors.targetAmount && (
              <p
                className="text-xs text-[var(--c-alert)] mt-1.5 flex items-center gap-1 font-medium animate-in fade-in"
                role="alert"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.targetAmount}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="goal-deadline-input"
              className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
            >
              Deadline
            </label>
            <input
              id="goal-deadline-input"
              type="date"
              min={minDateStr}
              value={deadline}
              aria-invalid={errors.deadline ? 'true' : 'false'}
              onChange={(e) => {
                const val = e.target.value;
                setDeadline(val);
                if (val && val > todayStr) {
                  setErrors((prev) => ({ ...prev, deadline: undefined }));
                }
              }}
              className={`chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] ${
                errors.deadline ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
              }`}
            />
            {errors.deadline && (
              <p
                className="text-xs text-[var(--c-alert)] mt-1.5 flex items-center gap-1 font-medium animate-in fade-in"
                role="alert"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.deadline}</span>
              </p>
            )}
          </div>
        </div>

        {/* Backing Account */}
        <div>
          <label
            htmlFor="goal-backing-account"
            className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
          >
            Backing Account
          </label>
          <select
            id="goal-backing-account"
            value={backingAccount}
            onChange={(e) => setBackingAccount(e.target.value)}
            className="chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] cursor-pointer"
          >
            {(activeAccounts.length > 0 ? activeAccounts : accounts).map((acc) => (
              <option key={acc.id} value={acc.name}>
                {acc.name} ({fromDbAccountType(acc.type)})
              </option>
            ))}
          </select>
          <p className="text-[12px] text-[var(--color-muted)] mt-1">
            Goals are earmarks: deposits increase the goal's saved figure while remaining in this
            account.
          </p>
        </div>

        {/* Choose your alkansya (3 styles, ADR-052) */}
        <div>
          <label className="block text-xs font-semibold text-[var(--color-text)] mb-2">
            Choose your alkansya
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {CONTAINER_SKINS.map((s) => {
              const isSelected = containerSkin === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setContainerSkin(s.id)}
                  className={`p-2.5 rounded-[16px] border text-center transition-all cursor-pointer flex flex-col items-center justify-between ${
                    isSelected
                      ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/20 bg-[var(--color-container)]/30'
                      : 'border-[var(--color-border)] hover:border-[var(--c-border-strong)] bg-[var(--c-card-pure)]'
                  }`}
                >
                  <div className="w-16 h-16 flex items-center justify-center my-1 pointer-events-none">
                    <AlkansyaJar skin={s.id} percentage={45} size={52} />
                  </div>
                  <span className="text-xs font-semibold text-[var(--color-text)] capitalize mt-1">
                    {s.label}
                  </span>
                  <span className="text-[12px] text-[var(--color-muted)] line-clamp-1">
                    {s.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Note */}
        <div>
          <label
            htmlFor="goal-note-input"
            className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
          >
            Inspiration Note (optional)
          </label>
          <input
            id="goal-note-input"
            type="text"
            placeholder="e.g. For barkada graduation celebration"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
          />
        </div>

        {submitError && (
          <ErrorNote message={submitError} onRetry={performCreateGoal} busy={isSubmitting} />
        )}

        {/* Actions */}
        <FormDialogActions
          onCancel={onClose}
          busy={isSubmitting}
          busyLabel="Creating…"
          submitLabel="Create goal"
        />
      </form>
    </FormDialog>
  );
};
