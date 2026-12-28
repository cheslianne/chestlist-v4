import React from 'react';
import { SavingsGoal } from '@chestlist/domain/types';
import { AlkansyaJar } from './finance/AlkansyaJar';
import { formatPHP } from '../api';
import { Check } from 'lucide-react';
import {
  StitchButton,
  StitchDialog,
  StitchDialogContent,
  StitchDialogDescription,
  StitchDialogTitle,
  TactileShelf,
} from './ui';

interface GoalReachedModalProps {
  goal: SavingsGoal | null;
  isOpen: boolean;
  onClose: () => void;
  onMarkDone: (goalId: string) => void;
}

export const GoalReachedModal: React.FC<GoalReachedModalProps> = ({
  goal,
  isOpen,
  onClose,
  onMarkDone,
}) => {
  if (!isOpen || !goal) return null;

  return (
    <StitchDialog open onOpenChange={(open) => !open && onClose()}>
      <StitchDialogContent className="w-[min(92vw,420px)] text-center">
        <div className="mx-auto mb-5 mt-2 w-56">
          <div className="flex justify-center">
            <AlkansyaJar skin={goal.containerSkin} percentage={100} size={150} />
          </div>
          <TactileShelf className="-mt-2 w-full" />
        </div>
        <StitchDialogTitle className="font-display text-[26px] leading-tight text-[var(--c-tertiary)] text-balance">
          You reached {goal.title}
        </StitchDialogTitle>
        <StitchDialogDescription className="mt-2 text-[14px] font-medium leading-relaxed text-[var(--c-muted)]">
          {formatPHP(goal.savedCentavos)} saved of {formatPHP(goal.targetCentavos)}, kept in{' '}
          {goal.backingAccount}.
        </StitchDialogDescription>
        <div className="mt-6 flex flex-col gap-2">
          <StitchButton
            onClick={() => {
              onMarkDone(goal.id);
              onClose();
            }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Mark as done
          </StitchButton>
          <StitchButton variant="outlined" onClick={onClose}>
            Not yet
          </StitchButton>
        </div>
      </StitchDialogContent>
    </StitchDialog>
  );
};
