import React, { useState } from 'react';
import type { DailyEnergyLog } from '@chestlist/domain/types';
import { friendlyDate } from '@chestlist/domain/dates';
import { StitchButton } from '../../components/ui';

const FIRST_SHOWN = 3;

/** The day's weather and note once saved: plain text with Edit, so it no longer looks unsaved. */
export const SavedMoodNote: React.FC<{
  log: Pick<DailyEnergyLog, 'logDate' | 'weather' | 'moodReflection'>;
  onEdit: () => void;
  /** Set right after a save, when the Save button that had focus is gone. */
  focusEdit?: boolean;
  onEditBlur?: () => void;
}> = ({ log, onEdit, focusEdit, onEditBlur }) => (
  <div className="sk-well rounded-[14px] p-3.5 space-y-2">
    <div className="flex items-center justify-between gap-3">
      <p className="text-[13px] font-semibold text-[var(--c-muted)]">
        Saved for {friendlyDate(log.logDate)}
        {log.weather ? ` · ${log.weather}` : ''}
      </p>
      <StitchButton
        variant="outlined"
        size="sm"
        onClick={onEdit}
        autoFocus={focusEdit}
        onBlur={onEditBlur}
        aria-label="Edit weather and note"
      >
        Edit
      </StitchButton>
    </div>
    {log.moodReflection && (
      <p className="text-[15px] text-[var(--c-tertiary)] whitespace-pre-wrap [overflow-wrap:anywhere]">
        {log.moodReflection}
      </p>
    )}
  </div>
);

/** Saved mood notes from the last 30 days, newest first. Diary text never appears here (ADR-021). */
export const RecentMoodNotes: React.FC<{ logs: readonly DailyEnergyLog[] }> = ({ logs }) => {
  const [showAll, setShowAll] = useState(false);
  const notes = logs
    .filter((l) => l.moodReflection?.trim())
    .sort((a, b) => b.logDate.localeCompare(a.logDate));
  const shown = showAll ? notes : notes.slice(0, FIRST_SHOWN);

  return (
    <section aria-labelledby="mood-notes-title" className="space-y-2">
      <h3 id="mood-notes-title" className="font-display text-[17px] text-[var(--c-tertiary)]">
        Your notes, last 30 days
      </h3>
      {notes.length === 0 ? (
        <p className="text-[13px] font-semibold text-[var(--c-muted)]">
          Notes you save with your mood will be listed here.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--c-border)]">
          {shown.map((l) => (
            <li key={l.logDate} className="py-2">
              <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                {friendlyDate(l.logDate)}
                {l.weather ? ` · ${l.weather}` : ''}
              </p>
              <p className="text-[14px] text-[var(--c-tertiary)] whitespace-pre-wrap [overflow-wrap:anywhere]">
                {l.moodReflection}
              </p>
            </li>
          ))}
        </ul>
      )}
      {notes.length > FIRST_SHOWN && (
        <StitchButton
          variant="ghost"
          size="sm"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? 'Show fewer' : `Show all ${notes.length}`}
        </StitchButton>
      )}
    </section>
  );
};
