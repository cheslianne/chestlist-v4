import React, { useId, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { StitchButton } from './Button';

interface PhoneFoldProps {
  /** Says what opens, such as "Add expense" or "Task details". */
  label: string;
  /** `add` for a form that creates something, `more` for extra details. */
  kind?: 'add' | 'more';
  variant?: 'primary' | 'outlined';
  /** Pass both to control it from outside, such as from a second button that opens the form. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: React.ReactNode;
}

/**
 * Folds its content behind one button on phones and always shows it from `sm` up (ADR-075).
 * The content stays mounted, so a half-filled form survives closing.
 */
export const PhoneFold: React.FC<PhoneFoldProps> = ({
  label,
  kind = 'add',
  variant = 'outlined',
  open,
  onOpenChange,
  className,
  children,
}) => {
  const [ownOpen, setOwnOpen] = useState(false);
  const isOpen = open ?? ownOpen;
  const contentId = useId();
  const Icon = kind === 'more' ? ChevronDown : isOpen ? X : Plus;

  return (
    <div className={className}>
      <StitchButton
        variant={isOpen ? 'outlined' : variant}
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={() => {
          setOwnOpen(!isOpen);
          onOpenChange?.(!isOpen);
        }}
        className="w-full sm:hidden"
      >
        <Icon
          className={cn('h-4 w-4', kind === 'more' && isOpen && 'rotate-180')}
          aria-hidden="true"
        />
        <span>{kind === 'add' && isOpen ? 'Close' : label}</span>
      </StitchButton>
      <div id={contentId} className={isOpen ? 'max-sm:mt-2.5' : 'max-sm:hidden'}>
        {children}
      </div>
    </div>
  );
};
