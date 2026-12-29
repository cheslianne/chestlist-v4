import React from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { Notebook, NotebookPage } from '../../components/ui';
import { NotesView } from '../NotesView';
import { AchievementsView } from './AchievementsView';
import { BookshelfSubView } from './BookshelfSubView';
import type {
  ChecklistItem,
  DiaryEntry,
  DiaryMood,
  KeepsakesSubTab,
} from '@chestlist/domain/types';

const KEEPSAKES_PANEL_ID = 'keepsakes-subtab-panel';
const KEEPSAKES_TABS = [
  {
    value: 'diary',
    label: 'Diary',
    badge: <Lock className="w-3 h-3 text-[var(--c-primary-ink)]" aria-hidden="true" />,
  },
  { value: 'bookshelf', label: 'Bookshelf' },
  { value: 'achievements', label: 'Achievements' },
];

interface KeepsakesViewProps {
  activeSubTab: KeepsakesSubTab;
  onSubTabChange: (tab: KeepsakesSubTab) => void;
  entries: DiaryEntry[];
  checklistItems: ChecklistItem[];
  isDiaryUnlocked: boolean;
  onUnlockDiary: () => void;
  onLockNow: () => void;
  onBackToDashboard: () => void;
  onSaveEntry: React.ComponentProps<typeof NotesView>['onSaveEntry'];
  onDeleteEntry: (id: string) => Promise<boolean>;
  onRefreshChecklist: () => Promise<void>;
  autoReadMoodOnSave: boolean;
  /** Optional one-way mood pre-fill from Energy & Cycle (ADR-021 — Diary moods NEVER leak out). */
  energyMoodPrefill?: DiaryMood | null;
  showToast?: (message: string) => void;
}

export const KeepsakesView: React.FC<KeepsakesViewProps> = ({
  activeSubTab,
  onSubTabChange,
  entries,
  checklistItems,
  isDiaryUnlocked,
  onUnlockDiary,
  onLockNow,
  onBackToDashboard,
  onSaveEntry,
  onDeleteEntry,
  onRefreshChecklist,
  autoReadMoodOnSave,
  energyMoodPrefill,
  showToast,
}) => {
  return (
    <Notebook
      title="Keepsakes"
      tabs={KEEPSAKES_TABS}
      activeTab={activeSubTab}
      onTabChange={(v) => onSubTabChange(v as KeepsakesSubTab)}
      tabsLabel="Keepsakes sections"
      panelId={KEEPSAKES_PANEL_ID}
      spread={activeSubTab === 'achievements'}
    >
      {activeSubTab === 'diary' ? (
        <NotebookPage boxed className="space-y-3">
          {energyMoodPrefill && isDiaryUnlocked && (
            <div className="border-l-4 border-[var(--c-secondary)] pl-3 text-[13px] font-semibold text-[var(--c-tertiary)] flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[var(--c-secondary-ink)] shrink-0" />
              <span>
                Today’s Energy &amp; Cycle mood ({energyMoodPrefill}) is ready for a new entry. Your diary never shares entries back out.
              </span>
            </div>
          )}

          <NotesView
            entries={entries}
            checklistItems={checklistItems}
            activeTab="diary"
            onTabChange={() => {}}
            isDiaryUnlocked={isDiaryUnlocked}
            onUnlockDiary={onUnlockDiary}
            onLockNow={onLockNow}
            onBackToDashboard={onBackToDashboard}
            onSaveEntry={onSaveEntry}
            onDeleteEntry={onDeleteEntry}
            onRefreshChecklist={onRefreshChecklist}
            autoReadMoodOnSave={autoReadMoodOnSave}
            prefillMood={energyMoodPrefill ?? undefined}
            showToast={showToast}
          />
        </NotebookPage>
      ) : activeSubTab === 'achievements' ? (
        <AchievementsView showToast={showToast} />

      ) : (
        /* Unlocked Monthly Photo Bookshelf (Phase E — NO Diary PIN!) */
        <BookshelfSubView showToast={showToast} />
      )}
    </Notebook>
  );
};
