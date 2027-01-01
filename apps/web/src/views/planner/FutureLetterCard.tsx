import React, { useEffect, useState } from 'react';
import { Loader2, Lock, Mail } from 'lucide-react';

import { ErrorNote, ClayIcon, StitchButton } from '../../components/ui';
import { getManilaDateString } from '@chestlist/domain/dates';
import {
  canWriteLetterFor,
  countWords,
  MAX_LETTER_LENGTH,
} from '@chestlist/domain/achievementsCravings';
import { fetchLetter, sealLetter } from '../../services/extras';
import type { FutureLetterStatus } from '@chestlist/domain/types';

function longDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Letter to future me (ADR-032): written during the year, sealed by the server, opens on
 * December 1 with Wrapped.
 */
export const FutureLetterCard: React.FC<{ year: number; showToast?: (m: string) => void }> = ({
  year,
  showToast,
}) => {
  const today = getManilaDateString();
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${year}|${reloadKey}`;
  const [result, setResult] = useState<{
    key: string;
    status: FutureLetterStatus | null;
    error: string | null;
  } | null>(null);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    const key = `${year}|${reloadKey}`;
    fetchLetter(year)
      .then((status) => !ignore && setResult({ key, status, error: null }))
      .catch(
        (err: unknown) =>
          !ignore &&
          setResult({
            key,
            status: null,
            error: err instanceof Error ? err.message : 'Could not load your letter.',
          })
      );
    return () => {
      ignore = true;
    };
  }, [year, reloadKey]);

  const current = result?.key === requestKey ? result : null;
  const status = current?.status ?? null;
  const canWrite = canWriteLetterFor(year, today);

  const seal = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await sealLetter(year, draft);
      setWriting(false);
      setConfirming(false);
      setDraft('');
      setReloadKey((k) => k + 1);
      showToast?.(`Letter sealed. It opens on ${longDate(`${year}-12-01`)}.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not seal your letter.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="letter-heading" className="chest-card space-y-4 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <ClayIcon name="letter" size={48} />
        <div className="min-w-0">
          <h2 id="letter-heading" className="chest-section-title">
            Letter to future me, {year}
          </h2>
          <p className="mt-1 max-w-[60ch] text-[13px] font-medium leading-relaxed text-[var(--c-muted)]">
            Write to the person you&apos;ll be in December. It stays sealed until{' '}
            {longDate(`${year}-12-01`)} and opens with your Wrapped.
          </p>
        </div>
      </div>

      {current?.error ? (
        <ErrorNote message={current.error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !status ? (
        <p
          role="status"
          className="flex items-center gap-2 text-[14px] font-medium text-[var(--c-muted)]"
        >
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          Loading…
        </p>
      ) : status.isOpen ? (
        status.written ? (
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-[var(--c-muted)]">
              Written on {longDate(status.writtenOn!)}, {status.wordCount} words
            </p>
            <div className="rounded-[14px] bg-[var(--c-primary-soft)] p-5 font-hand text-[19px] text-[var(--c-tertiary)] whitespace-pre-wrap break-words leading-relaxed">
              {status.body}
            </div>
          </div>
        ) : (
          <p className="text-[14px] font-medium text-[var(--c-muted)]">
            No letter was written for {year}. You can write next year&apos;s from this December.
          </p>
        )
      ) : writing ? (
        <div className="space-y-2">
          <label htmlFor={`letter-${year}`} className="sr-only">
            Your letter to future you
          </label>
          <textarea
            id={`letter-${year}`}
            autoFocus
            rows={8}
            maxLength={MAX_LETTER_LENGTH}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setConfirming(false);
            }}
            placeholder={`Dear December me,\n\nRight now I'm…\nThis year I hope…\nI'm scared of…\nI want you to remember…`}
            className="chest-input w-full min-w-0 resize-y px-4 py-3 font-hand text-[18px] leading-relaxed"
          />
          <p className="text-[12px] font-medium text-[var(--c-muted)]">
            {countWords(draft)} words, {draft.length} of {MAX_LETTER_LENGTH} characters
          </p>
          {confirming ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--c-border-strong)] bg-[var(--c-soft)] p-3 space-y-2"
            >
              <p className="text-[14px] font-semibold text-[var(--c-tertiary)]">
                Once sealed, you can&apos;t read it again until {longDate(`${year}-12-01`)}.
                {status.written ? ' This replaces the letter you sealed before.' : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <StitchButton size="sm" disabled={saving} onClick={() => void seal()}>
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {saving ? 'Sealing…' : 'Seal it'}
                </StitchButton>
                <StitchButton size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                  Keep writing
                </StitchButton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <StitchButton disabled={!draft.trim()} onClick={() => setConfirming(true)}>
                <Lock className="w-4 h-4" aria-hidden="true" />
                Seal letter
              </StitchButton>
              <StitchButton
                variant="ghost"
                onClick={() => {
                  setWriting(false);
                  setDraft('');
                }}
              >
                Cancel
              </StitchButton>
            </div>
          )}
          {saveError && <ErrorNote message={saveError} />}
        </div>
      ) : status.written ? (
        <div className="space-y-2">
          <p className="text-[14px] font-semibold text-[var(--c-tertiary)] flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[var(--c-secondary-ink)]" aria-hidden="true" />
            Sealed on {longDate(status.writtenOn!)}
          </p>
          {canWrite && (
            <StitchButton size="sm" variant="outlined" onClick={() => setWriting(true)}>
              Write a new one instead
            </StitchButton>
          )}
        </div>
      ) : canWrite ? (
        <StitchButton onClick={() => setWriting(true)}>
          <Mail className="w-4 h-4" aria-hidden="true" />
          Write my {year} letter
        </StitchButton>
      ) : (
        <p className="text-[14px] font-medium text-[var(--c-muted)]">
          You can write your {year} letter from December {year - 1} or during {year}.
        </p>
      )}
    </section>
  );
};
