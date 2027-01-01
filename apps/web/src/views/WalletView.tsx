import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { EmptyState, ErrorNote, StitchButton, StitchSegmented } from '../components/ui';
import { useCountUp } from '../hooks/useCountUp';
import { cn } from '../lib/cn';
import {
  AccountType,
  AccountWallet,
  CategoryName,
  ExpenseCategory,
  SavingsGoal,
} from '@chestlist/domain/types';
import {
  formatPHP,
  getToday,
  fromDbAccountType,
  formatTransactionTypeLabel,
  getUserSafeErrorMessage,
} from '../api';
import { AddAccountModal } from '../components/AddAccountModal';
import { UpdateBalanceModal } from '../components/UpdateBalanceModal';
import { PasteImportModal } from '../components/PasteImportModal';
import { Plus, FileText, Eye, EyeOff, RefreshCw, AlertTriangle } from 'lucide-react';
import { friendlyDate } from '@chestlist/domain/dates';

interface WalletViewProps {
  accounts: AccountWallet[];
  savingsGoals: SavingsGoal[];
  categories?: ExpenseCategory[];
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
  onUpdateBalance: (accountId: string, newBalanceCentavos: number) => Promise<any>;
  onImportMessage: (params: {
    amountCentavos: number;
    merchant: string;
    direction: 'debit' | 'credit';
    category: CategoryName;
    accountId: string;
    accountName: string;
    referenceNumber?: string;
  }) => Promise<void>;
  onLinkGoalBackingAccount: (goalId: string, accountName: string) => Promise<void>;
}

