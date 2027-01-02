import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, ChevronUp, Plus } from 'lucide-react';
import {
  DAY_NOTE_FIELDS,
  findFirstThingTask,
  hasDayNotes,
  PAST_NOTES_DAYS,
  pastDaySummary,
  planFirstThing,
  type DayNoteField,
  type DayNotes,
} from '@chestlist/domain/dayNotes';
import { addCalendarDays, friendlyDate, getManilaDateString } from '@chestlist/domain/dates';
import type { PlannerTask } from '@chestlist/domain/types';
import { StitchButton } from '../../components/ui';
import { PhoneFold } from '../../components/ui/PhoneFold';
import { createPlannerTask, saveDailyPlan, updatePlannerTask } from '../../services/planner';

const FIRST_SHOWN = 3;
const FIELDS: Record<DayNoteField, { label: string; placeholder: string; maxLength: number }> = {
  dailyNotes: {
    label: 'Notes',
    placeholder: 'Quick reminders or study notes...',
    maxLength: 4000,
  },
  eodWin: {
    label: 'Today’s win',
    placeholder: 'One thing you’re glad you finished',
    maxLength: 400,
  },
  eodGratitude: {
    label: 'Gratitude',
    placeholder: 'A small moment you appreciated today',
    maxLength: 400,
  },
  eodTomorrowPlan: {
    label: 'First thing tomorrow',
    placeholder: 'Start with this',
    maxLength: 500,
  },
};
/** Labels that still read right on another day. */
const PAST_LABEL: Record<DayNoteField, string> = {
  dailyNotes: 'Notes',
  eodWin: 'Win',
  eodGratitude: 'Gratitude',
  eodTomorrowPlan: 'First thing',
};

/* One sans-serif for everything but the card title: labels small and semibold, entries 16px. */
const LABEL =
  'text-[13px] leading-5 font-semibold text-[color-mix(in_srgb,var(--c-tertiary)_50%,var(--c-muted))]';
const ENTRY = 'text-[16px] leading-[1.5] text-[var(--c-tertiary)] [overflow-wrap:anywhere]';
const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--c-primary-btn)]';

interface DayNotesCardProps {
  /** The day's saved notes. Mount again (key) for another day. */
  plan: DayNotes;
  tasks: readonly PlannerTask[];
  pastNotes: readonly DayNotes[];
  onSelectDate: (date: string) => void;
  onRefresh: () => Promise<void>;
  showToast?: (message: string) => void;
}

/**
 * Notes and end of day (ADR-092). Saved notes read as text with Edit, "First thing tomorrow"
 * becomes a task on the next day, and earlier days are listed underneath.
 */
