import React, { useState } from 'react';
import { DebtItem } from '@chestlist/domain/types';
import { formatPHP, getUserSafeErrorMessage } from '../api';
import { Archive } from 'lucide-react';
import {
  ErrorNote,
  ClayIcon,
  StitchButton,
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
} from './ui';
import { PaidStamp } from './finance/DebtCups';

interface DebtCompletionModalProps {
  debt: DebtItem | null;
  isOpen: boolean;
  onClose: () => void;
  onArchive: (debtId: string) => Promise<void>;
}

export const DebtCompletionModal: React.FC<DebtCompletionModalProps> = ({
  debt,
  isOpen,
  onClose,
  onArchive,
}) => {
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  if (!isOpen || !debt) return null;

  const handleArchive = async () => {
    try {
      setIsArchiving(true);
      setArchiveError(null);
      await onArchive(debt.id);
      onClose();
    } catch (err) {
      console.error('[Chestlist][DebtCompletionModal][archive]', err);
      setArchiveError(getUserSafeErrorMessage(err));
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <StitchDialog open onOpenChange={(open) => !open && onClose()}>
      <StitchDialogContent className="w-[min(92vw,400px)] text-center">
        <div className="relative mx-auto mb-5 mt-2 flex h-28 w-full items-center justify-center">
          <ClayIcon name="trophy" size={88} />
          <PaidStamp />
        </div>
        <StitchDialogTitle className="font-display text-[26px] leading-tight text-[var(--c-tertiary)] text-balance">
          {debt.title} is fully paid
        </StitchDialogTitle>
        <StitchDialogDescription className="mt-2 text-[14px] font-medium leading-relaxed text-[var(--c-muted)]">
          You paid back all {formatPHP(debt.totalCentavos)}. Archive it to keep the record out of
          your list.
        </StitchDialogDescription>

        {archiveError && (
          <ErrorNote
            className="mt-4 text-left"
            message={archiveError}
            busy={isArchiving}
            onRetry={() => void handleArchive()}
          />
        )}

        <div className="mt-6 flex flex-col gap-2">
          <StitchButton onClick={() => void handleArchive()} disabled={isArchiving}>
            <Archive className="h-4 w-4" aria-hidden="true" />
            {isArchiving ? 'Archiving…' : 'Archive this debt'}
          </StitchButton>
          <StitchButton variant="outlined" onClick={onClose}>
            Keep it in the list
          </StitchButton>
        </div>
      </StitchDialogContent>
    </StitchDialog>
  );
};
