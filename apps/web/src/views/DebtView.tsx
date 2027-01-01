import { DebtCups, PaidStamp } from '../components/finance/DebtCups';
import React, { useState, useMemo } from 'react';
import { AccountWallet, DebtItem, DebtPayment, DebtType } from '@chestlist/domain/types';
import {
  formatPHP,
  pesosToCentavos,
  getManilaDateString,
  getUserSafeErrorMessage,
  GENERIC_USER_ERROR,
  getMatchingChannelForAccount,
  validatePaymentChannelAccountMatch,
  doesAccountMatchChannel,
  filterAccountsByChannel,
  getChannelDisplayLabel,
  type DebtEditInput,
} from '../api';
import { AddDebtModal } from '../components/AddDebtModal';
import { DebtCompletionModal } from '../components/DebtCompletionModal';
import {
  AlertTriangle,
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronDown,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  ErrorNote,
  FormDialog,
  FormDialogActions,
  SavedToast,
  StitchButton,
} from '../components/ui';
import { useCountUp } from '../hooks/useCountUp';
import { cn } from '../lib/cn';
import { friendlyDate, friendlyTime } from '@chestlist/domain/dates';

interface DebtViewProps {
  debts: DebtItem[];
  accounts: AccountWallet[];
  targetFreeDateLabel?: string;
  onLogPayment: (
    debtId: string,
    amountCentavos: number,
    options?: {
      date?: string;
      time?: string;
      channel?: 'GCash' | 'Maya' | 'Bank' | 'Cash' | 'Other';
      paidFromAccount?: string;
    }
  ) => Promise<{ debt: DebtItem; isNewlyCompleted: boolean }>;
  onCreateDebt: (data: {
    title: string;
    creditor?: string;
    totalCentavos: number;
    type: DebtType;
    dueDate: string;
    dueTime?: string;
    remindersEnabled?: boolean;
    notes?: string;
  }) => Promise<void>;
  onArchiveDebt: (debtId: string) => Promise<void>;
  onUpdateDebt: (debtId: string, data: DebtEditInput) => Promise<void>;
  onUnarchiveDebt: (debtId: string) => Promise<void>;
  onDeletePayment: (debtId: string, paymentId: string) => Promise<void>;
}