export const DayNotesCard: React.FC<DayNotesCardProps> = ({
  plan,
  tasks,
  pastNotes,
  onSelectDate,
  onRefresh,
  showToast,
}) => {
  const [base, setBase] = useState<DayNotes>(plan);
  const [draft, setDraft] = useState<DayNotes>(plan);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focusEdit, setFocusEdit] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const isSaved = hasDayNotes(plan);
  const showForm = editing || !isSaved;
  const nextDay = addCalendarDays(plan.planDate, 1);
  const nextDayIsPast = nextDay < getManilaDateString();
  const firstThingTask = findFirstThingTask(tasks, nextDay, plan.eodTomorrowPlan);
  const shownPast = showAll ? pastNotes : pastNotes.slice(0, FIRST_SHOWN);
  const onlyWins = pastNotes.every((day) => {
    const { field, more } = pastDaySummary(day);
    return field === 'eodWin' && more === 0;
  });
  const isChanged = DAY_NOTE_FIELDS.some((f) => draft[f].trim() !== base[f].trim());

  const startEditing = () => {
    setBase(plan);
    setDraft(plan);
    setFocusEdit(false);
    setEditing(true);
  };
  const closeForm = () => {
    setFocusEdit(true);
    setEditing(false);
  };

  /** Puts "First thing tomorrow" on the next day's list. Returns what to tell her. */
  const syncFirstThing = async (previous: string, next: string): Promise<string> => {
    const change = nextDayIsPast ? null : planFirstThing(tasks, nextDay, previous, next);
    if (!change || change.kind === 'none') return 'Notes saved.';
    if (change.kind === 'rename') {
      await updatePlannerTask(change.taskId, { title: change.title });
      return 'Notes saved. The task for the next day is updated.';
    }
    await createPlannerTask({
      title: change.title,
      priority: 'high',
      scheduledDate: nextDay,
      dueDate: nextDay,
    });
    return `Notes saved. “${change.title}” is a task for ${friendlyDate(nextDay, 'short')}.`;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !isChanged) return;
    setBusy(true);
    try {
      // Only what changed here, so a win written in the night check-in is never overwritten.
      const patch = Object.fromEntries(
        DAY_NOTE_FIELDS.filter((f) => draft[f].trim() !== base[f].trim()).map((f) => [
          f,
          draft[f].trim(),
        ])
      );
      await saveDailyPlan(plan.planDate, patch);
      const message =
        'eodTomorrowPlan' in patch
          ? await syncFirstThing(base.eodTomorrowPlan, draft.eodTomorrowPlan).catch(
              () => 'Notes saved, but the task for the next day was not added. Tap Add to tasks.'
            )
          : 'Notes saved.';
      await onRefresh();
      setBase(draft);
      closeForm();
      showToast?.(message);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save your notes. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFirstThing = async () => {
    setBusy(true);
    try {
      const message = await syncFirstThing('', plan.eodTomorrowPlan);
      await onRefresh();
      showToast?.(message.replace('Notes saved. ', ''));
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not add that task. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const change = (field: DayNoteField, value: string) => {
    setEditing(true);
    setDraft((d) => ({ ...d, [field]: value }));
  };

  const form = (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
      {DAY_NOTE_FIELDS.map((field) => {
        const { label, placeholder, maxLength } = FIELDS[field];
        const shared = {
          value: draft[field],
          placeholder,
          maxLength,
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            change(field, e.target.value),
        };
        const look = 'chest-input min-h-11 w-full px-3.5 py-2 text-[16px] leading-[1.5]';
        return (
          <label key={field} className="block space-y-1">
            <span className={LABEL}>{label}</span>
            {field === 'dailyNotes' ? (
              <textarea
                {...shared}
                rows={2}
                autoFocus={isSaved && editing}
                className={`${look} resize-none`}
              />
            ) : (
              <input {...shared} type="text" className={look} />
            )}
            {field === 'eodTomorrowPlan' && !nextDayIsPast && (
              <span className="block text-[13px] font-medium text-[var(--c-muted)]">
                Saving this adds it to your tasks for {friendlyDate(nextDay)}.
              </span>
            )}
          </label>
        );
      })}
      <div className="flex gap-2">
        <StitchButton type="submit" disabled={busy || !isChanged}>
          {busy ? 'Saving…' : 'Save notes'}
        </StitchButton>
        {isSaved && (
          <StitchButton variant="ghost" disabled={busy} onClick={closeForm}>
            Cancel
          </StitchButton>
        )}
      </div>
    </form>
  );

  return (
    <section aria-labelledby="day-notes-heading" className="sk-card at-card space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="day-notes-heading" className="chest-section-title">
            Notes and end of day
          </h3>
          {!showForm && <p className={LABEL}>Saved for {friendlyDate(plan.planDate)}</p>}
        </div>
        {!showForm && (
          <StitchButton
            variant="ghost"
            className="-mt-2 -mr-3 px-3"
            onClick={startEditing}
            autoFocus={focusEdit}
            onBlur={() => setFocusEdit(false)}
            aria-label="Edit notes and end of day"
          >
            Edit
          </StitchButton>
        )}
      </div>

      {!showForm ? (
        <dl className="space-y-4">
          {DAY_NOTE_FIELDS.filter((f) => plan[f].trim()).map((field) => (
            <div key={field}>
              <dt className={LABEL}>{FIELDS[field].label}</dt>
              <dd>
                <p className={`${ENTRY} whitespace-pre-wrap`}>{plan[field]}</p>
                {field === 'eodTomorrowPlan' &&
                  (firstThingTask ? (
                    <button
                      type="button"
                      onClick={() => onSelectDate(nextDay)}
                      className={`-mx-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[12px] px-3 text-left text-[14px] font-semibold text-[var(--c-primary-ink)] transition-colors hover:bg-[var(--c-primary-soft)] ${FOCUS}`}
                    >
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      In your tasks for {friendlyDate(nextDay, 'short')}
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    !nextDayIsPast && (
                      <StitchButton
                        variant="tinted"
                        className="mt-2"
                        disabled={busy}
                        onClick={() => void handleAddFirstThing()}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {busy ? 'Adding…' : `Add to tasks for ${friendlyDate(nextDay, 'short')}`}
                      </StitchButton>
                    )
                  ))}
              </dd>
            </div>
          ))}
        </dl>
      ) : isSaved ? (
        form
      ) : (
        <PhoneFold label="Write in today’s notes" kind="more">
          {form}
        </PhoneFold>
      )}

      {pastNotes.length > 0 && (
        <section
          aria-labelledby="past-notes-heading"
          className="mt-7 border-t border-[var(--c-border)] pt-6"
        >
          <h4 id="past-notes-heading" className={`${LABEL} mb-1`}>
            {onlyWins ? 'Recent wins' : 'Earlier notes'} · Last {PAST_NOTES_DAYS} days
          </h4>
          <ul className="-mx-3">
            {shownPast.map((day) => {
              const { field, text, more } = pastDaySummary(day);
              return (
                <li key={day.planDate}>
                  <button
                    type="button"
                    onClick={() => onSelectDate(day.planDate)}
                    className={`group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2 text-left transition-colors hover:bg-[var(--c-primary-soft)] ${FOCUS}`}
                  >
                    <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
                      <span className={`${LABEL} block shrink-0 sm:w-24`}>
                        <span className="sr-only">Open </span>
                        {/* Thirty days never repeat a date, so the year is left out. */}
                        {friendlyDate(day.planDate, 'short', day.planDate)}
                      </span>{' '}
                      <span className={`${ENTRY} line-clamp-2 min-w-0 flex-1`}>
                        {!onlyWins && (
                          <span className="mr-2 inline-block rounded-full bg-[var(--c-soft)] px-2 text-[12px] leading-5 font-semibold">
                            {PAST_LABEL[field]}
                          </span>
                        )}{' '}
                        {text}
                      </span>
                    </span>{' '}
                    {more > 0 && (
                      <span className="shrink-0 text-[13px] font-medium text-[var(--c-muted)]">
                        +{more} more
                      </span>
                    )}
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--c-muted)] group-hover:text-[var(--c-tertiary)]"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
          {pastNotes.length > FIRST_SHOWN && (
            <StitchButton
              variant="ghost"
              className="mt-2 w-full"
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? 'Show fewer' : `Show all ${pastNotes.length} days`}
              {showAll ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </StitchButton>
          )}
        </section>
      )}
    </section>
  );
};
