import React, { useState } from 'react';
import { EMOTIONS, MAX_EMOTIONS_PER_DAY } from '@chestlist/domain/checkins';
import { friendlyDate, getManilaDateString } from '@chestlist/domain/dates';
import type { EmotionKey } from '@chestlist/domain/types';
import { MoodTile } from '../../components/MoodTile';
import { saveCheckin } from '../../services/checkins';

/**
 * Logs the day's moods from Mood & Patterns (ADR-086). Each tap saves to the same check-in the
 * night card uses, as an edit, so it never counts as finishing the night check-in.
 */
export const MoodPicker: React.FC<{
  date: string;
  /** Mood labels already in that day's check-in. */
  loggedLabels: readonly string[];
  onSaved: () => Promise<void>;
  showToast?: (message: string) => void;
}> = ({ date, loggedLabels, onSaved, showToast }) => {
  const [draft, setDraft] = useState<{ date: string; picks: EmotionKey[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const logged = loggedLabels
    .map((label) => EMOTIONS.find((e) => e.label === label)?.key)
    .filter((k): k is EmotionKey => k !== undefined);
  const picks = draft?.date === date ? draft.picks : logged;

  if (date > getManilaDateString()) {
    return (
      <p className="text-[13px] font-semibold text-[var(--c-muted)]">
        You can log a mood once {friendlyDate(date)} is here.
      </p>
    );
  }

  const toggle = async (key: EmotionKey) => {
    if (saving) return;
    const next = picks.includes(key) ? picks.filter((k) => k !== key) : [...picks, key];
    setDraft({ date, picks: next });
    setSaving(true);
    try {
      const res = await saveCheckin({ date, part: 'edit', emotions: next });
      if (res.queued) {
        showToast?.('Mood kept on this device. It is sent once you are back online.');
        return;
      }
      await onSaved();
      setDraft(null);
    } catch (err) {
      setDraft(null);
      showToast?.(err instanceof Error ? err.message : 'Could not save your mood. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <fieldset className="space-y-2" aria-busy={saving}>
      <legend className="text-[13px] font-semibold text-[var(--c-muted)]">
        How do you feel? Tap up to {MAX_EMOTIONS_PER_DAY}. Each tap saves.
      </legend>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {EMOTIONS.map((e) => (
          <MoodTile
            key={e.key}
            moodKey={e.key}
            label={e.label}
            color={e.color}
            ticked={picks.includes(e.key)}
            disabled={!picks.includes(e.key) && picks.length >= MAX_EMOTIONS_PER_DAY}
            onToggle={() => void toggle(e.key)}
          />
        ))}
      </div>
    </fieldset>
  );
};