export const DebtView: React.FC<DebtViewProps> = ({
  debts,
  accounts,
  targetFreeDateLabel,
  onLogPayment,
  onCreateDebt,
  onArchiveDebt,
  onUpdateDebt,
  onUnarchiveDebt,
  onDeletePayment,
}) => {
  // Currently selected debt for the payment form and row highlighting
  const [selectedDebtId, setSelectedDebtId] = useState<string>(
    () => debts.find((d) => !d.isArchived)?.id || ''
  );

  // Which debt the payments table shows: 'all' or one debt's id
  const [historyScopeId, setHistoryScopeId] = useState<string>('all');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [completionDebt, setCompletionDebt] = useState<DebtItem | null>(null);

  // Success toast state
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  // Payment Form State
  const [payAmountStr, setPayAmountStr] = useState('');
  const [payDate, setPayDate] = useState(() => getManilaDateString());
  const [payTime, setPayTime] = useState('12:00');
  const [payChannel, setPayChannel] = useState<'GCash' | 'Maya' | 'Bank' | 'Cash' | 'Other'>(
    'GCash'
  );
  const [paidFromAccount, setPaidFromAccount] = useState<string>('');
  const [accountClearedNote, setAccountClearedNote] = useState<string | null>(null);
  const [isNoAccountConfirmOpen, setIsNoAccountConfirmOpen] = useState(false);
  const [isPayOpen, setIsPayOpen] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

  // Delete payment modal & error state
  const [deletingPayment, setDeletingPayment] = useState<
    (DebtPayment & { debtTitle: string }) | null
  >(null);
  const [isDeletingPayment, setIsDeletingPayment] = useState(false);
  const [deletePaymentError, setDeletePaymentError] = useState<{
    debtId: string;
    paymentId: string;
    message: string;
  } | null>(null);
  // Archived debts section state
  const [isArchivedExpanded, setIsArchivedExpanded] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [unarchivingDebtId, setUnarchivingDebtId] = useState<string | null>(null);
  const [unarchiveError, setUnarchiveError] = useState<{
    debtId: string;
    message: string;
  } | null>(null);

  // Filter out archived debts for the active tracker list
  const activeDebts = useMemo(() => debts.filter((d) => !d.isArchived), [debts]);
  const archivedDebts = useMemo(() => debts.filter((d) => d.isArchived), [debts]);

  const selectedPaidFromAccount = useMemo(
    () => (paidFromAccount ? accounts.find((acc) => acc.name === paidFromAccount) : undefined),
    [accounts, paidFromAccount]
  );

  const parsedPayAmount = parseFloat(payAmountStr);
  const payAmountCentavos =
    !isNaN(parsedPayAmount) && parsedPayAmount > 0 ? pesosToCentavos(parsedPayAmount) : 0;
  const exceedsPaidFromAccountBalance = Boolean(
    selectedPaidFromAccount && payAmountCentavos > selectedPaidFromAccount.balanceCentavos
  );

  const channelMismatchError = useMemo(
    () => validatePaymentChannelAccountMatch(payChannel, selectedPaidFromAccount),
    [payChannel, selectedPaidFromAccount]
  );

  const filteredAccounts = useMemo(
    () => filterAccountsByChannel(accounts, payChannel),
    [accounts, payChannel]
  );

  const selectedDebt = useMemo(
    () => activeDebts.find((d) => d.id === selectedDebtId) ?? null,
    [activeDebts, selectedDebtId]
  );

  // The unpaid debt that falls due first. It is tinted 3 days before and on the day itself.
  const nextDue = useMemo(
    () =>
      activeDebts
        .filter((d) => d.remainingCentavos > 0)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null,
    [activeDebts]
  );
  const nextDueIsReminder = Boolean(
    nextDue?.remindersEnabled && nextDue.daysLeft >= 0 && nextDue.daysLeft <= 3
  );

  // Totals across debts
  const allDebtsTotalCentavos = useMemo(() => {
    return activeDebts.reduce((sum, d) => sum + d.totalCentavos, 0);
  }, [activeDebts]);

  const allDebtsPaidCentavos = useMemo(() => {
    return activeDebts.reduce((sum, d) => sum + d.paidCentavos, 0);
  }, [activeDebts]);

  const allDebtsRemainingCentavos = useMemo(() => {
    return Math.max(0, allDebtsTotalCentavos - allDebtsPaidCentavos);
  }, [allDebtsTotalCentavos, allDebtsPaidCentavos]);

  const allDebtsPercentage = useMemo(() => {
    return allDebtsTotalCentavos > 0
      ? Math.round((allDebtsPaidCentavos / allDebtsTotalCentavos) * 100)
      : 100;
  }, [allDebtsTotalCentavos, allDebtsPaidCentavos]);

  // Target free date: latest due date among active debts
  const computedTargetFreeDate = useMemo(() => {
    if (targetFreeDateLabel) return targetFreeDateLabel;
    const unpaid = activeDebts.filter((d) => d.remainingCentavos > 0);
    if (unpaid.length === 0) return 'All settled';
    const sorted = [...unpaid].sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    const latest = sorted[0].dueDate;
    const [, m, d] = latest.split('-').map(Number);
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return `${months[m - 1]} ${d}`;
  }, [targetFreeDateLabel, activeDebts]);

  const shownRemaining = useCountUp(allDebtsRemainingCentavos);

  // A debt that was archived or deleted falls back to all debts.
  const historyScope = activeDebts.some((d) => d.id === historyScopeId) ? historyScopeId : 'all';
  const paymentHistory = useMemo(
    () =>
      activeDebts
        .filter((d) => historyScope === 'all' || d.id === historyScope)
        .flatMap((d) => (d.payments || []).map((p) => ({ ...p, debtTitle: d.title })))
        .sort((a, b) => b.createdAt - a.createdAt),
    [activeDebts, historyScope]
  );

  const deleteErrorIsArchived = archivedDebts.some((d) => d.id === deletePaymentError?.debtId);

  const openPayment = (debt: DebtItem) => {
    setSelectedDebtId(debt.id);
    setPayAmountStr('');
    setPayError(null);
    setIsPayOpen(true);
  };

  // Handle Pay Full button click: fills exact remaining centavos
  const handlePayFull = () => {
    if (!selectedDebt) return;
    const remainingPesos = (selectedDebt.remainingCentavos / 100).toString();
    setPayAmountStr(remainingPesos);
    setPayError(null);
  };

  const validatePaymentForm = (): number | null => {
    if (!selectedDebt || channelMismatchError) return null;

    const numericAmount = parseFloat(payAmountStr);
    if (!payAmountStr.trim() || isNaN(numericAmount) || numericAmount <= 0) {
      setPayError('Enter an amount greater than ₱0.');
      return null;
    }

    const centavos = pesosToCentavos(numericAmount);
    if (centavos > selectedDebt.remainingCentavos) {
      setPayError("That's more than what's left on this debt.");
      return null;
    }

    return centavos;
  };

  const performSavePayment = async () => {
    if (!selectedDebt) return;
    const centavos = validatePaymentForm();
    if (centavos === null) return;

    try {
      setIsSubmittingPay(true);
      setPayError(null);

      const result = await onLogPayment(selectedDebt.id, centavos, {
        date: payDate,
        time: payTime,
        channel: payChannel,
        paidFromAccount: paidFromAccount || undefined,
      });

      setIsNoAccountConfirmOpen(false);
      setAccountClearedNote(null);

      // Show success toast
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 3000);

      // Reset payment input
      setPayAmountStr('');
      setIsPayOpen(false);

      // If debt reached remaining 0, open completion modal
      if (result.isNewlyCompleted) {
        setCompletionDebt(result.debt);
      }
    } catch (err) {
      console.error('[Chestlist][DebtView][logPayment]', err);
      setIsNoAccountConfirmOpen(false);
      setPayError(getUserSafeErrorMessage(err));
    } finally {
      setIsSubmittingPay(false);
    }
  };

  // Submit payment handler
  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const centavos = validatePaymentForm();
    if (centavos === null) return;
    if (!paidFromAccount) {
      setIsNoAccountConfirmOpen(true);
      return;
    }
    await performSavePayment();
  };

  // Delete payment handler
  const performDeletePayment = async (debtId: string, paymentId: string) => {
    try {
      setIsDeletingPayment(true);
      setDeletePaymentError(null);
      await onDeletePayment(debtId, paymentId);
      setDeletingPayment(null);
    } catch (err) {
      console.error('[Chestlist][DebtView][deletePayment]', err);
      setDeletingPayment(null);
      setDeletePaymentError({
        debtId,
        paymentId,
        message: getUserSafeErrorMessage(err),
      });
    } finally {
      setIsDeletingPayment(false);
    }
  };

  // Unarchive debt handler
  const performUnarchiveDebt = async (debtId: string) => {
    try {
      setUnarchivingDebtId(debtId);
      setUnarchiveError(null);
      await onUnarchiveDebt(debtId);
    } catch (err) {
      console.error('[Chestlist][DebtView][unarchiveDebt]', err);
      setUnarchiveError({
        debtId,
        message: getUserSafeErrorMessage(err),
      });
    } finally {
      setUnarchivingDebtId(null);
    }
  };

  // Render status chip with mandatory text and line icon
  const renderStatusChip = (debt: DebtItem) => {
    switch (debt.status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)] border border-[var(--c-secondary)]/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--c-secondary-ink)]" strokeWidth={2} />
            <span>Paid (100%)</span>
          </span>
        );
      case 'overdue':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--c-alert-soft)] text-[var(--c-alert)] border border-[var(--c-alert)]/30">
            <AlertCircle className="w-3.5 h-3.5 text-[var(--c-alert)]" strokeWidth={2} />
            <span>Overdue ({Math.abs(debt.daysLeft)}d ago)</span>
          </span>
        );
      case 'due soon':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--c-warning-soft)] text-[var(--c-sticky-muted)] border border-[var(--c-sticky-border)]">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-warning)]" strokeWidth={2} />
            <span>{debt.daysLeft === 0 ? 'Due today' : `Due in ${debt.daysLeft}d`}</span>
          </span>
        );
      case 'active':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--c-soft)] text-[var(--c-tertiary)] border border-[var(--c-border-strong)]">
            <Clock className="w-3.5 h-3.5 text-[var(--c-muted)]" strokeWidth={1.75} />
            <span>Active ({debt.daysLeft}d left)</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-7 animate-in fade-in duration-300">
      <SavedToast
        message={showSuccessToast ? 'Payment saved.' : null}
        className="bottom-20 sm:bottom-8"
      />

      {activeDebts.length === 0 ? (
        <EmptyState
          icon="wallet"
          title="Nothing to pay back"
          action={
            <StitchButton onClick={() => setIsAddModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a debt
            </StitchButton>
          }
          className="mt-6"
        >
          Add a PayLater plan, a loan or money you borrowed, and log each payment here.
        </EmptyState>
      ) : (
        <>
          {/* What is left, how far along, and the one payment that comes next */}
          <section
            aria-label="Debt summary"
            className="chest-panel-lead grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10"
          >
            <div className="flex min-w-0 flex-col">
              <p className="text-[14px] font-medium text-[var(--c-muted)]">Left to pay</p>
              <p className="mt-1.5 text-[46px] font-semibold leading-none tracking-[-0.035em] text-[var(--c-tertiary)] tabular sm:text-[60px]">
                {formatPHP(Math.round(shownRemaining))}
              </p>
              <div className="mt-6 lg:mt-auto lg:pt-6">
                <div
                  role="progressbar"
                  aria-label="Debts paid"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={allDebtsPercentage}
                  className="chest-meter !h-4"
                >
                  <div
                    className="chest-meter__fill chest-fill-in bg-[var(--c-secondary)]"
                    style={{ width: `${allDebtsPercentage}%` }}
                  />
                </div>
                <p className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] font-semibold text-[var(--c-muted)] tabular">
                  <span>
                    Paid {formatPHP(allDebtsPaidCentavos)} of {formatPHP(allDebtsTotalCentavos)} (
                    {allDebtsPercentage}%)
                  </span>
                  <span>
                    {computedTargetFreeDate === 'All settled'
                      ? 'All settled'
                      : `Debt-free by ${computedTargetFreeDate}`}
                  </span>
                </p>
              </div>
            </div>

            {nextDue && (
              <div
                className={cn(
                  'flex flex-col gap-3 rounded-[20px] border p-4 sm:p-5',
                  nextDueIsReminder
                    ? 'border-[var(--c-sticky-border)] bg-[var(--c-warning-soft)]'
                    : 'border-[var(--c-border)] bg-[var(--c-card)]'
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[14px] font-semibold text-[var(--c-tertiary)]">
                    Next payment
                  </h2>
                  {renderStatusChip(nextDue)}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[22px] leading-tight text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                    {nextDue.title}
                  </p>
                  <p className="mt-1 text-[13px] font-semibold text-[var(--c-tertiary)] tabular">
                    {formatPHP(nextDue.remainingCentavos)} left, due{' '}
                    {friendlyDate(nextDue.dueDate, 'short')}
                    {nextDue.dueTime ? ` at ${friendlyTime(nextDue.dueTime)}` : ''}
                  </p>
                </div>
                <StitchButton onClick={() => openPayment(nextDue)} className="mt-auto">
                  Log payment
                </StitchButton>
              </div>
            )}
          </section>

          <section aria-labelledby="debts-heading">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="debts-heading" className="chest-section-title">
                Your debts
              </h2>
              <StitchButton variant="outlined" onClick={() => setIsAddModalOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add debt
              </StitchButton>
            </div>

            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
              {activeDebts.map((item) => (
                <li key={item.id} className="chest-card flex flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-[19px] leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-[13px] font-semibold text-[var(--c-muted)]">
                        {item.type}
                        {item.creditor && item.creditor !== item.title ? `, ${item.creditor}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0">{renderStatusChip(item)}</div>
                  </div>

                  <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] font-semibold text-[var(--c-muted)] tabular">
                    <span className="text-[28px] font-semibold leading-none tracking-[-0.025em] text-[var(--c-tertiary)]">
                      {formatPHP(item.remainingCentavos)}
                    </span>
                    left of {formatPHP(item.totalCentavos)}
                  </p>

                  <DebtCups
                    paymentsMade={item.payments.length}
                    paidCentavos={item.paidCentavos}
                    remainingCentavos={item.remainingCentavos}
                    percentagePaid={item.percentagePaid}
                    installmentCount={item.installmentCount}
                  />

                  {item.notes && (
                    <p className="font-hand text-[17px] leading-snug text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                      {item.notes}
                    </p>
                  )}

                  <div className="mt-auto flex items-center gap-1 border-t border-[var(--c-border)] pt-3">
                    <p className="mr-auto min-w-0 text-[13px] font-semibold text-[var(--c-muted)]">
                      Due {friendlyDate(item.dueDate, 'short')}
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditingDebt(item)}
                      aria-label={`Edit ${item.title}`}
                      title="Edit"
                      className="chest-icon-action"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onArchiveDebt(item.id)}
                      aria-label={`Archive ${item.title}`}
                      title="Archive"
                      className="chest-icon-action"
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {item.remainingCentavos > 0 && (
                      <StitchButton
                        size="sm"
                        variant="outlined"
                        className="ml-1 pointer-coarse:h-11"
                        onClick={() => openPayment(item)}
                      >
                        Log payment
                        <span className="sr-only"> for {item.title}</span>
                      </StitchButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="debt-history-heading" className="chest-card p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="debt-history-heading" className="chest-section-title">
                Payments
              </h2>
              {activeDebts.length > 1 && (
                <select
                  value={historyScope}
                  onChange={(e) => setHistoryScopeId(e.target.value)}
                  aria-label="Show payments for"
                  className="chest-input min-h-[42px] max-w-full cursor-pointer px-3 text-[13px] font-semibold pointer-coarse:min-h-11 max-sm:w-full"
                >
                  <option value="all">All debts</option>
                  {activeDebts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {deletePaymentError && !deleteErrorIsArchived && (
              <ErrorNote
                className="mb-4"
                message={deletePaymentError.message}
                busy={isDeletingPayment}
                onRetry={() =>
                  void performDeletePayment(deletePaymentError.debtId, deletePaymentError.paymentId)
                }
              />
            )}

            {paymentHistory.length === 0 ? (
              <p className="py-4 text-[14px] font-medium text-[var(--c-muted)]">
                No payments yet. Log one from the debt above and it shows here.
              </p>
            ) : (
              <PaymentsTable
                caption="Debt payments"
                payments={paymentHistory}
                showDebt
                onDelete={setDeletingPayment}
              />
            )}
          </section>
        </>
      )}

      {/* Archived debts, closed until asked for */}
      {archivedDebts.length > 0 && (
        <section className="chest-card overflow-hidden">
          <h2>
            <button
              type="button"
              aria-expanded={isArchivedExpanded}
              onClick={() => setIsArchivedExpanded((prev) => !prev)}
              className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 px-5 text-left transition-colors hover:bg-[var(--c-soft)]"
            >
              <span className="chest-section-title">Archived ({archivedDebts.length})</span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  'h-4 w-4 text-[var(--c-muted)] transition-transform duration-200',
                  isArchivedExpanded && 'rotate-180'
                )}
              />
            </button>
          </h2>

          {isArchivedExpanded && (
            <div className="space-y-4 px-5 pb-5 animate-in fade-in duration-150">
              {unarchiveError && (
                <ErrorNote
                  message={unarchiveError.message}
                  busy={unarchivingDebtId === unarchiveError.debtId}
                  onRetry={() => void performUnarchiveDebt(unarchiveError.debtId)}
                />
              )}
              {deletePaymentError && deleteErrorIsArchived && (
                <ErrorNote
                  message={deletePaymentError.message}
                  busy={isDeletingPayment}
                  onRetry={() =>
                    void performDeletePayment(
                      deletePaymentError.debtId,
                      deletePaymentError.paymentId
                    )
                  }
                />
              )}

              <ul className="divide-y divide-[var(--c-border)] border-t border-[var(--c-border)]">
                {archivedDebts.map((debt) => (
                  <li key={debt.id} className="relative space-y-3 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-[var(--c-tertiary)]">
                          {debt.title}
                          {renderStatusChip(debt)}
                        </h3>
                        <p className="mt-1 text-[13px] font-semibold text-[var(--c-muted)] tabular">
                          Paid {formatPHP(debt.paidCentavos)} of {formatPHP(debt.totalCentavos)}
                        </p>
                      </div>
                      <StitchButton
                        variant="outlined"
                        size="sm"
                        className="pointer-coarse:h-11"
                        disabled={unarchivingDebtId === debt.id}
                        onClick={() => void performUnarchiveDebt(debt.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {unarchivingDebtId === debt.id ? 'Bringing back…' : 'Bring back'}
                        <span className="sr-only"> {debt.title}</span>
                      </StitchButton>
                    </div>
                    {debt.payments.length === 0 ? (
                      <p className="text-[13px] font-medium text-[var(--c-muted)]">
                        No payments logged.
                      </p>
                    ) : (
                      <div className="relative">
                        {debt.remainingCentavos <= 0 && <PaidStamp />}
                        <PaymentsTable
                          caption={`Payments for ${debt.title}`}
                          payments={debt.payments.map((p) => ({ ...p, debtTitle: debt.title }))}
                          onDelete={setDeletingPayment}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <FormDialog
        open={isPayOpen && Boolean(selectedDebt)}
        onClose={() => !isSubmittingPay && setIsPayOpen(false)}
        title="Log a payment"
        description={
          selectedDebt
            ? `${selectedDebt.title}, ${formatPHP(selectedDebt.remainingCentavos)} left`
            : undefined
        }
      >
        {selectedDebt && (
          <form onSubmit={handleSavePayment} noValidate className="space-y-4">
            {/* Amount Input with Pay Full button */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="debt-pay-amount"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Amount
                </label>
                <button
                  type="button"
                  onClick={handlePayFull}
                  className="text-xs font-semibold text-[var(--c-primary-ink)] hover:underline cursor-pointer"
                >
                  Pay full ({formatPHP(selectedDebt.remainingCentavos)})
                </button>
              </div>

              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[var(--color-muted)]">
                  ₱
                </span>
                <input
                  id="debt-pay-amount"
                  type="number"
                  step="any"
                  min="1"
                  placeholder="e.g. 1500"
                  value={payAmountStr}
                  aria-invalid={payError ? 'true' : 'false'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPayAmountStr(val);
                    const num = parseFloat(val);
                    if (!isNaN(num) && num > 0 && num <= selectedDebt.remainingCentavos / 100) {
                      setPayError(null);
                    }
                  }}
                  className={`chest-input w-full pl-8 pr-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] tabular-numbers font-medium ${
                    payError ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]' : ''
                  }`}
                />
              </div>

              {payError && (
                <div
                  className="mt-1.5 text-xs text-[var(--c-alert)] flex items-center justify-between gap-2 font-medium animate-in fade-in"
                  role="alert"
                >
                  <div className="flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{payError}</span>
                  </div>
                  {payError === GENERIC_USER_ERROR && (
                    <button
                      type="button"
                      onClick={performSavePayment}
                      disabled={isSubmittingPay}
                      className="px-2.5 py-0.5 rounded-[6px] bg-[var(--c-alert)] text-[var(--c-card-pure)] font-semibold hover:brightness-95 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Date & Time Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="debt-pay-date"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Date
                </label>
                <input
                  id="debt-pay-date"
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
                />
              </div>

              <div>
                <label
                  htmlFor="debt-pay-time"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Time
                </label>
                <input
                  id="debt-pay-time"
                  type="time"
                  value={payTime}
                  onChange={(e) => setPayTime(e.target.value)}
                  className="chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px]"
                />
              </div>
            </div>

            {/* Channel & Account Dropdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="debt-pay-channel"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Paid through
                </label>
                <select
                  id="debt-pay-channel"
                  value={payChannel}
                  aria-invalid={channelMismatchError ? 'true' : 'false'}
                  onChange={(e) => {
                    const nextChannel = e.target.value as DebtPayment['channel'];
                    setPayChannel(nextChannel);
                    if (paidFromAccount) {
                      const currentAcc = accounts.find((acc) => acc.name === paidFromAccount);
                      if (!currentAcc || !doesAccountMatchChannel(currentAcc, nextChannel)) {
                        setPaidFromAccount('');
                        setAccountClearedNote(
                          `Account cleared because it doesn't match ${getChannelDisplayLabel(nextChannel)}.`
                        );
                      } else {
                        setAccountClearedNote(null);
                      }
                    } else {
                      setAccountClearedNote(null);
                    }
                  }}
                  className={`chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] cursor-pointer ${
                    channelMismatchError
                      ? 'border-[var(--c-alert)] focus:border-[var(--c-alert)]'
                      : ''
                  }`}
                >
                  <option value="GCash">GCash</option>
                  <option value="Maya">Maya</option>
                  <option value="Bank">Bank transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Other">Other</option>
                </select>
                {channelMismatchError && (
                  <div
                    className="mt-1.5 text-xs text-[var(--c-alert)] flex items-start gap-1 font-medium animate-in fade-in"
                    role="alert"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{channelMismatchError}</span>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="debt-pay-from-account"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--c-tertiary)]"
                >
                  Take it from (optional)
                </label>
                <select
                  id="debt-pay-from-account"
                  value={paidFromAccount}
                  onChange={(e) => {
                    const nextAccount = e.target.value;
                    setPaidFromAccount(nextAccount);
                    setAccountClearedNote(null);
                    if (nextAccount) {
                      const matchedAcc = accounts.find((acc) => acc.name === nextAccount);
                      if (matchedAcc) {
                        setPayChannel(getMatchingChannelForAccount(matchedAcc));
                      }
                    }
                  }}
                  className="chest-input w-full px-3.5 min-h-[42px] pointer-coarse:min-h-11 py-2 text-[14px] cursor-pointer"
                >
                  <option value="">No account</option>
                  {filteredAccounts.map((acc) => (
                    <option key={acc.id} value={acc.name}>
                      {acc.name} ({formatPHP(acc.balanceCentavos)})
                    </option>
                  ))}
                </select>
                {accountClearedNote && (
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]" role="status">
                    {accountClearedNote}
                  </p>
                )}
                {exceedsPaidFromAccountBalance && selectedPaidFromAccount && (
                  <p
                    role="status"
                    className="mt-1.5 text-xs text-[var(--c-sticky-muted)] bg-[var(--c-warning-soft)] border border-[var(--c-sticky-border)] rounded-[10px] px-2.5 py-2 flex items-start gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-warning)] shrink-0 mt-0.5" />
                    <span>
                      This is more than the balance in {selectedPaidFromAccount.name}. You can still
                      save it, but you may want to update your balance.
                    </span>
                  </p>
                )}
              </div>
            </div>

            <FormDialogActions
              onCancel={() => setIsPayOpen(false)}
              submitLabel="Save payment"
              busy={isSubmittingPay}
              disabled={
                Boolean(channelMismatchError) ||
                Boolean(payError && payError !== GENERIC_USER_ERROR)
              }
            />
          </form>
        )}
      </FormDialog>

      <AddDebtModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onCreateDebt={onCreateDebt}
      />

      {/* Same form, filled in */}
      <AddDebtModal
        key={editingDebt?.id ?? 'none'}
        isOpen={Boolean(editingDebt)}
        debt={editingDebt}
        onClose={() => setEditingDebt(null)}
        onCreateDebt={onCreateDebt}
        onUpdateDebt={onUpdateDebt}
      />

      <DebtCompletionModal
        debt={completionDebt}
        isOpen={Boolean(completionDebt)}
        onClose={() => setCompletionDebt(null)}
        onArchive={onArchiveDebt}
      />

      <ConfirmDialog
        open={Boolean(deletingPayment)}
        onOpenChange={(open) => !open && setDeletingPayment(null)}
        title="Delete this payment?"
        description={
          deletingPayment?.paidFromAccount
            ? `This puts ${formatPHP(deletingPayment.amountCentavos)} back in ${deletingPayment.paidFromAccount} and adds it to the debt again.`
            : 'This adds the amount to the debt again.'
        }
        confirmLabel="Delete payment"
        busy={isDeletingPayment}
        onConfirm={() =>
          deletingPayment && void performDeletePayment(deletingPayment.debtId, deletingPayment.id)
        }
      />

      <ConfirmDialog
        tone="default"
        open={isNoAccountConfirmOpen}
        onOpenChange={setIsNoAccountConfirmOpen}
        title="Save without an account?"
        description="No account is picked, so none of your balances will change."
        cancelLabel="Go back"
        confirmLabel="Save payment"
        busyLabel="Saving…"
        busy={isSubmittingPay}
        onConfirm={() => void performSavePayment()}
      />
    </div>
  );
};

