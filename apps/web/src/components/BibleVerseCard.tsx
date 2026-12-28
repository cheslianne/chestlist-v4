import React, { useMemo, useState } from 'react';
import { Copy, Check, RefreshCw } from 'lucide-react';
import { getBibleVerseForDate } from '@chestlist/domain/bibleVerse';

interface BibleVerseCardProps {
  selectedDate: string;
  showToast?: (message: string) => void;
}

export const BibleVerseCard: React.FC<BibleVerseCardProps> = ({ selectedDate, showToast }) => {
  const [offset, setOffset] = useState(0);
  const [copied, setCopied] = useState(false);

  const verse = useMemo(() => getBibleVerseForDate(selectedDate, offset), [selectedDate, offset]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`“${verse.text}” — ${verse.reference}`);
      setCopied(true);
      showToast?.('Bible verse copied.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast?.('Could not copy verse.');
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="chest-section-title">Bible verse of the day</h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setOffset((prev) => prev + 1)}
            title="Show another verse"
            aria-label="Show another Bible verse"
            className="inline-flex items-center justify-center p-1.5 rounded-[8px] text-[var(--c-muted)] hover:text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            title="Copy verse"
            aria-label="Copy Bible verse"
            className="inline-flex items-center justify-center p-1.5 rounded-[8px] text-[var(--c-muted)] hover:text-[var(--c-tertiary)] hover:bg-[var(--c-soft)] transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[var(--c-secondary-ink)]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      <div className="border-l-2 border-[var(--c-secondary)] py-1 pl-4 space-y-2">
        <p className="text-[14px] font-medium italic text-[var(--c-tertiary)] leading-relaxed">
          “{verse.text}”
        </p>
        <p className="text-[12px] font-semibold text-[var(--c-muted)]">
          {verse.reference}, {verse.theme.toLowerCase()}
        </p>
      </div>
    </div>
  );
};
