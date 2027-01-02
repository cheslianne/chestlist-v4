import React, { useRef, useState } from 'react';
import {
  Sparkles,
  Upload,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Clock,
  Info,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Link2,
  Unlink,
  FileJson,
} from 'lucide-react';
import {
  SpacePage,
  AnimatedLineChart,
  StitchButton,
  StitchCard,
  ClayMedallion,
} from '../../components/ui';
import {
  WEATHER_OPTIONS,
  formatSleepDuration,
  sleepMinutesBetween,
  type DayPlanProposal,
} from '@chestlist/domain/energy';
import { CYCLE_NON_MEDICAL_DISCLAIMER } from '@chestlist/domain/cycle';
import { formatMinuteOfDay } from '@chestlist/domain/planner';
import {
  deleteCycleLog,
  disconnectHuaweiCloud,
  fetchHuaweiCloudStatus,
  generateEnergyDayPlan,
  generateEnergyPatternReport,
  importHuaweiHealthExportJson,
  importHuaweiHealthScreenshot,
  requestHuaweiAuthUrl,
  saveCycleLog,
  saveDailyEnergyLog,
  triggerHuaweiCloudSync,
  updateCycleSettings,
  type EnergyCycleDashboardPayload,
} from '../../services/energyCycle';
import type {
  AiPatternReport,
  EnergyCycleSubTab,
  EnergyLevel,
  HuaweiIntegrationStatus,
  HuaweiSleepProposal,
  PlannerTask,
  WeatherKind,
} from '@chestlist/domain/types';
import { cn } from '../../lib/cn';
import { CycleCalendar } from './CycleCalendar';
import { EnergyBattery, SleepDial } from './EnergyPieces';
import { YourStatsCard } from './YourStatsCard';
import { MoodMonth } from './MoodPieces';
import { MoodPicker } from './MoodPicker';
import { RecentMoodNotes, SavedMoodNote } from './MoodNotes';
import { PhoneFold } from '../../components/ui/PhoneFold';
import { StitchSegmented } from '../../components/ui/Segmented';
import {
  HuaweiExportPasswordError,
  isZipFile,
  readHuaweiExportFiles,
  type HuaweiExportProgress,
} from '../../lib/huaweiExportReader';
import { FitnessStreakCard } from './FitnessStreakCard';
import { MovementCard } from './MovementCard';
import { IntervalsSyncCard } from './IntervalsSyncCard';
import { TrackersView } from './TrackersView';
import { DEFAULT_DAILY_STEP_GOAL } from '@chestlist/domain/fitness';
import { friendlyDate } from '@chestlist/domain/dates';

interface EnergyCycleViewProps {
  activeSubTab: EnergyCycleSubTab;
  onSubTabChange: (tab: EnergyCycleSubTab) => void;
  selectedDate: string;
  discreteMode: boolean;
  data: EnergyCycleDashboardPayload | null;
  plannerTasks: PlannerTask[];
  onRefresh: () => Promise<void>;
  onApplyDayPlanToPlanner: (plan: DayPlanProposal) => Promise<void>;
  /** Opens the night check-in on Overview, the one place to log moods (ADR-034). */
  showToast?: (message: string) => void;
}

const ENERGY_CYCLE_PANEL_ID = 'energy-cycle-subtab-panel';