type PaymentRow = DebtPayment & { debtTitle: string };

/** Payments as one aligned table; on phones the date and channel move under the debt's name. */
const PaymentsTable: React.FC<{
  caption: string;
  payments: PaymentRow[];
  showDebt?: boolean;
  onDelete: (payment: PaymentRow) => void;
}> = ({ caption, payments, showDebt = false, onDelete }) => (
  <table className="chest-ledger">
    <caption className="sr-only">{caption}</caption>
    <thead className="max-sm:sr-only">
      <tr>
        <th scope="col">{showDebt ? 'Debt' : 'Date'}</th>
        {showDebt && (
          <th scope="col" className="max-sm:hidden">
            Date
          </th>
        )}
        <th scope="col" className="max-sm:hidden">
          Paid with
        </th>
        <th scope="col" className="chest-ledger__num">
          <span className="block text-end">Amount</span>
        </th>
        <th scope="col">
          <span className="sr-only">Actions</span>
        </th>
      </tr>
    </thead>
    <tbody>
      {payments.map((pay) => {
        const when = `${friendlyDate(pay.date, 'short')}${pay.time ? `, ${friendlyTime(pay.time)}` : ''}`;
        const paidWith = pay.paidFromAccount ?? pay.channel;
        return (
          <tr key={pay.id} className="chest-ledger__row">
            <td className="text-[14px] font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
              {showDebt ? pay.debtTitle : when}
              <span className="mt-0.5 block text-[12px] font-semibold text-[var(--c-muted)] sm:hidden">
                {showDebt ? `${when}, ${paidWith}` : paidWith}
              </span>
            </td>
            {showDebt && (
              <td className="text-[13px] font-medium text-[var(--c-tertiary)] max-sm:hidden">
                {when}
              </td>
            )}
            <td className="text-[13px] font-medium text-[var(--c-tertiary)] max-sm:hidden">
              {paidWith}
            </td>
            <td className="chest-ledger__num text-[14px] font-semibold text-[var(--c-tertiary)]">
              {formatPHP(pay.amountCentavos)}
            </td>
            <td className="w-12 !px-0 text-end">
              <button
                type="button"
                data-tone="danger"
                onClick={() => onDelete(pay)}
                aria-label={`Delete payment of ${formatPHP(pay.amountCentavos)} for ${pay.debtTitle}`}
                title="Delete payment"
                className="chest-icon-action"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </td>
          </tr>
        );
      })}
    </tbody>
  </table>
);