export const WalletView: React.FC<WalletViewProps> = ({
  accounts,
  savingsGoals,
  categories,
  onAddAccount,
  onUpdateBalance,
  onImportMessage,
  onLinkGoalBackingAccount,
}) => {
  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [balanceModalAccount, setBalanceModalAccount] = useState<AccountWallet | null>(null);

  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [layout, setLayout] = useState<'stack' | 'spread'>('stack');

  // Eye reveal state for account numbers with 10-second auto-hide
  const [revealedAccountIds, setRevealedAccountIds] = useState<Record<string, boolean>>({});
  const hideTimersRef = useRef<Record<string, NodeJS.Timeout>>({});

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      Object.values(hideTimersRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleToggleRevealNumber = (accId: string) => {
    setRevealedAccountIds((prev) => {
      const isCurrentlyRevealed = Boolean(prev[accId]);
      if (isCurrentlyRevealed) {
        if (hideTimersRef.current[accId]) {
          clearTimeout(hideTimersRef.current[accId]);
          delete hideTimersRef.current[accId];
        }
        return { ...prev, [accId]: false };
      } else {
        // Schedule auto-hide in 10 seconds
        if (hideTimersRef.current[accId]) {
          clearTimeout(hideTimersRef.current[accId]);
        }
        hideTimersRef.current[accId] = setTimeout(() => {
          setRevealedAccountIds((latest) => ({ ...latest, [accId]: false }));
          delete hideTimersRef.current[accId];
        }, 10000);
        return { ...prev, [accId]: true };
      }
    });
  };

  // Compute total of active accounts
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const allAccountsTotalCentavos = useMemo(() => {
    return activeAccounts.reduce((sum, a) => sum + a.balanceCentavos, 0);
  }, [activeAccounts]);

  // Latest updated date among accounts
  const lastUpdatedDateLabel = useMemo(() => {
    if (activeAccounts.length === 0) return '';
    const sorted = [...activeAccounts].sort((a, b) =>
      b.lastConfirmedDate.localeCompare(a.lastConfirmedDate)
    );
    return friendlyDate(sorted[0].lastConfirmedDate, 'short');
  }, [activeAccounts]);

  // Check if any account is stale (> 7 days without confirmation) or if today is Monday
  const today = getToday();
  const isMonday = today.getDay() === 1;
  const staleAccounts = useMemo(() => activeAccounts.filter((a) => a.isStale), [activeAccounts]);
  const showWeeklyPrompt = isMonday || staleAccounts.length > 0;

  // Selected goal to link
  const [selectedGoalToLink, setSelectedGoalToLink] = useState<string>('');
  const [linkError, setLinkError] = useState<{
    goalId: string;
    accountName: string;
    message: string;
  } | null>(null);
  const [isLinkingGoal, setIsLinkingGoal] = useState(false);

  const performLinkGoal = async (goalId: string, accountName: string) => {
    try {
      setIsLinkingGoal(true);
      setLinkError(null);
      await onLinkGoalBackingAccount(goalId, accountName);
      setSelectedGoalToLink('');
    } catch (err) {
      console.error('[Chestlist][WalletView][linkGoal]', err);
      setLinkError({
        goalId,
        accountName,
        message: getUserSafeErrorMessage(err),
      });
    } finally {
      setIsLinkingGoal(false);
    }
  };

  const detailsRef = useRef<HTMLElement>(null);
  // Below the laptop layout the details sit under the cards, so bring them into view.
  const selectAccount = (id: string) => {
    setSelectedAccountId(id);
    if (window.matchMedia('(min-width: 1024px)').matches) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() =>
      detailsRef.current?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
    );
  };
  const shownTotal = useCountUp(allAccountsTotalCentavos);
  const selected = activeAccounts.find((a) => a.id === selectedAccountId) ?? activeAccounts[0];
  // Stacked: the card that is tapped slides to the front, above the rest (ADR-052).
  const orderedAccounts =
    layout === 'spread'
      ? activeAccounts
      : [...activeAccounts].sort(
          (a, b) => Number(b.id === selected?.id) - Number(a.id === selected?.id)
        );
  const linkedGoals = savingsGoals.filter((g) => g.backingAccount === selected?.name);
  const linkableGoals = savingsGoals.filter((g) => g.backingAccount !== selected?.name);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {activeAccounts.length === 0 ? (
        <EmptyState
          icon="wallet"
          title="No accounts yet"
          action={
            <StitchButton onClick={() => setIsAddModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add account
            </StitchButton>
          }
          className="mt-6"
        >
          Add your bank, GCash, Maya or cash stash yourself. Chestlist never asks for a bank login
          or OTP.
        </EmptyState>
      ) : (
        <>
          <section
            aria-label="Wallet summary"
            className="chest-panel-lead flex flex-col gap-5 p-5 sm:p-7 lg:flex-row lg:items-end lg:justify-between"
          >
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-[var(--c-muted)]">In all accounts</p>
              <p className="mt-1.5 text-[42px] font-semibold leading-none tracking-[-0.035em] text-[var(--c-tertiary)] tabular sm:text-[60px]">
                {formatPHP(Math.round(shownTotal))}
              </p>
              <p className="mt-3 text-[14px] font-semibold text-[var(--c-muted)]">
                {activeAccounts.length} {activeAccounts.length === 1 ? 'account' : 'accounts'}, last
                checked {lastUpdatedDateLabel}
              </p>
            </div>
            <div className="flex gap-2 max-sm:flex-col">
              <StitchButton variant="outlined" onClick={() => setIsPasteModalOpen(true)}>
                <FileText className="h-4 w-4" aria-hidden="true" />
                Paste a message
              </StitchButton>
              <StitchButton onClick={() => setIsAddModalOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add account
              </StitchButton>
            </div>
          </section>

          {/* On Mondays, or when a balance is more than a week old */}
          {showWeeklyPrompt && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[var(--c-sticky-border)] bg-[var(--c-warning-soft)] px-4 py-3 text-[var(--c-tertiary)]">
              <p className="min-w-0 text-[14px] font-semibold [overflow-wrap:anywhere]">
                {staleAccounts.length > 0
                  ? `Not checked for over a week: ${staleAccounts.map((a) => a.name).join(', ')}.`
                  : 'New week. Check that your balances still match.'}
              </p>
              <StitchButton
                size="sm"
                variant="outlined"
                className="pointer-coarse:h-11"
                onClick={() => {
                  const target = staleAccounts[0] ?? activeAccounts[0];
                  setSelectedAccountId(target.id);
                  setBalanceModalAccount(target);
                }}
              >
                Update {(staleAccounts[0] ?? activeAccounts[0]).name}
              </StitchButton>
            </div>
          )}

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-8">
            <section aria-labelledby="cards-heading" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="cards-heading" className="chest-section-title">
                  Accounts
                </h2>
                {activeAccounts.length > 1 && (
                  <StitchSegmented<'stack' | 'spread'>
                    ariaLabel="Card layout"
                    value={layout}
                    onValueChange={setLayout}
                    options={[
                      { value: 'stack', label: 'Stacked' },
                      { value: 'spread', label: 'Spread out' },
                    ]}
                  />
                )}
              </div>
              <ul className="mx-auto max-w-[420px] lg:mx-0">
                {orderedAccounts.map((acc, index) => (
                  <AccountCard
                    key={acc.id}
                    account={acc}
                    selected={acc.id === selected?.id}
                    revealed={Boolean(revealedAccountIds[acc.id])}
                    onSelect={() => selectAccount(acc.id)}
                    onToggleNumber={() => handleToggleRevealNumber(acc.id)}
                    style={{
                      marginTop: index === 0 ? 0 : layout === 'spread' || index === 1 ? 14 : -100,
                      zIndex: index + 1,
                    }}
                  />
                ))}
              </ul>
            </section>

            {selected && (
              <section
                ref={detailsRef}
                aria-labelledby="account-heading"
                className="chest-card min-w-0 p-5 sm:p-6 lg:sticky lg:top-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 id="account-heading" className="chest-section-title">
                      {selected.name}
                    </h2>
                    <p className="mt-0.5 text-[13px] font-semibold text-[var(--c-muted)]">
                      Checked {friendlyDate(selected.lastConfirmedDate, 'short')}
                    </p>
                  </div>
                  <StitchButton variant="outlined" onClick={() => setBalanceModalAccount(selected)}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Update balance
                  </StitchButton>
                </div>

                <h3 className="mb-1 mt-6 text-[14px] font-semibold text-[var(--c-tertiary)]">
                  Recent activity
                </h3>
                {selected.transactions?.length ? (
                  <table className="chest-ledger">
                    <caption className="sr-only">Recent activity in {selected.name}</caption>
                    <thead className="sr-only">
                      <tr>
                        <th scope="col">What</th>
                        <th scope="col">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.transactions.slice(0, 6).map((tx) => {
                        const inflow = tx.direction === 'inflow';
                        return (
                          <tr key={tx.id} className="chest-ledger__row">
                            <td className="!ps-0 text-[14px] font-semibold text-[var(--c-tertiary)] [overflow-wrap:anywhere]">
                              {tx.description}
                              <span className="mt-0.5 block text-[12px] font-semibold text-[var(--c-muted)]">
                                {friendlyDate(tx.date, 'short')},{' '}
                                {formatTransactionTypeLabel(tx.type).toLowerCase()}
                              </span>
                            </td>
                            <td
                              className={cn(
                                'chest-ledger__num !pe-0 text-[14px] font-semibold',
                                inflow
                                  ? 'text-[var(--c-secondary-ink)]'
                                  : 'text-[var(--c-tertiary)]'
                              )}
                            >
                              {inflow ? '+' : '−'}
                              {formatPHP(tx.amountCentavos)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <p className="py-2 text-[14px] font-medium text-[var(--c-muted)]">
                    Nothing yet. Expenses, deposits and payments from this account show here.
                  </p>
                )}

                <h3 className="mb-1 mt-6 text-[14px] font-semibold text-[var(--c-tertiary)]">
                  Savings goals kept here
                </h3>
                {linkedGoals.length > 0 ? (
                  <ul className="divide-y divide-[var(--c-border)]">
                    {linkedGoals.map((g) => (
                      <li
                        key={g.id}
                        className="flex items-center justify-between gap-3 py-2.5 text-[14px] font-semibold text-[var(--c-tertiary)]"
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">{g.title}</span>
                        <span className="shrink-0 tabular">{formatPHP(g.savedCentavos)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-2 text-[14px] font-medium text-[var(--c-muted)]">None yet.</p>
                )}

                {linkableGoals.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      value={selectedGoalToLink}
                      onChange={(e) => {
                        setSelectedGoalToLink(e.target.value);
                        if (linkError) setLinkError(null);
                      }}
                      className="chest-input min-h-[42px] min-w-0 flex-1 basis-48 cursor-pointer px-3 text-[14px] pointer-coarse:min-h-11"
                      aria-label={`Goal to keep in ${selected.name}`}
                    >
                      <option value="">Move a goal here…</option>
                      {linkableGoals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title} (now in {g.backingAccount})
                        </option>
                      ))}
                    </select>
                    <StitchButton
                      variant="outlined"
                      disabled={!selectedGoalToLink || isLinkingGoal}
                      onClick={() => void performLinkGoal(selectedGoalToLink, selected.name)}
                    >
                      {isLinkingGoal ? 'Moving…' : 'Move goal'}
                    </StitchButton>
                  </div>
                )}
                {linkError && (
                  <ErrorNote
                    className="mt-3"
                    message={linkError.message}
                    busy={isLinkingGoal}
                    onRetry={() => void performLinkGoal(linkError.goalId, linkError.accountName)}
                  />
                )}
              </section>
            )}
          </div>
        </>
      )}

      {/* Modals */}
      <AddAccountModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddAccount={onAddAccount}
      />

      <UpdateBalanceModal
        account={balanceModalAccount}
        isOpen={Boolean(balanceModalAccount)}
        onClose={() => setBalanceModalAccount(null)}
        onUpdateBalance={onUpdateBalance}
      />

      <PasteImportModal
        isOpen={isPasteModalOpen}
        onClose={() => setIsPasteModalOpen(false)}
        accounts={activeAccounts}
        categories={categories}
        onConfirmImport={onImportMessage}
      />
    </div>
  );
};

/** One account as a card. Name and balance sit on the top strip, so a stacked card still shows both. */
const AccountCard: React.FC<{
  account: AccountWallet;
  selected: boolean;
  revealed: boolean;
  onSelect: () => void;
  onToggleNumber: () => void;
  style: React.CSSProperties;
}> = ({ account, selected, revealed, onSelect, onToggleNumber, style }) => {
  const masked = account.last4 ? `•••• ${account.last4}` : null;
  const number = revealed ? (account.accountNumber ?? masked) : masked;
  return (
    <motion.li
      layout
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      className="relative flex h-[168px] flex-col justify-between overflow-hidden rounded-[20px] border border-[var(--c-border-strong)] p-5 pt-4 shadow-[var(--sk-card-lift)]"
      style={{
        backgroundColor: account.color || 'var(--c-soft)',
        color: account.textColor || 'var(--c-tertiary)',
        ...style,
      }}
    >
      {/* Matte sheen from the one top light */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(115deg, color-mix(in srgb, var(--sk-light) 24%, transparent) 0%, transparent 38%)',
        }}
      />
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
          className="min-w-0 cursor-pointer text-left text-[16px] font-semibold leading-6 tracking-[-0.01em] outline-none after:absolute after:inset-0 after:rounded-[20px] focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-current"
        >
          <span className="line-clamp-1">{account.name}</span>
          {account.nickname && (
            <span className="line-clamp-1 text-[12px] font-semibold leading-4">
              {account.nickname}
            </span>
          )}
        </button>
        <span className="shrink-0 text-[20px] font-semibold leading-6 tracking-[-0.02em] tabular">
          {formatPHP(account.balanceCentavos)}
        </span>
      </div>
      <div className="flex items-end justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-6 w-8 shrink-0 rounded-[5px]"
            style={{
              background: 'linear-gradient(135deg, var(--coin-gold-hi), var(--coin-gold) 60%)',
              boxShadow:
                'inset 0 0 0 1px color-mix(in srgb, var(--coin-gold-rim) 60%, transparent)',
            }}
          />
          {number && (
            <span className="truncate text-[14px] font-semibold tracking-wide tabular">
              {number}
            </span>
          )}
          {account.accountNumber && (
            <button
              type="button"
              onClick={onToggleNumber}
              aria-label={
                revealed
                  ? `Hide ${account.name} number`
                  : `Show ${account.name} number for 10 seconds`
              }
              className="relative z-10 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--c-tertiary)]/10 pointer-coarse:h-11 pointer-coarse:w-11"
            >
              {revealed ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </span>
        <span className="shrink-0 text-right text-[12px] font-semibold">
          {account.isStale && (
            <span className="mb-1 flex items-center justify-end gap-1">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Needs update
            </span>
          )}
          {fromDbAccountType(account.type)}
        </span>
      </div>
    </motion.li>
  );
};