export const EnergyCycleView: React.FC<EnergyCycleViewProps> = ({
  activeSubTab,
  onSubTabChange,
  selectedDate,
  discreteMode,
  data,
  plannerTasks,
  onRefresh,
  onApplyDayPlanToPlanner,
  showToast,
}) => {
  // Sleep form state synced from server payload
  const [bodyView, setBodyView] = useState<'stats' | 'streak' | 'movement'>('stats');
  const [sleepHours, setSleepHours] = useState<string>('');
  const [sleepMins, setSleepMins] = useState<string>('0');
  const [bedtime, setBedtime] = useState<string>('');
  const [wakeTime, setWakeTime] = useState<string>('');
  const [sleepScore, setSleepScore] = useState<string>('');
  const [savingSleep, setSavingSleep] = useState(false);

  // Huawei screenshot & Privacy Center JSON import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [importingJson, setImportingJson] = useState(false);

  // Huawei "Request your data" ZIP: decrypted & summarized on this device; only a small daily
  // summary is uploaded (ADR-027). Loose JSON files from an unzipped export also work.
  const [pendingExportFiles, setPendingExportFiles] = useState<File[] | null>(null);
  const [exportPassword, setExportPassword] = useState('');
  const [exportProgress, setExportProgress] = useState<HuaweiExportProgress | null>(null);

  const runHuaweiExportImport = async (files: File[], password?: string) => {
    setImportingJson(true);
    setScreenshotError(null);
    setExportProgress(null);
    try {
      const summary = await readHuaweiExportFiles(files, {
        password,
        onProgress: setExportProgress,
      });
      let payload: unknown = summary;
      if (summary.days.length === 0 && summary.activities.length === 0) {
        // Not a raw Huawei export: let the server try a hand-made daily-summary JSON instead.
        const jsonFile = files.find((f) => !isZipFile(f));
        if (!jsonFile) {
          throw new Error('No steps, sleep, or workouts were found in that Huawei export.');
        }
        try {
          payload = JSON.parse(await jsonFile.text());
        } catch {
          throw new Error('That file is not valid JSON. Choose the HUAWEI_HEALTH ZIP instead.');
        }
      }
      const res = await importHuaweiHealthExportJson(payload);
      setPendingExportFiles(null);
      setExportPassword('');
      await onRefresh();
      const walks = res.activitiesImported ?? 0;
      showToast?.(
        `Imported ${res.importedCount} day${res.importedCount === 1 ? '' : 's'}` +
          (walks > 0 ? ` and ${walks} workout${walks === 1 ? '' : 's'}` : '') +
          ' from Huawei Health!'
      );
    } catch (err) {
      if (err instanceof HuaweiExportPasswordError) {
        setPendingExportFiles(files);
        setScreenshotError(err.message);
      } else {
        setScreenshotError(
          err instanceof Error ? err.message : 'Could not import that Huawei Health export.'
        );
      }
    } finally {
      setImportingJson(false);
      setExportProgress(null);
    }
  };

  const handleJsonExportSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setScreenshotError(null);
    if (files.some(isZipFile)) {
      // Huawei always encrypts the export; ask for the password before reading it.
      setPendingExportFiles(files);
      setExportPassword('');
      return;
    }
    await runHuaweiExportImport(files);
  };

  const handleSubmitExportPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingExportFiles || !exportPassword) return;
    await runHuaweiExportImport(pendingExportFiles, exportPassword);
  };

  // Bedtime + wake-up fill in the sleep hours, so they are never typed twice.
  const fillSleepFromTimes = (bed: string, wake: string) => {
    const minutes = sleepMinutesBetween(bed, wake);
    if (minutes == null) return;
    setSleepHours(String(Math.floor(minutes / 60)));
    setSleepMins(String(minutes % 60));
  };

  // Tier 3 Direct Huawei Health Kit Cloud OAuth state (ADR-018, ADR-020)
  const [huaweiCloudOpen, setHuaweiCloudOpen] = useState(false);
  const [huaweiCloudStatus, setHuaweiCloudStatus] = useState<HuaweiIntegrationStatus | null>(null);
  const [huaweiCloudLoading, setHuaweiCloudLoading] = useState(false);
  const [huaweiCloudSyncing, setHuaweiCloudSyncing] = useState(false);
  const [huaweiCloudError, setHuaweiCloudError] = useState<string | null>(null);

  const handleToggleHuaweiCloud = async () => {
    const nextOpen = !huaweiCloudOpen;
    setHuaweiCloudOpen(nextOpen);
    if (nextOpen && !huaweiCloudStatus) {
      setHuaweiCloudLoading(true);
      setHuaweiCloudError(null);
      try {
        const status = await fetchHuaweiCloudStatus();
        setHuaweiCloudStatus(status);
      } catch (err) {
        setHuaweiCloudError(
          err instanceof Error ? err.message : 'Could not check Huawei Cloud status right now.'
        );
      } finally {
        setHuaweiCloudLoading(false);
      }
    }
  };

  const handleConnectHuaweiCloud = async () => {
    setHuaweiCloudLoading(true);
    setHuaweiCloudError(null);
    try {
      const res = await requestHuaweiAuthUrl();
      if (res.demoConnected && res.status) {
        setHuaweiCloudStatus(res.status);
        showToast?.('Huawei Health connected! Tap Sync now to pull sample steps.');
      } else if (res.authUrl) {
        window.location.assign(res.authUrl);
      }
    } catch (err) {
      setHuaweiCloudError(
        err instanceof Error ? err.message : 'Could not start Huawei Health sign-in.'
      );
    } finally {
      setHuaweiCloudLoading(false);
    }
  };

  const handleSyncHuaweiCloud = async () => {
    setHuaweiCloudSyncing(true);
    setHuaweiCloudError(null);
    try {
      const res = await triggerHuaweiCloudSync();
      const updatedStatus = await fetchHuaweiCloudStatus().catch(() => huaweiCloudStatus);
      if (updatedStatus) setHuaweiCloudStatus(updatedStatus);
      await onRefresh();
      const count = res.syncedDates.length;
      const walks = res.activitiesSynced ?? 0;
      showToast?.(
        count > 0 || walks > 0
          ? `Synced ${count} day${count === 1 ? '' : 's'}` +
              (walks > 0 ? ` and ${walks} workout${walks === 1 ? '' : 's'}` : '') +
              ' from Huawei Health!'
          : 'Huawei Health is connected, but it had no new data yet.'
      );
    } catch (err) {
      setHuaweiCloudError(
        err instanceof Error ? err.message : 'Could not pull Huawei Health data right now.'
      );
    } finally {
      setHuaweiCloudSyncing(false);
    }
  };

  const handleDisconnectHuaweiCloud = async () => {
    setHuaweiCloudLoading(true);
    setHuaweiCloudError(null);
    try {
      const status = await disconnectHuaweiCloud();
      setHuaweiCloudStatus(status);
      showToast?.('Huawei Health disconnected. Its saved sign-in was deleted.');
    } catch (err) {
      setHuaweiCloudError(
        err instanceof Error ? err.message : 'Could not disconnect Huawei Health right now.'
      );
    } finally {
      setHuaweiCloudLoading(false);
    }
  };
  const [extractingScreenshot, setExtractingScreenshot] = useState(false);
  const [huaweiProposal, setHuaweiProposal] = useState<HuaweiSleepProposal | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);

  // Cycle opt-in & log form state
  const [consentChecked, setConsentChecked] = useState(false);
  const [avgCycleLength, setAvgCycleLength] = useState(28);
  const [avgPeriodLength, setAvgPeriodLength] = useState(5);
  const [savingCycleSettings, setSavingCycleSettings] = useState(false);
  const [periodStart, setPeriodStart] = useState(selectedDate);
  const [periodEnd, setPeriodEnd] = useState('');
  const [periodNotes, setPeriodNotes] = useState('');
  const [savingCycleLog, setSavingCycleLog] = useState(false);

  // Mood & Weather state
  const [selectedWeather, setSelectedWeather] = useState<WeatherKind | null>(null);
  const [moodReflection, setMoodReflection] = useState('');
  const [savingMood, setSavingMood] = useState(false);
  const [editingMoodNote, setEditingMoodNote] = useState(false);
  const [moodNoteJustSaved, setMoodNoteJustSaved] = useState(false);

  // AI Energy Day Coach & Pattern Insights
  const [dayPlan, setDayPlan] = useState<DayPlanProposal | null>(null);
  const [loadingDayPlan, setLoadingDayPlan] = useState(false);
  const [applyingPlan, setApplyingPlan] = useState(false);

  const [patternDays, setPatternDays] = useState<14 | 30 | 60>(30);
  const [patternReport, setPatternReport] = useState<AiPatternReport | null>(null);
  const [loadingPatterns, setLoadingPatterns] = useState(false);

  // Sync form fields cleanly when selectedDate or loaded server payload changes (React 19 pattern)
  const serverSyncKey = `${selectedDate}:${data?.dailyLog?.updatedAt ?? 'none'}:${data?.cycleSettings?.avgCycleLength ?? 28}:${data?.cycleSettings?.avgPeriodLength ?? 5}:${data?.cycleSettings?.consentAcceptedAt ?? ''}`;
  const [lastSyncKey, setLastSyncKey] = useState<string>('');
  if (data && serverSyncKey !== lastSyncKey) {
    setLastSyncKey(serverSyncKey);
    const log = data.dailyLog;
    if (log?.sleepMinutes != null) {
      setSleepHours(String(Math.floor(log.sleepMinutes / 60)));
      setSleepMins(String(log.sleepMinutes % 60));
    } else {
      setSleepHours('');
      setSleepMins('0');
    }
    setBedtime(log?.bedtime || '');
    setWakeTime(log?.wakeTime || '');
    setSleepScore(log?.sleepScore != null ? String(log.sleepScore) : '');
    setSelectedWeather(log?.weather ?? null);
    setMoodReflection(log?.moodReflection ?? '');
    setEditingMoodNote(false);
    setAvgCycleLength(data.cycleSettings.avgCycleLength);
    setAvgPeriodLength(data.cycleSettings.avgPeriodLength);
    setConsentChecked(Boolean(data.cycleSettings.consentAcceptedAt));
    if (data.latestDayPlan) setDayPlan(data.latestDayPlan);
    if (data.latestPatternReport) setPatternReport(data.latestPatternReport);
  }

  const handleSelectEnergy = async (level: EnergyLevel) => {
    try {
      await saveDailyEnergyLog(selectedDate, { energyLevel: level });
      await onRefresh();
      showToast?.('Energy check-in saved.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save energy check-in.');
    }
  };

  const handleSaveSleep = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = Math.max(0, Math.min(23, Number(sleepHours) || 0));
    const m = Math.max(0, Math.min(59, Number(sleepMins) || 0));
    const totalMinutes = h * 60 + m;
    if (totalMinutes <= 0) {
      showToast?.('Enter your sleep hours first.');
      return;
    }

    setSavingSleep(true);
    try {
      await saveDailyEnergyLog(selectedDate, {
        sleepMinutes: totalMinutes,
        bedtime: bedtime || null,
        wakeTime: wakeTime || null,
        sleepScore: sleepScore ? Math.max(0, Math.min(100, Number(sleepScore))) : null,
        source: 'manual',
      });
      await onRefresh();
      showToast?.(`Saved ${formatSleepDuration(totalMinutes)} of sleep.`);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save sleep log.');
    } finally {
      setSavingSleep(false);
    }
  };

  const handleScreenshotSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScreenshotError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScreenshotError('Please pick a JPEG, PNG, or WebP screenshot from Huawei Health.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setScreenshotError('Please choose a screenshot smaller than 3 MB.');
      return;
    }

    setExtractingScreenshot(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected image.'));
        reader.readAsDataURL(file);
      });

      const res = await importHuaweiHealthScreenshot(base64);
      setHuaweiProposal(res.proposal);
    } catch (err) {
      setScreenshotError(
        err instanceof Error ? err.message : 'Could not read sleep data from that screenshot.'
      );
    } finally {
      setExtractingScreenshot(false);
    }
  };

  const handleConfirmHuaweiProposal = async () => {
    if (!huaweiProposal) return;
    setSavingSleep(true);
    try {
      await saveDailyEnergyLog(selectedDate, {
        sleepMinutes: huaweiProposal.sleepMinutes,
        bedtime: huaweiProposal.bedtime,
        wakeTime: huaweiProposal.wakeTime,
        sleepScore: huaweiProposal.sleepScore,
        sleepStages: huaweiProposal.sleepStages,
        source: 'huawei_screenshot',
      });
      setHuaweiProposal(null);
      await onRefresh();
      showToast?.(`Huawei Health sleep saved to ${friendlyDate(selectedDate)}.`);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save imported sleep.');
    } finally {
      setSavingSleep(false);
    }
  };

  const handleToggleCycleTracking = async (enable: boolean) => {
    setSavingCycleSettings(true);
    try {
      await updateCycleSettings({
        trackingEnabled: enable,
        avgCycleLength,
        avgPeriodLength,
        consentAccepted: enable ? consentChecked : undefined,
      });
      await onRefresh();
      showToast?.(enable ? 'Cycle tracking turned on.' : 'Cycle tracking paused.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not update cycle settings.');
    } finally {
      setSavingCycleSettings(false);
    }
  };

  const handleSaveCycleLengths = async () => {
    setSavingCycleSettings(true);
    try {
      await updateCycleSettings({
        trackingEnabled: Boolean(data?.cycleSettings.trackingEnabled),
        avgCycleLength,
        avgPeriodLength,
      });
      await onRefresh();
      showToast?.('Cycle length preferences saved.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save cycle lengths.');
    } finally {
      setSavingCycleSettings(false);
    }
  };

  const handleAddCycleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodStart) return;
    setSavingCycleLog(true);
    try {
      await saveCycleLog({
        periodStartDate: periodStart,
        periodEndDate: periodEnd || null,
        notes: periodNotes.trim() || undefined,
      });
      setPeriodEnd('');
      setPeriodNotes('');
      await onRefresh();
      showToast?.('Period log saved.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save period log.');
    } finally {
      setSavingCycleLog(false);
    }
  };

  const handleDeleteCycleLog = async (id: string) => {
    try {
      await deleteCycleLog(id);
      await onRefresh();
      showToast?.('Period log removed.');
    } catch {
      showToast?.('Could not remove period log.');
    }
  };

  const handleSaveMoodWeather = async () => {
    setSavingMood(true);
    try {
      await saveDailyEnergyLog(selectedDate, {
        weather: selectedWeather,
        moodReflection: moodReflection.trim(),
      });
      setMoodNoteJustSaved(true);
      await onRefresh();
      setEditingMoodNote(false);
      showToast?.(
        moodReflection.trim() ? 'Saved. It is listed under Your notes.' : 'Weather and note saved.'
      );
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not save weather & note.');
    } finally {
      setSavingMood(false);
    }
  };

  const handleGenerateDayPlan = async () => {
    setLoadingDayPlan(true);
    try {
      const plan = await generateEnergyDayPlan({
        date: selectedDate,
        discreteMode,
        demoTasks: plannerTasks,
        fallbackDailyLog: data?.dailyLog ?? null,
        fallbackCyclePhase: data?.cycleStatus?.phase ?? null,
        fallbackCycleDay: data?.cycleStatus?.cycleDay ?? null,
      });
      setDayPlan(plan);
      showToast?.('Gentle day plan ready — review before applying.');
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not draft day plan.');
    } finally {
      setLoadingDayPlan(false);
    }
  };

  const handleApplyPlan = async () => {
    if (!dayPlan) return;
    setApplyingPlan(true);
    try {
      await onApplyDayPlanToPlanner(dayPlan);
      showToast?.('Applied gentle Top 3 & time blocks to Planner → Today!');
    } finally {
      setApplyingPlan(false);
    }
  };

  const handleGeneratePatterns = async () => {
    setLoadingPatterns(true);
    try {
      const report = await generateEnergyPatternReport(patternDays, data?.recentLogs);
      setPatternReport(report);
    } catch (err) {
      showToast?.(err instanceof Error ? err.message : 'Could not build pattern report.');
    } finally {
      setLoadingPatterns(false);
    }
  };

  const savedMoodLog =
    data?.dailyLog && (data.dailyLog.weather || data.dailyLog.moodReflection)
      ? data.dailyLog
      : null;
  const startEditingMoodNote = () => {
    setMoodNoteJustSaved(false);
    setEditingMoodNote(true);
  };
  const cancelEditingMoodNote = () => {
    setSelectedWeather(savedMoodLog?.weather ?? null);
    setMoodReflection(savedMoodLog?.moodReflection ?? '');
    setMoodNoteJustSaved(true);
    setEditingMoodNote(false);
  };

  const activeEnergy = data?.dailyLog?.energyLevel ?? null;
  const sleepLine = [...(data?.recentLogs ?? [])]
    .filter((l) => l.sleepMinutes)
    .sort((a, b) => (a.logDate < b.logDate ? -1 : 1))
    .map((l) => ({
      label: new Date(`${l.logDate}T00:00:00`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
      value: Math.round(((l.sleepMinutes ?? 0) / 60) * 10) / 10,
    }));
  const sleepQuality = data?.sleepQuality;
  const cycleSettings = data?.cycleSettings;
  const cycleStatus = data?.cycleStatus;

  return (
    <SpacePage
      title="Energy & Cycle"
      icon="bolt"
      activeTab={activeSubTab}
      onTabChange={(v) => onSubTabChange(v as EnergyCycleSubTab)}
      tabsLabel="Energy & Cycle sections"
      panelId={ENERGY_CYCLE_PANEL_ID}
      tabs={[
        { value: 'dashboard', label: 'Dashboard' },
        { value: 'mood-patterns', label: 'Mood & Patterns' },
        { value: 'trackers', label: 'Trackers' },
      ]}
      notice={
        <p className="flex items-center gap-2 text-[13px] text-[var(--c-muted)]">
          <Info
            className="h-[18px] w-[18px] shrink-0 text-[var(--c-secondary-ink)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          {/* Phones get the short form; it keeps every required part (ADR-020, ADR-061). */}
          <span className="sm:hidden">Not medical advice, diagnosis, or contraception.</span>
          <span className="hidden sm:inline">{CYCLE_NON_MEDICAL_DISCLAIMER}</span>
        </p>
      }
    >
      {activeSubTab === 'trackers' ? (
        <TrackersView />
      ) : activeSubTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* Row 1: Energy Scrubber + Sleep & Huawei Import */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Energy Scrubber & Gentle Capacity */}
            <StitchCard className="lg:col-span-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">
                    {friendlyDate(selectedDate)}
                  </p>
                  <h2 className="font-display text-[21px] text-[var(--c-tertiary)] mt-0.5">
                    Energy battery
                  </h2>
                </div>
                <div className="text-right">
                  <span className="text-[13px] font-semibold text-[var(--c-muted)] block">
                    Focus budget
                  </span>
                  <span className="text-xl font-semibold tabular-numbers text-[var(--c-secondary-ink)]">
                    {formatSleepDuration(data?.recommendedCapacityMinutes ?? 180)}
                  </span>
                </div>
              </div>

              {/* Centres the battery in the height the Sleep card sets, so no empty gap sits under it. */}
              <div className="flex flex-1 flex-col lg:pt-4">
                <EnergyBattery
                  value={activeEnergy}
                  onChange={(lvl) => void handleSelectEnergy(lvl)}
                />
              </div>
            </StitchCard>

            {/* Sleep Log + Color-Coded Guide + Huawei Health Screenshot Import */}
            <StitchCard className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ClayMedallion icon="moon" size={44} />
                  <div>
                    <h2 className="font-display text-[21px] text-[var(--c-tertiary)]">Sleep</h2>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Enter hours manually, upload a Huawei sleep screenshot, or import your Huawei
                      data export (ZIP)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleScreenshotSelected(e)}
                    className="hidden"
                  />
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept=".zip,.json,application/zip,application/json"
                    multiple
                    onChange={(e) => void handleJsonExportSelected(e)}
                    className="hidden"
                  />
                  <StitchButton
                    variant="outlined"
                    size="sm"
                    disabled={extractingScreenshot || importingJson}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {extractingScreenshot ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Reading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 shrink-0" />
                        <span>Huawei screenshot</span>
                      </>
                    )}
                  </StitchButton>
                  <StitchButton
                    variant="outlined"
                    size="sm"
                    disabled={importingJson || extractingScreenshot}
                    onClick={() => jsonInputRef.current?.click()}
                  >
                    {importingJson ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {exportProgress && exportProgress.total > 0
                            ? `Reading ${exportProgress.done}/${exportProgress.total}...`
                            : 'Importing...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <FileJson className="w-4 h-4 shrink-0" />
                        <span>Huawei export</span>
                      </>
                    )}
                  </StitchButton>
                </div>
              </div>

              {pendingExportFiles && (
                <form
                  onSubmit={(e) => void handleSubmitExportPassword(e)}
                  className="rounded-[16px] bg-[var(--c-card-pure)] border border-[var(--c-border-strong)] p-3.5 space-y-2.5"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                      Enter your Huawei export password
                    </p>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      It's the password you set when you requested your data. The ZIP is opened on
                      this device and only a small daily summary of steps, sleep, and workouts is
                      uploaded.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor="huawei-export-password">
                      Huawei export password
                    </label>
                    <input
                      id="huawei-export-password"
                      type="password"
                      autoComplete="off"
                      value={exportPassword}
                      onChange={(e) => setExportPassword(e.target.value)}
                      disabled={importingJson}
                      className="h-9 flex-1 min-w-[160px] rounded-[11px] border border-[var(--c-border-strong)] bg-[var(--c-card)] px-3 text-sm font-semibold text-[var(--c-tertiary)]"
                      autoFocus
                    />
                    <StitchButton
                      type="submit"
                      size="sm"
                      disabled={importingJson || !exportPassword}
                    >
                      {importingJson ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Import'}
                    </StitchButton>
                    <StitchButton
                      variant="ghost"
                      size="sm"
                      disabled={importingJson}
                      onClick={() => {
                        setPendingExportFiles(null);
                        setExportPassword('');
                        setScreenshotError(null);
                      }}
                    >
                      Cancel
                    </StitchButton>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-4 items-center">
                <SleepDial
                  bedtime={bedtime}
                  wakeTime={wakeTime}
                  minutes={
                    sleepHours !== '' ? Number(sleepHours) * 60 + Number(sleepMins || 0) : null
                  }
                />
                <div className="space-y-3 min-w-0">
                  {/* Color-Coded Sleep Quality Banner */}
                  <div
                    className={cn(
                      'rounded-[16px] p-3.5 border flex flex-wrap items-center justify-between gap-2',
                      sleepQuality?.tone === 'alert'
                        ? 'bg-[var(--c-alert-soft)] border-[var(--c-alert)]/30'
                        : sleepQuality?.tone === 'secondary'
                          ? 'bg-[var(--c-secondary-soft)] border-[var(--c-secondary)]/30'
                          : 'bg-[var(--c-card-pure)] border-[var(--c-border)]'
                    )}
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                        {sleepQuality?.label || 'No sleep logged yet'}
                      </p>
                      <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                        {sleepQuality?.shortHint ||
                          'Log your hours to unlock color-coded recovery pacing.'}
                      </p>
                    </div>
                    <span className="text-lg font-semibold tabular-numbers text-[var(--c-tertiary)]">
                      {sleepQuality?.hoursFormatted || '—'}
                    </span>
                  </div>
                  {data?.dailyLog?.source === 'huawei_api' &&
                    data.dailyLog.sleepMinutes != null &&
                    !data.dailyLog.bedtime && (
                      <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                        From your watch sync, which may include naps. For the exact night sleep, add
                        this day&rsquo;s Huawei screenshot or your Huawei export.
                      </p>
                    )}
                </div>
              </div>

              {screenshotError && (
                <div className="rounded-[12px] bg-[var(--c-alert-soft)] border border-[var(--c-alert)]/30 px-3 py-2 text-[13px] font-semibold text-[var(--c-alert)] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{screenshotError}</span>
                </div>
              )}

              {/* Huawei Vision Extraction Confirmation Card */}
              {huaweiProposal && (
                <div className="rounded-[16px] bg-[var(--c-primary-soft)] border border-[var(--c-primary-btn)] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">
                        Huawei Health preview, confirm before saving
                      </p>
                      <p className="text-sm font-semibold text-[var(--c-tertiary)] mt-1">
                        {formatSleepDuration(huaweiProposal.sleepMinutes)}
                        {huaweiProposal.sleepScore != null
                          ? `, Sleep Score ${huaweiProposal.sleepScore}`
                          : ''}
                      </p>
                      <p className="text-[13px] font-semibold text-[var(--c-muted)] mt-0.5">
                        {huaweiProposal.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[13px] font-semibold text-[var(--c-tertiary)]">
                    {huaweiProposal.bedtime && (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--c-card-pure)]">
                        Bedtime {huaweiProposal.bedtime}
                      </span>
                    )}
                    {huaweiProposal.wakeTime && (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--c-card-pure)]">
                        Wake {huaweiProposal.wakeTime}
                      </span>
                    )}
                    {huaweiProposal.sleepStages?.deepMin != null && (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--c-card-pure)]">
                        Deep {huaweiProposal.sleepStages.deepMin}m
                      </span>
                    )}
                    {huaweiProposal.sleepStages?.remMin != null && (
                      <span className="px-2.5 py-1 rounded-full bg-[var(--c-card-pure)]">
                        REM {huaweiProposal.sleepStages.remMin}m
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StitchButton size="sm" onClick={() => void handleConfirmHuaweiProposal()}>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm &amp; Save to {friendlyDate(selectedDate, 'short')}</span>
                    </StitchButton>
                    <StitchButton
                      size="sm"
                      variant="outlined"
                      onClick={() => setHuaweiProposal(null)}
                    >
                      Discard
                    </StitchButton>
                  </div>
                </div>
              )}

              {/* Manual Sleep Form */}
              <form onSubmit={handleSaveSleep} className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                  <label className="space-y-1 min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--c-muted)]">Hours</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={sleepHours}
                      onChange={(e) => setSleepHours(e.target.value)}
                      placeholder="7"
                      className="w-full chest-input px-3 py-2 text-[13px] tabular-numbers"
                    />
                  </label>
                  <label className="space-y-1 min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--c-muted)]">Minutes</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={sleepMins}
                      onChange={(e) => setSleepMins(e.target.value)}
                      placeholder="30"
                      className="w-full chest-input px-3 py-2 text-[13px] tabular-numbers"
                    />
                  </label>
                  <label className="space-y-1 min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--c-muted)]">Bedtime</span>
                    <input
                      type="time"
                      value={bedtime}
                      onChange={(e) => {
                        setBedtime(e.target.value);
                        fillSleepFromTimes(e.target.value, wakeTime);
                      }}
                      className="w-full min-w-[120px] chest-input px-2.5 py-2 text-[13px] tabular-numbers"
                    />
                  </label>
                  <label className="space-y-1 min-w-0">
                    <span className="text-[13px] font-semibold text-[var(--c-muted)]">Wake-up</span>
                    <input
                      type="time"
                      value={wakeTime}
                      onChange={(e) => {
                        setWakeTime(e.target.value);
                        fillSleepFromTimes(bedtime, e.target.value);
                      }}
                      className="w-full min-w-[120px] chest-input px-2.5 py-2 text-[13px] tabular-numbers"
                    />
                  </label>
                </div>
                <div className="flex justify-end">
                  <StitchButton
                    type="submit"
                    size="sm"
                    disabled={savingSleep}
                    className="w-full sm:w-auto"
                  >
                    {savingSleep ? 'Saving…' : 'Save sleep'}
                  </StitchButton>
                </div>
              </form>

              <p className="text-[13px] font-semibold text-[var(--c-muted)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--c-secondary-ink)] shrink-0" />
                <span>
                  Screenshots are read strictly in memory and discarded immediately — never stored.
                  Get the export ZIP from Huawei Health → Me → Profile Picture → Privacy Center →
                  Request Your Data → Health; it's opened on this device and only a daily summary is
                  uploaded.
                </span>
              </p>
            </StitchCard>
          </div>

          {/* One switch on phones; all three cards on wider screens (ADR-086) */}
          <div className="space-y-3 sm:space-y-6">
            <StitchSegmented<'stats' | 'streak' | 'movement'>
              ariaLabel="Body stats"
              className="grid w-full grid-cols-3 sm:hidden"
              value={bodyView}
              onValueChange={setBodyView}
              options={[
                { value: 'stats', label: 'Stats' },
                { value: 'streak', label: 'Streak' },
                { value: 'movement', label: 'Movement' },
              ]}
            />
            {data && (
              <div className={cn(bodyView !== 'stats' && 'max-sm:hidden')}>
                <YourStatsCard
                  logs={data.recentLogs ?? []}
                  endDate={selectedDate}
                  stepGoal={data.fitness?.settings.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL}
                />
              </div>
            )}
            {/* Walking streak (ADR-027) */}
            {data && (
              <div className={cn(bodyView !== 'streak' && 'max-sm:hidden')}>
                <FitnessStreakCard
                  fitness={data.fitness ?? null}
                  onChanged={onRefresh}
                  showToast={showToast}
                />
              </div>
            )}
            {/* Today's movement from Huawei Health (ADR-047) */}
            <div className={cn('empty:hidden', bodyView !== 'movement' && 'max-sm:hidden')}>
              <MovementCard date={selectedDate} refreshKey={data} />
              <p className="hidden py-6 text-center text-[13px] font-semibold text-[var(--c-muted)] max-sm:only:block">
                No movement from your watch for this day yet.
              </p>
            </div>
          </div>

          {/* Row 1b: Plan my day (Energy Day Coach right on Dashboard!) */}
          <StitchCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ClayMedallion icon="bulb" size={44} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-[19px] sm:text-[21px] text-[var(--c-tertiary)]">
                      Plan my day
                    </h2>
                    {dayPlan && (
                      <span className="text-[13px] font-semibold px-2 py-0.5 rounded-full bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)]">
                        {dayPlan.source === 'deterministic' ? 'Smart pacing' : 'AI coach'}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                    Turns today’s sleep, energy level, and open tasks into a calm, realistic
                    schedule
                  </p>
                </div>
              </div>
              <StitchButton
                size="sm"
                disabled={loadingDayPlan}
                onClick={() => void handleGenerateDayPlan()}
              >
                {loadingDayPlan ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Planning...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{dayPlan ? 'Refresh Plan' : 'Plan my day'}</span>
                  </>
                )}
              </StitchButton>
            </div>

            {dayPlan ? (
              <div className="space-y-3.5">
                <div className="rounded-[16px] bg-[var(--c-primary-soft)] border border-[var(--c-border-strong)] p-3.5 space-y-1">
                  <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">
                    {dayPlan.energyContext},{' '}
                    {formatSleepDuration(dayPlan.recommendedCapacityMinutes)} focus budget
                  </p>
                  <p className="text-[13px] font-semibold text-[var(--c-tertiary)] leading-relaxed">
                    {dayPlan.summary}
                  </p>
                  <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                    Gentle habit cue: {dayPlan.gentleHabitFocus}
                  </p>
                </div>

                {dayPlan.suggestedBlocks.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {dayPlan.suggestedBlocks.map((b, idx) => (
                      <div
                        key={`dash-block-${b.title}-${idx}`}
                        className="rounded-[12px] bg-[var(--c-card-pure)] border border-[var(--c-border)] px-3 py-2 flex items-center justify-between gap-2 text-[13px]"
                      >
                        <span className="font-semibold text-[var(--c-tertiary)] truncate">
                          {b.title}
                        </span>
                        <span className="text-[13px] font-medium text-[var(--c-muted)] tabular-numbers shrink-0">
                          {formatMinuteOfDay(b.startMinute)} – {formatMinuteOfDay(b.endMinute)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <StitchButton
                    size="sm"
                    disabled={applyingPlan}
                    onClick={() => void handleApplyPlan()}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{applyingPlan ? 'Applying...' : 'Apply to Planner → Today'}</span>
                  </StitchButton>
                  <button
                    type="button"
                    onClick={() => onSubTabChange('mood-patterns')}
                    className="text-[13px] font-semibold text-[var(--c-primary-ink)] hover:underline cursor-pointer px-2"
                  >
                    View 14–60 day patterns →
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[13px] font-semibold text-[var(--c-muted)] leading-relaxed">
                Tap <strong>Plan my day</strong> to get a tailored focus budget, gentle time blocks,
                and task pacing based on your sleep and energy today — nothing changes in your
                Planner until you click Apply.
              </p>
            )}
          </StitchCard>

          {/* Row 2: Opt-In Menstrual Cycle Tracking (RA 10173 SPI) */}
          <PhoneFold label="Cycle" kind="more">
            <StitchCard className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ClayMedallion icon="flower" size={44} />
                  <div>
                    <h2 className="font-display text-[21px] text-[var(--c-tertiary)]">Cycle</h2>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Optional. Notes are encrypted, and Discrete Mode hides the phase on Overview.
                    </p>
                  </div>
                </div>

                {cycleSettings?.trackingEnabled && (
                  <StitchButton
                    variant="outlined"
                    size="sm"
                    disabled={savingCycleSettings}
                    onClick={() => void handleToggleCycleTracking(false)}
                  >
                    Pause Cycle Tracking
                  </StitchButton>
                )}
              </div>

              {!cycleSettings?.trackingEnabled ? (
                /* Opt-in Consent Gate (RA 10173 SPI) */
                <div className="rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border-strong)] p-5 space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold text-[var(--c-tertiary)]">
                      Turn on private cycle phase pacing?
                    </p>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)] leading-relaxed">
                      Chestlist can estimate your Menstrual, Follicular, Ovulatory, and Luteal
                      phases so your daily focus budget stays kind on lower-energy days. Cycle logs
                      stay strictly tied to your account, optional notes are encrypted, and you can
                      pause or delete logs anytime.
                    </p>
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[var(--c-primary-btn)]"
                    />
                    <span className="text-[13px] font-semibold text-[var(--c-tertiary)] leading-relaxed">
                      I understand this is a personal wellness and planning tool (not medical
                      advice) and I consent to storing my cycle dates privately in Chestlist.
                    </span>
                  </label>

                  <StitchButton
                    disabled={!consentChecked || savingCycleSettings}
                    onClick={() => void handleToggleCycleTracking(true)}
                  >
                    {savingCycleSettings ? 'Enabling...' : 'Turn on cycle tracking'}
                  </StitchButton>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Status + Log Period + Settings */}
                  <div className="lg:col-span-6 space-y-4">
                    {/* Phase Summary Banner */}
                    <div className="rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border-strong)] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[13px] font-semibold text-[var(--c-muted)]">
                            Current estimate
                          </span>
                          <h3 className="font-display text-[24px] leading-snug text-[var(--c-tertiary)]">
                            {cycleStatus?.phase
                              ? discreteMode
                                ? cycleStatus.discreteLabel
                                : `${cycleStatus.phase}, Day ${cycleStatus.cycleDay}`
                              : 'Ready for your first log'}
                          </h3>
                        </div>
                        {cycleStatus?.nextPeriodDate && (
                          <div className="text-right">
                            <span className="text-[13px] font-semibold text-[var(--c-muted)] block">
                              Next predicted
                            </span>
                            <span className="text-[13px] font-semibold text-[var(--c-primary-ink)] tabular-numbers">
                              {friendlyDate(cycleStatus.nextPeriodDate, 'short')}
                              {cycleStatus.daysUntilNextPeriod != null
                                ? ` (${cycleStatus.daysUntilNextPeriod}d)`
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>
                      <p className="text-[13px] font-semibold text-[var(--c-muted)] leading-relaxed">
                        {cycleStatus?.phaseCue}
                      </p>
                    </div>

                    {/* Log a Period Start/End */}
                    <form
                      onSubmit={handleAddCycleLog}
                      className="rounded-[18px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-4 space-y-3"
                    >
                      <p className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                        Log Period Dates
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="space-y-1">
                          <span className="text-[13px] font-medium text-[var(--c-muted)]">
                            Start date
                          </span>
                          <input
                            id="cycle-period-start"
                            type="date"
                            required
                            value={periodStart}
                            onChange={(e) => setPeriodStart(e.target.value)}
                            className="w-full chest-input px-3 py-2 text-[13px]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[13px] font-medium text-[var(--c-muted)]">
                            End date (optional)
                          </span>
                          <input
                            type="date"
                            value={periodEnd}
                            onChange={(e) => setPeriodEnd(e.target.value)}
                            className="w-full chest-input px-3 py-2 text-[13px]"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1">
                        <span className="text-[13px] font-medium text-[var(--c-muted)]">
                          Private note (optional, encrypted)
                        </span>
                        <input
                          type="text"
                          value={periodNotes}
                          onChange={(e) => setPeriodNotes(e.target.value)}
                          placeholder="e.g., Mild fatigue — stayed hydrated"
                          maxLength={500}
                          className="w-full chest-input px-3 py-2 text-[13px]"
                        />
                      </label>
                      <StitchButton type="submit" size="sm" disabled={savingCycleLog}>
                        {savingCycleLog ? 'Saving…' : 'Save Period Log'}
                      </StitchButton>
                    </form>

                    {/* Cycle & Period Length Tuning */}
                    <div className="rounded-[16px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-3.5 flex flex-wrap items-end gap-3">
                      <label className="space-y-1 flex-1 min-w-[110px]">
                        <span className="text-[13px] font-medium text-[var(--c-muted)]">
                          Avg cycle (20–45d)
                        </span>
                        <input
                          type="number"
                          min={20}
                          max={45}
                          value={avgCycleLength}
                          onChange={(e) => setAvgCycleLength(Number(e.target.value))}
                          className="w-full chest-input px-3 py-1.5 text-[13px] tabular-numbers"
                        />
                      </label>
                      <label className="space-y-1 flex-1 min-w-[110px]">
                        <span className="text-[13px] font-medium text-[var(--c-muted)]">
                          Avg period (2–10d)
                        </span>
                        <input
                          type="number"
                          min={2}
                          max={10}
                          value={avgPeriodLength}
                          onChange={(e) => setAvgPeriodLength(Number(e.target.value))}
                          className="w-full chest-input px-3 py-1.5 text-[13px] tabular-numbers"
                        />
                      </label>
                      <StitchButton
                        size="sm"
                        variant="outlined"
                        disabled={savingCycleSettings}
                        onClick={() => void handleSaveCycleLengths()}
                      >
                        Update
                      </StitchButton>
                    </div>
                  </div>

                  {/* Right: Monthly Phase Calendar + Recent Logs */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="rounded-[18px] sk-card p-4">
                      <CycleCalendar
                        today={selectedDate}
                        settings={cycleSettings}
                        logs={data?.cycleLogs ?? []}
                        discreteMode={discreteMode}
                        onPeriodStarted={(date) => {
                          setPeriodStart(date);
                          setPeriodEnd('');
                          document.getElementById('cycle-period-start')?.focus();
                        }}
                      />
                    </div>

                    {/* Logged Periods History */}
                    {(data?.cycleLogs ?? []).length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                          Saved period logs
                        </p>
                        {(data?.cycleLogs ?? []).slice(0, 5).map((log) => (
                          <div
                            key={log.id}
                            className="rounded-[12px] bg-[var(--c-card-pure)] border border-[var(--c-border)] px-3 py-2 flex items-center justify-between gap-2 text-[13px]"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--c-tertiary)] tabular-numbers">
                                {friendlyDate(log.periodStartDate, 'short')}
                                {log.periodEndDate
                                  ? ` to ${friendlyDate(log.periodEndDate, 'short')}`
                                  : ''}
                              </p>
                              {log.source === 'huawei_api' && (
                                <p className="text-[13px] font-medium text-[var(--c-muted)]">
                                  From Huawei Health
                                </p>
                              )}
                              {log.notes && (
                                <p className="text-[13px] font-semibold text-[var(--c-muted)] truncate">
                                  {log.notes}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCycleLog(log.id)}
                              aria-label={`Delete the log from ${friendlyDate(log.periodStartDate)}`}
                              className="inline-flex items-center justify-center p-1.5 rounded-[8px] text-[var(--c-muted)] hover:text-[var(--c-alert)] hover:bg-[var(--c-alert-soft)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </StitchCard>
          </PhoneFold>

          {/* Row 5: Tier 3 Direct Huawei Health Kit Cloud OAuth (ADR-018, ADR-020) */}
          <PhoneFold
            label={
              huaweiCloudStatus?.status === 'reconnect_required'
                ? 'Watch and Huawei sync: reconnect needed'
                : 'Watch and Huawei sync'
            }
            kind="more"
          >
            <div className="space-y-6">
              {/* Watch data through Intervals.icu (ADR-069) */}
              <IntervalsSyncCard onSynced={onRefresh} showToast={showToast} />
              <StitchCard className="space-y-4">
                <button
                  type="button"
                  onClick={() => void handleToggleHuaweiCloud()}
                  aria-expanded={huaweiCloudOpen}
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ClayMedallion icon="cloud" size={44} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-[19px] text-[var(--c-tertiary)]">
                          Huawei Health sync
                        </h2>
                        <span
                          className={cn(
                            'text-[13px] font-semibold px-2 py-0.5 rounded-full',
                            huaweiCloudStatus?.status === 'connected'
                              ? 'bg-[var(--c-secondary-soft)] text-[var(--c-secondary-ink)]'
                              : huaweiCloudStatus?.status === 'reconnect_required'
                                ? 'bg-[var(--c-alert-soft)] text-[var(--c-alert)]'
                                : 'bg-[var(--c-primary-soft)] text-[var(--c-primary-ink)]'
                          )}
                        >
                          {huaweiCloudStatus?.status === 'connected'
                            ? 'Connected'
                            : huaweiCloudStatus?.status === 'reconnect_required'
                              ? 'Reconnect needed'
                              : 'Not connected'}
                        </span>
                      </div>
                      <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                        Once connected, steps, distance, calories, active time, goals and workouts
                        sync each time you open Chestlist, starting from the day you connect. Sleep,
                        resting heart rate and stress come from your Huawei export, and period dates
                        from your cycle log.
                      </p>
                    </div>
                  </div>
                  {huaweiCloudOpen ? (
                    <ChevronUp className="w-5 h-5 text-[var(--c-muted)] shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-[var(--c-muted)] shrink-0" />
                  )}
                </button>

                {huaweiCloudOpen && (
                  <div className="pt-3 border-t border-[var(--c-border)] space-y-4">
                    {huaweiCloudError && (
                      <div className="rounded-[12px] bg-[var(--c-alert-soft)] border border-[var(--c-alert)]/30 px-3.5 py-2.5 text-[13px] font-semibold text-[var(--c-alert)] flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{huaweiCloudError}</span>
                      </div>
                    )}

                    <div className="rounded-[16px] bg-[var(--c-card-pure)] border border-[var(--c-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                          {huaweiCloudStatus?.status === 'connected'
                            ? 'Huawei Health is connected'
                            : huaweiCloudStatus?.status === 'reconnect_required'
                              ? 'Session expired — reconnect your Huawei account'
                              : 'Not connected yet'}
                        </p>
                        <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                          {huaweiCloudStatus?.lastSyncedAt
                            ? `Last synced: ${new Date(huaweiCloudStatus.lastSyncedAt).toLocaleString()}`
                            : 'Read-only access. Your Huawei sign-in is encrypted, and you can disconnect anytime.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {huaweiCloudStatus?.status === 'connected' ? (
                          <>
                            <StitchButton
                              type="button"
                              size="sm"
                              disabled={huaweiCloudSyncing || huaweiCloudLoading}
                              onClick={() => void handleSyncHuaweiCloud()}
                            >
                              <RefreshCw
                                className={cn('w-3.5 h-3.5', huaweiCloudSyncing && 'animate-spin')}
                              />
                              <span>{huaweiCloudSyncing ? 'Syncing...' : 'Sync now'}</span>
                            </StitchButton>
                            <StitchButton
                              type="button"
                              size="sm"
                              variant="outlined"
                              disabled={huaweiCloudLoading || huaweiCloudSyncing}
                              onClick={() => void handleDisconnectHuaweiCloud()}
                            >
                              <Unlink className="w-3.5 h-3.5" />
                              <span>Disconnect</span>
                            </StitchButton>
                          </>
                        ) : (
                          <StitchButton
                            type="button"
                            size="sm"
                            disabled={huaweiCloudLoading}
                            onClick={() => void handleConnectHuaweiCloud()}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>
                              {huaweiCloudLoading
                                ? 'Connecting...'
                                : huaweiCloudStatus?.status === 'reconnect_required'
                                  ? 'Reconnect Huawei Health'
                                  : 'Connect Huawei Health'}
                            </span>
                          </StitchButton>
                        )}
                      </div>
                    </div>

                    {/* Other ways in, while cloud sync is unavailable */}
                    <div className="rounded-[16px] bg-[var(--c-soft)]/60 border border-[var(--c-border)] p-4 space-y-2">
                      <p className="text-[13px] font-semibold text-[var(--c-tertiary)]">
                        Other ways to bring in Huawei data
                      </p>
                      <ul className="list-disc list-inside text-[13px] font-semibold text-[var(--c-muted)] space-y-1 leading-relaxed">
                        <li>
                          <strong className="text-[var(--c-tertiary)]">Huawei screenshot</strong> at
                          the top of this page reads one night&rsquo;s sleep (duration, bedtime,
                          wake-up and stages).
                        </li>
                        <li>
                          <strong className="text-[var(--c-tertiary)]">Huawei export</strong>{' '}
                          imports your full history: in Huawei Health, tap Me › your profile picture
                          › Privacy center › Request your data › Health, then upload the ZIP Huawei
                          emails you.
                        </li>
                      </ul>
                    </div>
                  </div>
                )}
              </StitchCard>
            </div>
          </PhoneFold>
        </div>
      ) : (
        /* Mood & Patterns Sub-Tab */
        <div className="space-y-6">
          {/* Mood & Weather Check-in + One-Way Privacy Notice */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <StitchCard className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2.5">
                <ClayMedallion icon="cloud" size={44} />
                <div>
                  <h2 className="font-display text-[21px] text-[var(--c-tertiary)]">
                    Mood, weather and note
                  </h2>
                  <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                    Your mood here and in the night check-in is the same one.
                  </p>
                </div>
              </div>

              <MoodPicker
                date={selectedDate}
                loggedLabels={data?.todayCheckinMoods ?? []}
                onSaved={onRefresh}
                showToast={showToast}
              />

              {savedMoodLog && !editingMoodNote ? (
                <SavedMoodNote
                  log={savedMoodLog}
                  onEdit={startEditingMoodNote}
                  focusEdit={moodNoteJustSaved}
                  onEditBlur={() => setMoodNoteJustSaved(false)}
                />
              ) : (
                <>
                  <div className="space-y-2">
                    <span className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Weather outside
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {WEATHER_OPTIONS.map((w) => {
                        const active = selectedWeather === w;
                        return (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setSelectedWeather(w)}
                            aria-pressed={active}
                            className={cn(
                              'px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer',
                              active
                                ? 'bg-[var(--c-primary-btn)] text-[var(--c-on-primary)] border-transparent'
                                : 'bg-[var(--c-card-pure)] text-[var(--c-tertiary)] border-[var(--c-border)] hover:bg-[var(--c-soft)]'
                            )}
                          >
                            {w}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Short mood note
                    </span>
                    <textarea
                      rows={2}
                      autoFocus={editingMoodNote}
                      value={moodReflection}
                      onChange={(e) => setMoodReflection(e.target.value)}
                      placeholder="One calm line about how today feels..."
                      maxLength={600}
                      className="w-full chest-input px-3.5 py-2.5 text-[13px] resize-none"
                    />
                  </label>

                  <div className="flex gap-2">
                    <StitchButton
                      size="sm"
                      disabled={savingMood}
                      onClick={() => void handleSaveMoodWeather()}
                    >
                      {savingMood ? 'Saving…' : 'Save weather and note'}
                    </StitchButton>
                    {savedMoodLog && (
                      <StitchButton
                        variant="ghost"
                        size="sm"
                        disabled={savingMood}
                        onClick={cancelEditingMoodNote}
                      >
                        Cancel
                      </StitchButton>
                    )}
                  </div>
                </>
              )}
            </StitchCard>

            {/* 30-Day Mood & Weather Overview */}
            <StitchCard className="lg:col-span-5 space-y-4">
              <h2 className="font-display text-[19px] text-[var(--c-tertiary)]">
                Your moods this month
              </h2>
              <MoodMonth date={selectedDate} moodsByDate={data?.moodsByDate ?? {}} />
              <RecentMoodNotes logs={data?.recentLogs ?? []} />
            </StitchCard>
          </div>

          {/* Row 2: Gemini Energy Day Coach + 14-60 Day Pattern Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Energy Day Coach */}
            <StitchCard className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ClayMedallion icon="bulb" size={44} />
                  <div>
                    <h2 className="font-display text-[19px] text-[var(--c-tertiary)]">
                      Plan my day
                    </h2>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Fits your tasks to how much energy you have
                    </p>
                  </div>
                </div>
                <StitchButton
                  size="sm"
                  disabled={loadingDayPlan}
                  onClick={() => void handleGenerateDayPlan()}
                >
                  {loadingDayPlan ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Planning...</span>
                    </>
                  ) : (
                    <span>Plan my day</span>
                  )}
                </StitchButton>
              </div>

              {dayPlan ? (
                <div className="space-y-3.5">
                  <div className="rounded-[16px] bg-[var(--c-primary-soft)] border border-[var(--c-border-strong)] p-3.5 space-y-1">
                    <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">
                      {dayPlan.energyContext},{' '}
                      {formatSleepDuration(dayPlan.recommendedCapacityMinutes)} focus budget
                    </p>
                    <p className="text-[13px] font-semibold text-[var(--c-tertiary)] leading-relaxed">
                      {dayPlan.summary}
                    </p>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Gentle habit cue: {dayPlan.gentleHabitFocus}
                    </p>
                  </div>

                  {dayPlan.suggestedBlocks.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[13px] font-semibold text-[var(--c-muted)] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Suggested Gentle Blocks</span>
                      </p>
                      {dayPlan.suggestedBlocks.map((b, idx) => (
                        <div
                          key={`${b.title}-${idx}`}
                          className="rounded-[12px] bg-[var(--c-card-pure)] border border-[var(--c-border)] px-3 py-2 flex items-center justify-between text-[13px]"
                        >
                          <span className="font-semibold text-[var(--c-tertiary)] truncate">
                            {b.title}
                          </span>
                          <span className="text-[13px] font-medium text-[var(--c-muted)] tabular-numbers shrink-0">
                            {formatMinuteOfDay(b.startMinute)} – {formatMinuteOfDay(b.endMinute)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {dayPlan.suggestedDeferrals.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                        Okay to slide to a stronger day
                      </p>
                      {dayPlan.suggestedDeferrals.map((d) => (
                        <p
                          key={d.taskId}
                          className="text-[13px] font-semibold text-[var(--c-muted)]"
                        >
                          •{' '}
                          <span className="font-semibold text-[var(--c-tertiary)]">{d.title}</span>{' '}
                          → {friendlyDate(d.suggestedDate, 'short')} ({d.reason})
                        </p>
                      ))}
                    </div>
                  )}

                  <StitchButton
                    size="sm"
                    disabled={applyingPlan}
                    onClick={() => void handleApplyPlan()}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{applyingPlan ? 'Applying...' : 'Apply to Planner → Today'}</span>
                  </StitchButton>
                </div>
              ) : (
                <p className="text-[13px] font-semibold text-[var(--c-muted)] leading-relaxed">
                  Click <strong>Plan my day</strong> anytime to turn your sleep, energy level, and
                  open tasks into a calm, realistic schedule — nothing changes until you click
                  Apply.
                </p>
              )}
            </StitchCard>

            {/* 14–60 Day Personal Pattern Insights */}
            <StitchCard className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ClayMedallion icon="chart" size={44} />
                  <div>
                    <h2 className="font-display text-[19px] text-[var(--c-tertiary)]">
                      Your patterns
                    </h2>
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      How your sleep, moods and energy line up. Not medical advice.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {([14, 30, 60] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPatternDays(d)}
                      className={cn(
                        'px-2.5 py-1 rounded-[9px] text-[13px] font-semibold border cursor-pointer',
                        patternDays === d
                          ? 'bg-[var(--c-primary-btn)] text-[var(--c-on-primary)] border-transparent'
                          : 'bg-[var(--c-card-pure)] text-[var(--c-muted)] border-[var(--c-border)]'
                      )}
                    >
                      {d}d
                    </button>
                  ))}
                  <StitchButton
                    size="sm"
                    disabled={loadingPatterns}
                    onClick={() => void handleGeneratePatterns()}
                  >
                    {loadingPatterns ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Analyze'}
                  </StitchButton>
                </div>
              </div>

              {sleepLine.length >= 2 && (
                <div className="space-y-1">
                  <p className="text-[13px] font-medium text-[var(--c-muted)]">
                    Sleep, last 30 days, dashed line is 7 hours
                  </p>
                  <AnimatedLineChart
                    points={sleepLine}
                    pace={sleepLine.map((p) => ({ label: p.label, value: 7 }))}
                    format={(v) => `${v} h`}
                    label="Hours of sleep over the last 30 days"
                    height={160}
                    color="var(--c-water)"
                  />
                </div>
              )}

              {patternReport ? (
                <div className="space-y-3">
                  <p className="text-[13px] font-semibold text-[var(--c-tertiary)] leading-relaxed rounded-[14px] bg-[var(--c-secondary-soft)] p-3.5">
                    {patternReport.summary}
                  </p>
                  <div className="space-y-1.5">
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      What stood out
                    </p>
                    <ul className="space-y-1">
                      {patternReport.observations.map((obs, idx) => (
                        <li
                          key={idx}
                          className="text-[13px] font-semibold text-[var(--c-tertiary)]"
                        >
                          • {obs}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[13px] font-semibold text-[var(--c-muted)]">
                      Gentle ideas to try
                    </p>
                    <ul className="space-y-1">
                      {patternReport.gentleSuggestions.map((sug, idx) => (
                        <li key={idx} className="text-[13px] font-semibold text-[var(--c-muted)]">
                          • {sug}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="text-[13px] font-semibold text-[var(--c-muted)] leading-relaxed">
                  Pick a 14, 30, or 60-day window and tap <strong>Analyze</strong> to spot how your
                  sleep hours, weather, moods, and cycle rhythm line up with your strongest days.
                </p>
              )}
            </StitchCard>
          </div>
        </div>
      )}
    </SpacePage>
  );
};
