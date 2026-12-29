import React, { useState } from 'react';
import { EyeOff } from 'lucide-react';
import { Notebook, NotebookPage, StitchCard, StitchSegmented } from '../../components/ui';
import { BudgetView } from '../BudgetView';
import { SavingsView } from '../SavingsView';
import { DebtView } from '../DebtView';
import { WalletView } from '../WalletView';
import { CravingsView } from './CravingsView';
import { formatPHP } from '@chestlist/domain/money';
import type {
  AccountType,
  AccountWallet,
  CategoryConfig,
  ContainerSkin,
  DebtItem,
  DebtType,
  Expense,
  ExpenseCategory,
  FinancesSubTab,
  FinancialHealthOverview,
  SavingsGoal,
} from '@chestlist/domain/types';
import type { DebtEditInput } from '../../api';

const FINANCES_PANEL_ID = 'finances-subtab-panel';

interface CategoryWithUsage extends CategoryConfig {
  spentCentavos: number;
  percent: number;
}

interface FinancesViewProps {
  activeSubTab: FinancesSubTab;
  onSubTabChange: (tab: FinancesSubTab) => void;
  discreteMode: boolean;
  onToggleDiscreteMode: () => void;
  financialHealth: FinancialHealthOverview;
  expenses: Expense[];
  categories: ExpenseCategory[];
  useSubcategories: boolean;
  categoryLimits: CategoryWithUsage[];
  savingsGoals: SavingsGoal[];
  debts: DebtItem[];
  accounts: AccountWallet[];
  onAddExpense: React.ComponentProps<typeof BudgetView>['onAddExpense'];
  onUpdateExpense: React.ComponentProps<typeof BudgetView>['onUpdateExpense'];
  onDeleteExpense: React.ComponentProps<typeof BudgetView>['onDeleteExpense'];
  onSetWeeklyBudget?: React.ComponentProps<typeof BudgetView>['onSetWeeklyBudget'];
  onSetCategoryLimit: React.ComponentProps<typeof BudgetView>['onSetCategoryLimit'];
  onRemoveCategoryLimit: React.ComponentProps<typeof BudgetView>['onRemoveCategoryLimit'];
  onSubcategoryCreated: () => Promise<void>;
  onOpenManageCategories: () => void;
  onAddDeposit: React.ComponentProps<typeof SavingsView>['onAddDeposit'];
  onWithdraw: React.ComponentProps<typeof SavingsView>['onWithdraw'];
  onCreateGoal: (data: {
    title: string;
    targetCentavos: number;
    deadline: string;
    backingAccount: string;
    containerSkin: ContainerSkin;
    emoji?: string;
    note?: string;
  }) => Promise<void>;
  onUpdateSkin: (goalId: string, skin: ContainerSkin) => Promise<void>;
  onUpdateGoal: React.ComponentProps<typeof SavingsView>['onUpdateGoal'];
  onMarkGoalCompleted: (goalId: string) => Promise<void>;
  onOpenQuickDeposit: (goalId?: string) => void;
  onLogDebtPayment: React.ComponentProps<typeof DebtView>['onLogPayment'];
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
  onDeleteDebtPayment: (debtId: string, paymentId: string) => Promise<void>;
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
  onUpdateBalance: React.ComponentProps<typeof WalletView>['onUpdateBalance'];
  onImportMessage: React.ComponentProps<typeof WalletView>['onImportMessage'];
  onLinkGoalBackingAccount: (goalId: string, accountName: string) => Promise<void>;
  showToast?: (message: string) => void;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  activeSubTab,
  onSubTabChange,
  discreteMode,
  onToggleDiscreteMode,
  financialHealth,
  expenses,
  categories,
  useSubcategories,
  categoryLimits,
  savingsGoals,
  debts,
  accounts,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onSetWeeklyBudget,
  onSetCategoryLimit,
  onRemoveCategoryLimit,
  onSubcategoryCreated,
  onOpenManageCategories,
  onAddDeposit,
  onWithdraw,
  onCreateGoal,
  onUpdateSkin,
  onUpdateGoal,
  onMarkGoalCompleted,
  onOpenQuickDeposit,
  onLogDebtPayment,
  onCreateDebt,
  onArchiveDebt,
  onUpdateDebt,
  onUnarchiveDebt,
  onDeleteDebtPayment,
  onAddAccount,
  onUpdateBalance,
  onImportMessage,
  onLinkGoalBackingAccount,
  showToast,
}) => {
  const [debtWalletPane, setDebtWalletPane] = useState<'debts' | 'wallet'>('debts');

  return (
    <Notebook
      title="Finances"
      activeTab={activeSubTab}
      onTabChange={(v) => onSubTabChange(v as FinancesSubTab)}
      tabsLabel="Finances sections"
      panelId={FINANCES_PANEL_ID}
      spread={activeSubTab === 'budget'}
      tabs={[
        { value: 'budget', label: 'Budget' },
        { value: 'savings', label: 'Savings' },
        { value: 'debt-wallet', label: 'Debt & Wallet' },
        { value: 'cravings', label: 'Cravings' },
      ]}
      // Discrete Mode (ADR-023): say why the figures are blurred, and blur them.
      notice={
        discreteMode && (
          <StitchCard
            tone="secondarySoft"
            className="mb-4 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <EyeOff className="w-5 h-5 text-[var(--c-secondary-ink)] shrink-0" />
              <div>
                <p className="text-xs font-extrabold text-[var(--c-tertiary)]">
                  Discrete Mode is hiding exact balances (
                  {formatPHP(financialHealth.allAccountsTotalCentavos, { discrete: true })})
                </p>
                <p className="text-[12px] font-semibold text-[var(--c-muted)]">
                  Exact ledger details below are masked while you’re on a public or school screen.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleDiscreteMode}
              className="text-xs font-extrabold text-[var(--c-secondary-ink)] underline cursor-pointer shrink-0"
            >
              Reveal figures
            </button>
          </StitchCard>
        )
      }
      panelClassName={
        discreteMode
          ? 'blur-sm select-none pointer-events-none opacity-80 transition-all'
          : undefined
      }
    >
      {activeSubTab === 'cravings' && (
        <NotebookPage boxed>
          <CravingsView
            showToast={showToast}
            discreteMode={discreteMode}
            expenses={expenses}
            accounts={accounts}
            onLogExpense={onAddExpense}
          />
        </NotebookPage>
      )}

      {activeSubTab === 'budget' && (
        <BudgetView
          financialHealth={financialHealth}
          expenses={expenses}
          categories={categories}
          useSubcategories={useSubcategories}
          categoryLimits={categoryLimits}
          accounts={accounts}
          onAddExpense={onAddExpense}
          onUpdateExpense={onUpdateExpense}
          onDeleteExpense={onDeleteExpense}
          onSetWeeklyBudget={onSetWeeklyBudget}
          onSetCategoryLimit={onSetCategoryLimit}
          onRemoveCategoryLimit={onRemoveCategoryLimit}
          onSubcategoryCreated={onSubcategoryCreated}
          onOpenManageCategories={onOpenManageCategories}
          showToast={showToast}
        />
      )}

      {activeSubTab === 'savings' && (
        <NotebookPage boxed>
          <SavingsView
            savingsGoals={savingsGoals}
            accounts={accounts}
            totalSavedCentavos={financialHealth.totalSavedCentavos}
            onAddDeposit={onAddDeposit}
            onWithdraw={onWithdraw}
            onCreateGoal={onCreateGoal}
            onUpdateSkin={onUpdateSkin}
            onUpdateGoal={onUpdateGoal}
            onMarkGoalCompleted={onMarkGoalCompleted}
            onOpenWallet={() => {
              onSubTabChange('debt-wallet');
              setDebtWalletPane('wallet');
            }}
            onOpenQuickDeposit={onOpenQuickDeposit}
          />
        </NotebookPage>
      )}

      {activeSubTab === 'debt-wallet' && (
        <NotebookPage boxed className="space-y-5">
          <StitchSegmented<'debts' | 'wallet'>
            ariaLabel="Debt and wallet"
            value={debtWalletPane}
            onValueChange={setDebtWalletPane}
            options={[
              {
                value: 'debts',
                label: `Debts (${debts.filter((d) => !d.isArchived && d.status !== 'paid').length})`,
              },
              {
                value: 'wallet',
                label: `Wallet and accounts (${accounts.filter((a) => !a.isArchived).length})`,
              },
            ]}
          />

          {debtWalletPane === 'debts' ? (
            <DebtView
              debts={debts}
              accounts={accounts}
              targetFreeDateLabel={financialHealth.targetFreeDateLabel}
              onLogPayment={onLogDebtPayment}
              onCreateDebt={onCreateDebt}
              onArchiveDebt={onArchiveDebt}
              onUpdateDebt={onUpdateDebt}
              onUnarchiveDebt={onUnarchiveDebt}
              onDeletePayment={onDeleteDebtPayment}
            />
          ) : (
            <WalletView
              accounts={accounts}
              savingsGoals={savingsGoals}
              categories={categories}
              onAddAccount={onAddAccount}
              onUpdateBalance={onUpdateBalance}
              onImportMessage={onImportMessage}
              onLinkGoalBackingAccount={onLinkGoalBackingAccount}
            />
          )}
        </NotebookPage>
      )}
    </Notebook>
  );
};
