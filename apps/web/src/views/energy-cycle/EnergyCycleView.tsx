import React, { useRef, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Info,
  ChevronDown,
  RefreshCw,
  Link2,
  Unlink,
  FileJson,
} from 'lucide-react';
import {
  AnimatedLineChart,
  MoodSticker,
  Notebook,
  NotebookPage,
  NotebookSection,
  PhoneFold,
  StitchButton,
  StitchSegmented,
} from '../../components/ui';
import { EMOTIONS } from '@chestlist/domain/checkins';
import {
  WEATHER_OPTIONS,
  formatSleepDuration,
  sleepMinutesBetween,
  type DayPlanProposal,
} from '@chestlist/domain/energy';
import { CYCLE_NON_MEDICAL_DISCLAIMER } from '@chestlist/domain/cycle';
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
import { DayPlanSection } from './DayPlanSection';
import { MoodMonth } from './MoodPieces';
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
  onOpenCheckin?: () => void;
  showToast?: (message: string) => void;
}

const ENERGY_TABS = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'mood-patterns', label: 'Mood & Patterns' },
  { value: 'trackers', label: 'Trackers' },
];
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
  onOpenCheckin,
  showToast,
}) => {
  // Sleep form state synced from server payload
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
      const summary = await readHuaweiExportFiles(files, { password, onProgress: setExportProgress });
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
      await onRefresh();
      showToast?.('Weather & note saved.');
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

  const activeEnergy = data?.dailyLog?.energyLevel ?? null;
  const sleepLine = [...(data?.recentLogs ?? [])]
    .filter((l) => l.sleepMinutes)
    .sort((a, b) => (a.logDate < b.logDate ? -1 : 1))
    .map((l) => ({
      label: new Date(`${l.logDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      value: Math.round(((l.sleepMinutes ?? 0) / 60) * 10) / 10,
    }));
  const sleepQuality = data?.sleepQuality;
  const cycleSettings = data?.cycleSettings;
  const cycleStatus = data?.cycleStatus;

  return (
    <Notebook
      title="Energy & Cycle"
      tabs={ENERGY_TABS}
      activeTab={activeSubTab}
      onTabChange={(v) => onSubTabChange(v as EnergyCycleSubTab)}
      tabsLabel="Energy & Cycle sections"
      panelId={ENERGY_CYCLE_PANEL_ID}
      spread
      notice={
        <p className="mb-3 flex items-center gap-2 px-1.5 text-[12px] font-semibold text-[var(--c-tertiary)] sm:px-9">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          {/* Phones get the short form; it keeps every required part (ADR-020, ADR-061). */}
          <span className="sm:hidden">Not medical advice, diagnosis, or contraception.</span>
          <span className="hidden sm:inline">{CYCLE_NON_MEDICAL_DISCLAIMER}</span>
        </p>
      }
    >
      {activeSubTab === 'trackers' ? (
        <TrackersView />
      ) : activeSubTab === 'dashboard' ? (
        <>
        <NotebookPage>
          <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">{friendlyDate(selectedDate)}</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <h2 className="nb-title">Your energy today</h2>
            <p className="text-[13px] font-semibold text-[var(--c-muted)]">
              Focus budget{' '}
              <span className="font-display text-[22px] font-medium text-[var(--c-tertiary)]">
                {formatSleepDuration(data?.recommendedCapacityMinutes ?? 180)}
              </span>
            </p>
          </div>
          <div className="mt-5">
            <EnergyBattery value={activeEnergy} onChange={(lvl) => void handleSelectEnergy(lvl)} />
          </div>

          <NotebookSection title="Sleep" className="mt-7">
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
              <div className="grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)] gap-4 items-center">
                <SleepDial
                  bedtime={bedtime}
                  wakeTime={wakeTime}
                  minutes={sleepHours !== '' ? Number(sleepHours) * 60 + Number(sleepMins || 0) : null}
                />
                <div className="space-y-3 min-w-0">
              <div
                className={cn(
                  'border-l-4 pl-3',
                  sleepQuality?.tone === 'alert'
                    ? 'border-[var(--c-alert)]'
                    : sleepQuality?.tone === 'secondary'
                      ? 'border-[var(--c-secondary)]'
                      : 'border-[var(--c-border-strong)]'
                )}
              >
                <p className="text-[15px] font-semibold text-[var(--c-tertiary)]">
                  {sleepQuality?.label || 'No sleep logged yet'}
                </p>
                <p className="text-[13px] font-medium text-[var(--c-muted)]">
                  {sleepQuality?.shortHint || 'Log your hours to pace your day by how you slept.'}
                </p>
              </div>
              {data?.dailyLog?.source === 'huawei_api' &&
                data.dailyLog.sleepMinutes != null &&
                !data.dailyLog.bedtime && (
                  <p className="text-[12px] font-semibold text-[var(--c-muted)]">
                    From your watch sync, which may include naps. For the exact night sleep, add this
                    day&rsquo;s Huawei Screenshot or your Huawei Export.
                  </p>
                )}
                </div>
              </div>

              {/* Manual Sleep Form */}
              <form onSubmit={handleSaveSleep} className="nb-fields space-y-3">
                <div className="grid grid-cols-2 items-end gap-x-4 gap-y-2.5 sm:grid-cols-4">
                  <label className="space-y-1 min-w-0">
                    <span className="text-[12px] font-extrabold text-[var(--c-muted)]">Hours</span>
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={sleepHours}
                      onChange={(e) => setSleepHours(e.target.value)}
                      placeholder="7"
                      className="w-full chest-input px-3 py-2 text-xs tabular-numbers"
                    />
                  </label>
                  <label className="space-y-1 min-w-0">
                    <span className="text-[12px] font-extrabold text-[var(--c-muted)]">Minutes</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={sleepMins}
                      onChange={(e) => setSleepMins(e.target.value)}
                      placeholder="30"
                      className="w-full chest-input px-3 py-2 text-xs tabular-numbers"
                    />
                  </label>
                  <label className="space-y-1 min-w-0">
                    <span className="text-[12px] font-extrabold text-[var(--c-muted)]">Bedtime</span>
                    <input
                      type="time"
                      value={bedtime}
                      onChange={(e) => {
                        setBedtime(e.target.value);
                        fillSleepFromTimes(e.target.value, wakeTime);
                      }}
                      className="w-full min-w-0 chest-input px-2.5 py-2 text-xs tabular-numbers"
                    />
                  </label>
                  <label className="space-y-1 min-w-0">
                    <span className="text-[12px] font-extrabold text-[var(--c-muted)]">Wake-up</span>
                    <input
                      type="time"
                      value={wakeTime}
                      onChange={(e) => {
                        setWakeTime(e.target.value);
                        fillSleepFromTimes(bedtime, e.target.value);
                      }}
                      className="w-full min-w-0 chest-input px-2.5 py-2 text-xs tabular-numbers"
                    />
                  </label>
                </div>
                <div className="flex justify-end">
                  <StitchButton type="submit" size="sm" disabled={savingSleep} className="w-full sm:w-auto">
                    {savingSleep ? 'Saving...' : 'Save Sleep'}
                  </StitchButton>
                </div>
              </form>

              <PhoneFold kind="more" label="Bring in Huawei data">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-[13px] font-semibold text-[var(--c-tertiary)]">Or bring it in from</span>
                  <StitchButton
                    variant="outlined"
                    size="sm"
                    disabled={extractingScreenshot || importingJson}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {extractingScreenshot ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>{extractingScreenshot ? 'Reading...' : 'Huawei Screenshot'}</span>
                  </StitchButton>
                  <StitchButton
                    variant="outlined"
                    size="sm"
                    disabled={importingJson || extractingScreenshot}
                    onClick={() => jsonInputRef.current?.click()}
                  >
                    {importingJson ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileJson className="h-4 w-4" />}
                    <span>
                      {!importingJson
                        ? 'Huawei Export'
                        : exportProgress && exportProgress.total > 0
                          ? `Reading ${exportProgress.done}/${exportProgress.total}...`
                          : 'Importing...'}
                    </span>
                  </StitchButton>
                </div>
              {pendingExportFiles && (
                <form
                  onSubmit={(e) => void handleSubmitExportPassword(e)}
                  className="nb-slip nb-fields space-y-2.5"
                >
                  <div>
                    <p className="text-xs font-extrabold text-[var(--c-tertiary)]">
                      Enter your Huawei export password
                    </p>
                    <p className="text-[12px] font-semibold text-[var(--c-muted)]">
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
                      className="chest-input min-w-[160px] flex-1"
                      autoFocus
                    />
                    <StitchButton type="submit" size="sm" disabled={importingJson || !exportPassword}>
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

              {screenshotError && (
                <div role="alert" className="rounded-[8px] bg-[var(--c-alert-soft)] border border-[var(--c-alert)]/30 px-3 py-2 text-xs font-bold text-[var(--c-alert)] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{screenshotError}</span>
                </div>
              )}

              {/* Huawei Vision Extraction Confirmation Card */}
              {huaweiProposal && (
                <div className="nb-slip space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[var(--c-primary-ink)]">
                        Huawei Health preview · confirm before saving
                      </p>
                      <p className="text-sm font-extrabold text-[var(--c-tertiary)] mt-1">
                        {formatSleepDuration(huaweiProposal.sleepMinutes)}
                        {huaweiProposal.sleepScore != null
                          ? ` · Sleep Score ${huaweiProposal.sleepScore}`
                          : ''}
                      </p>
                      <p className="text-xs font-semibold text-[var(--c-muted)] mt-0.5">
                        {huaweiProposal.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[12px] font-bold text-[var(--c-tertiary)]">
                    {huaweiProposal.bedtime && (
                      <span className="font-semibold">
                        Bedtime {huaweiProposal.bedtime}
                      </span>
                    )}
                    {huaweiProposal.wakeTime && (
                      <span className="font-semibold">
                        Wake {huaweiProposal.wakeTime}
                      </span>
                    )}
                    {huaweiProposal.sleepStages?.deepMin != null && (
                      <span className="font-semibold">
                        Deep {huaweiProposal.sleepStages.deepMin}m
                      </span>
                    )}
                    {huaweiProposal.sleepStages?.remMin != null && (
                      <span className="font-semibold">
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
                      variant="secondary"
                      onClick={() => setHuaweiProposal(null)}
                    >
                      Discard
                    </StitchButton>
                  </div>
                </div>
              )}

              <p className="text-[12px] font-semibold text-[var(--c-muted)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--c-secondary-ink)] shrink-0" />
                <span>
                  Screenshots are read strictly in memory and discarded immediately — never stored. Get the export ZIP from Huawei Health → Me → Profile Picture → Privacy Center → Request Your Data → Health; it's opened on this device and only a daily summary is uploaded.
                </span>
              </p>
              </div>
              </PhoneFold>
          </NotebookSection>

          <div className="mt-9">
          <DayPlanSection
            plan={dayPlan}
            loading={loadingDayPlan}
            applying={applyingPlan}
            onGenerate={() => void handleGenerateDayPlan()}
            onApply={() => void handleApplyPlan()}
            onOpenPatterns={() => onSubTabChange('mood-patterns')}
          />
          </div>
        </NotebookPage>

        <NotebookPage className="space-y-9">
          {data && (
            <YourStatsCard
              logs={data.recentLogs ?? []}
              endDate={selectedDate}
              stepGoal={data.fitness?.settings.dailyStepGoal ?? 8000}
            />
          )}

          {/* Row 1a: Walking Streak 🔥 (ADR-027) */}
          {data && (
            <FitnessStreakCard
              fitness={data.fitness ?? null}
              onChanged={onRefresh}
              showToast={showToast}
            />
          )}

          {/* Watch data through Intervals.icu (ADR-069) */}
          <IntervalsSyncCard onSynced={onRefresh} showToast={showToast} />

          {/* Row 1a+: Today's movement from Huawei Health (ADR-047) */}
          <MovementCard date={selectedDate} refreshKey={data} />


          {/* Row 2: Opt-In Menstrual Cycle Tracking (RA 10173 SPI) */}
          <NotebookSection
            title="Menstrual cycle"
            hint="Optional and private. Notes are encrypted, and Discrete Mode hides the phases."
            aside={
              cycleSettings?.trackingEnabled && (
                <button
                  type="button"
                  className="nb-link"
                  disabled={savingCycleSettings}
                  onClick={() => void handleToggleCycleTracking(false)}
                >
                  Pause tracking
                </button>
              )
            }
          >
            {!cycleSettings?.trackingEnabled ? (
              /* Opt-in Consent Gate (RA 10173 SPI) */
              <div className="nb-slip space-y-4">
                <div className="space-y-1.5">
                  <p className="text-sm font-extrabold text-[var(--c-tertiary)]">
                    Turn on private cycle phase pacing?
                  </p>
                  <p className="text-xs font-semibold text-[var(--c-muted)] leading-relaxed">
                    Chestlist can estimate your Menstrual, Follicular, Ovulatory, and Luteal phases so your daily focus budget stays kind on lower-energy days. Cycle logs stay strictly tied to your account, optional notes are encrypted, and you can pause or delete logs anytime.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[var(--c-primary-btn)]"
                  />
                  <span className="text-xs font-bold text-[var(--c-tertiary)] leading-relaxed">
                    I understand this is a personal wellness and planning tool (not medical advice) and I consent to storing my cycle dates privately in Chestlist.
                  </span>
                </label>

                <StitchButton
                  disabled={!consentChecked || savingCycleSettings}
                  onClick={() => void handleToggleCycleTracking(true)}
                >
                  {savingCycleSettings ? 'Enabling...' : 'Enable Cycle Tracking'}
                </StitchButton>
              </div>
            ) : (
              <div className="space-y-7">
                {/* Left: Status + Log Period + Settings */}
                <div className="space-y-5">
                  {/* Phase Summary Banner */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[12px] font-extrabold text-[var(--c-muted)]">
                          Current estimate
                        </span>
                        <h3 className="font-display text-[24px] leading-snug text-[var(--c-tertiary)]">
                          {cycleStatus?.phase
                            ? discreteMode
                              ? cycleStatus.discreteLabel
                              : `${cycleStatus.phase} · Day ${cycleStatus.cycleDay}`
                            : 'Ready for your first log'}
                        </h3>
                      </div>
                      {cycleStatus?.nextPeriodDate && (
                        <div className="text-right">
                          <span className="text-[12px] font-extrabold text-[var(--c-muted)] block">
                            Next predicted
                          </span>
                          <span className="text-xs font-extrabold text-[var(--c-primary-ink)] tabular-numbers">
                            {friendlyDate(cycleStatus.nextPeriodDate, 'short')}
                            {cycleStatus.daysUntilNextPeriod != null
                              ? ` (${cycleStatus.daysUntilNextPeriod}d)`
                              : ''}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[var(--c-muted)] leading-relaxed">
                      {cycleStatus?.phaseCue}
                    </p>
                  </div>

                  {/* Log a Period Start/End */}
                  <form
                    onSubmit={handleAddCycleLog}
                    className="nb-fields space-y-3"
                  >
                    <p className="text-xs font-extrabold text-[var(--c-tertiary)]">
                      Log Period Dates
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-[12px] font-bold text-[var(--c-muted)]">Start date</span>
                        <input
                          id="cycle-period-start"
                          type="date"
                          required
                          value={periodStart}
                          onChange={(e) => setPeriodStart(e.target.value)}
                          className="w-full chest-input px-3 py-2 text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[12px] font-bold text-[var(--c-muted)]">
                          End date (optional)
                        </span>
                        <input
                          type="date"
                          value={periodEnd}
                          onChange={(e) => setPeriodEnd(e.target.value)}
                          className="w-full chest-input px-3 py-2 text-xs"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[12px] font-bold text-[var(--c-muted)]">
                        Private note (optional, encrypted)
                      </span>
                      <input
                        type="text"
                        value={periodNotes}
                        onChange={(e) => setPeriodNotes(e.target.value)}
                        placeholder="e.g., Mild fatigue — stayed hydrated"
                        maxLength={500}
                        className="w-full chest-input px-3 py-2 text-xs"
                      />
                    </label>
                    <StitchButton type="submit" size="sm" disabled={savingCycleLog}>
                      {savingCycleLog ? 'Saving...' : 'Save Period Log'}
                    </StitchButton>
                  </form>

                  {/* Cycle & Period Length Tuning */}
                  <div className="nb-fields flex flex-wrap items-end gap-3">
                    <label className="space-y-1 flex-1 min-w-[110px]">
                      <span className="text-[12px] font-bold text-[var(--c-muted)]">
                        Avg cycle (20–45d)
                      </span>
                      <input
                        type="number"
                        min={20}
                        max={45}
                        value={avgCycleLength}
                        onChange={(e) => setAvgCycleLength(Number(e.target.value))}
                        className="w-full chest-input px-3 py-1.5 text-xs tabular-numbers"
                      />
                    </label>
                    <label className="space-y-1 flex-1 min-w-[110px]">
                      <span className="text-[12px] font-bold text-[var(--c-muted)]">
                        Avg period (2–10d)
                      </span>
                      <input
                        type="number"
                        min={2}
                        max={10}
                        value={avgPeriodLength}
                        onChange={(e) => setAvgPeriodLength(Number(e.target.value))}
                        className="w-full chest-input px-3 py-1.5 text-xs tabular-numbers"
                      />
                    </label>
                    <StitchButton
                      size="sm"
                      variant="secondary"
                      disabled={savingCycleSettings}
                      onClick={() => void handleSaveCycleLengths()}
                    >
                      Update
                    </StitchButton>
                  </div>
                </div>

                {/* Right: Monthly Phase Calendar + Recent Logs */}
                <div className="space-y-5">
                  <div>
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
                      <p className="text-[12px] font-extrabold text-[var(--c-muted)]">
                        Saved period logs
                      </p>
                      {(data?.cycleLogs ?? []).slice(0, 5).map((log) => (
                        <div
                          key={log.id}
                          className="nb-rule flex items-center justify-between gap-2 py-2 text-[13px]"
                        >
                          <div className="min-w-0">
                            <p className="font-extrabold text-[var(--c-tertiary)] tabular-numbers">
                              {friendlyDate(log.periodStartDate, 'short')}
                              {log.periodEndDate ? ` to ${friendlyDate(log.periodEndDate, 'short')}` : ''}
                            </p>
                            {log.source === 'huawei_api' && (
                              <p className="text-[12px] font-bold text-[var(--c-muted)]">From Huawei Health</p>
                            )}
                            {log.notes && (
                              <p className="text-[12px] font-semibold text-[var(--c-muted)] truncate">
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
          </NotebookSection>

        </NotebookPage>

        <NotebookPage>
          {/* Huawei Health sync */}
          <section aria-labelledby="huawei-sync-title">
            <h2 id="huawei-sync-title">
              <button
                type="button"
                onClick={() => void handleToggleHuaweiCloud()}
                aria-expanded={huaweiCloudOpen}
                className="nb-section flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left"
              >
                <span className="font-display text-[1.375rem] font-normal leading-tight text-[var(--c-tertiary)]">
                  Huawei Health sync
                </span>
                <span className="flex shrink-0 items-center gap-2 text-[13px] font-semibold text-[var(--c-muted)]">
                  {huaweiCloudStatus?.status === 'connected'
                    ? 'Connected'
                    : huaweiCloudStatus?.status === 'reconnect_required'
                      ? 'Reconnect needed'
                      : 'Not connected'}
                  <ChevronDown
                    className={cn('h-5 w-5 transition-transform motion-reduce:transition-none', huaweiCloudOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                </span>
              </button>
            </h2>

            {huaweiCloudOpen && (
              <div className="space-y-4 pt-3">
                <p className="text-[13px] font-medium text-[var(--c-muted)]">
                  Once connected, steps, distance, calories, active time, goals and workouts sync each time you open Chestlist, starting from the day you connect. Sleep, resting heart rate and stress come from your Huawei export, and period dates from your cycle log.
                </p>
                {huaweiCloudError && (
                  <div className="rounded-[12px] bg-[var(--c-alert-soft)] border border-[var(--c-alert)]/30 px-3.5 py-2.5 text-xs font-bold text-[var(--c-alert)] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{huaweiCloudError}</span>
                  </div>
                )}

                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="space-y-0.5">
                    <p className="text-xs font-extrabold text-[var(--c-tertiary)]">
                      {huaweiCloudStatus?.status === 'connected'
                        ? 'Huawei Health is connected'
                        : huaweiCloudStatus?.status === 'reconnect_required'
                          ? 'Session expired — reconnect your Huawei account'
                          : 'Not connected yet'}
                    </p>
                    <p className="text-[12px] font-semibold text-[var(--c-muted)]">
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
                          variant="secondary"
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
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[var(--c-tertiary)]">
                    Other ways to bring in Huawei data
                  </p>
                  <ul className="list-disc list-inside text-[12px] font-semibold text-[var(--c-muted)] space-y-1 leading-relaxed">
                    <li>
                      <strong className="text-[var(--c-tertiary)]">Huawei Screenshot</strong> at the top of this
                      page reads one night&rsquo;s sleep (duration, bedtime, wake-up and stages).
                    </li>
                    <li>
                      <strong className="text-[var(--c-tertiary)]">Huawei Export</strong> imports your full history: in
                      Huawei Health, tap Me › your profile picture › Privacy center › Request your data › Health, then
                      upload the ZIP Huawei emails you.
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </section>
        </NotebookPage>
        </>
      ) : (
        <>
          <NotebookPage>
            <p className="text-[13px] font-semibold text-[var(--c-primary-ink)]">{friendlyDate(selectedDate)}</p>
            <h2 className="nb-title mt-1">How today feels</h2>
            <div className="nb-fields mt-5 space-y-6">
              <div className="space-y-2">
                <span className="text-[12px] font-extrabold text-[var(--c-muted)]">
                  Moods from your night check-in
                </span>
                {(data?.todayCheckinMoods ?? []).length > 0 ? (
                  <ul className="flex flex-wrap gap-1.5" aria-label="Moods logged in the night check-in">
                    {(data?.todayCheckinMoods ?? []).map((label) => {
                      const emotion = EMOTIONS.find((e) => e.label === label);
                      return (
                        <li
                          key={label}
                          className="inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-xs font-extrabold sk-raised text-[var(--c-tertiary)]"
                        >
                          <MoodSticker moodKey={emotion?.key ?? ''} size={28} />
                          {label}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs font-semibold text-[var(--c-muted)]">
                    No moods logged for {friendlyDate(selectedDate)} yet.
                  </p>
                )}
                {onOpenCheckin && (
                  <StitchButton size="sm" variant="secondary" onClick={onOpenCheckin}>
                    Log moods in the night check-in
                  </StitchButton>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-[12px] font-extrabold text-[var(--c-muted)]">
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
                        className="nb-pick"
                      >
                        {w}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[12px] font-extrabold text-[var(--c-muted)]">
                  Short Mood Note
                </span>
                <textarea
                  rows={2}
                  value={moodReflection}
                  onChange={(e) => setMoodReflection(e.target.value)}
                  placeholder="One calm line about how today feels..."
                  maxLength={600}
                  className="chest-input nb-hand w-full resize-none px-1 py-1"
                />
              </label>

              <StitchButton size="sm" disabled={savingMood} onClick={() => void handleSaveMoodWeather()}>
                {savingMood ? 'Saving...' : 'Save Weather & Note'}
              </StitchButton>
            </div>
          </NotebookPage>

          <NotebookPage>
            <NotebookSection title="Your moods this month">
              <MoodMonth date={selectedDate} moodsByDate={data?.moodsByDate ?? {}} />
            </NotebookSection>
          </NotebookPage>

          <NotebookPage className="space-y-9">
          <DayPlanSection
            plan={dayPlan}
            loading={loadingDayPlan}
            applying={applyingPlan}
            onGenerate={() => void handleGenerateDayPlan()}
            onApply={() => void handleApplyPlan()}
          />

            <NotebookSection
              title="Your patterns"
              hint="What your own logs show. Not medical advice."
              aside={
                <div className="flex flex-wrap items-center gap-1.5">
                  <StitchSegmented
                    value={String(patternDays)}
                    onValueChange={(v) => setPatternDays(Number(v) as typeof patternDays)}
                    ariaLabel="Days to look at"
                    options={[14, 30, 60].map((d) => ({ value: String(d), label: `${d} days` }))}
                  />
                  <StitchButton size="sm" disabled={loadingPatterns} onClick={() => void handleGeneratePatterns()}>
                    {loadingPatterns ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Analyze'}
                  </StitchButton>
                </div>
              }
            >
              {sleepLine.length >= 2 && (
                <div className="space-y-1">
                  <p className="text-[13px] font-bold text-[var(--c-muted)]">
                    Sleep, last 30 days · dashed line is 7 hours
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
                  <p className="text-xs font-bold text-[var(--c-tertiary)] leading-relaxed">
                    {patternReport.summary}
                  </p>
                  <div className="space-y-1.5">
                    <p className="text-[12px] font-extrabold text-[var(--c-muted)]">
                      What stood out
                    </p>
                    <ul className="space-y-1">
                      {patternReport.observations.map((obs, idx) => (
                        <li key={idx} className="text-xs font-semibold text-[var(--c-tertiary)]">
                          • {obs}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[12px] font-extrabold text-[var(--c-muted)]">
                      Gentle ideas to try
                    </p>
                    <ul className="space-y-1">
                      {patternReport.gentleSuggestions.map((sug, idx) => (
                        <li key={idx} className="text-xs font-semibold text-[var(--c-muted)]">
                          • {sug}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="text-xs font-semibold text-[var(--c-muted)] leading-relaxed">
                  Pick a 14, 30, or 60-day window and tap <strong>Analyze</strong> to spot how your sleep hours, weather, moods, and cycle rhythm line up with your strongest days.
                </p>
              )}
            </NotebookSection>
          </NotebookPage>
        </>
      )}
    </Notebook>
  );
};
