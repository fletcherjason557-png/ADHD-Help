import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bookmark,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Coffee,
  Copy,
  Download,
  FlaskConical,
  Keyboard,
  ListChecks,
  Loader2,
  Mic,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Square,
  Trash2,
  Upload,
  User,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  AppState,
  ChimeStyle,
  ColorTheme,
  NudgeSettings,
  RewardCategory,
  RewardTopicMode,
  UserProfile,
} from '../types';
import {
  generateLinkCode,
  getTimeCalibrationSummary,
  getWeeklyAndChronotypeInsights,
  normalizeAppState,
  sanitizeLinkCode,
} from '../lib/store';
import {
  getBrowserNotificationPermission,
  playSoftChime,
  requestBrowserNotificationPermission,
} from '../lib/audio';
import {
  isSpeechSynthesisSupported,
  sendSiriBrainDump,
  speakText,
  stopSpeaking,
} from '../lib/siri';
import {
  SyncConflictError,
  generateSyncCode,
  loadSyncMeta,
  pullSyncState,
  pushSyncState,
} from '../lib/sync';

const REMINDER_PRESETS = [15, 30, 45, 60, 90, 120, 180, 240];

interface SettingsAndInsightsViewProps {
  profile: UserProfile;
  nudgeSettings: NudgeSettings;
  fullState: AppState;
  lastListReminderAt: number;
  autoSyncStatus?: string | null;
  siriSectionOpenSignal?: number;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateNudgeSettings: (patch: Partial<NudgeSettings>) => void;
  onTriggerTestNudge: () => void;
  onTriggerTestListReminder: () => void;
  onTriggerTestStayOnTask: () => void;
  onTriggerTestRestart: () => void;
  onPreviewScienceFacts: () => void;
  onRemoveSavedSpark: (sparkId: string) => void;
  onCheckSiriInboxNow: () => Promise<number>;
  onImportState: (imported: AppState) => void;
  onResetAll: () => void;
}

function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:00 ${suffix}`;
}

export function SettingsAndInsightsView({
  profile,
  nudgeSettings,
  fullState,
  lastListReminderAt,
  autoSyncStatus = null,
  siriSectionOpenSignal = 0,
  onUpdateProfile,
  onUpdateNudgeSettings,
  onTriggerTestNudge,
  onTriggerTestListReminder,
  onTriggerTestStayOnTask,
  onTriggerTestRestart,
  onPreviewScienceFacts,
  onRemoveSavedSpark,
  onCheckSiriInboxNow,
  onImportState,
  onResetAll,
}: SettingsAndInsightsViewProps) {
  const [nameInput, setNameInput] = useState(profile.name);
  const [notifPerm, setNotifPerm] = useState(getBrowserNotificationPermission());
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [newBreakItem, setNewBreakItem] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Collapsible secondary sections (keep mobile settings concise)
  const [savedSparksOpen, setSavedSparksOpen] = useState(false);
  const [savedCategoryFilter, setSavedCategoryFilter] = useState<'All' | RewardCategory>('All');
  const [speakingSparkId, setSpeakingSparkId] = useState<string | null>(null);
  const [siriOpen, setSiriOpen] = useState(false);
  const [breakMenuOpen, setBreakMenuOpen] = useState(false);
  const [syncBackupOpen, setSyncBackupOpen] = useState(false);

  // Sync Vault state
  const [syncCode, setSyncCode] = useState(() => loadSyncMeta().syncCode);
  const [syncPassphrase, setSyncPassphrase] = useState('');
  const [syncBusy, setSyncBusy] = useState<'push' | 'pull' | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<string | null>(null);

  // Reminder countdown + custom frequency state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customFreqMode, setCustomFreqMode] = useState(
    () => !REMINDER_PRESETS.includes(nudgeSettings.listReminderFrequencyMinutes)
  );
  const [customFreqInput, setCustomFreqInput] = useState(
    () => String(nudgeSettings.listReminderFrequencyMinutes)
  );

  // Siri & Driving setup/simulator state
  const [siriCodeDraft, setSiriCodeDraft] = useState(nudgeSettings.siriCode);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [simText, setSimText] = useState(
    'Pick up milk and coffee on the way home, reply to Sam about Thursday by 4pm, and finally organize my tax receipts.'
  );
  const [simSpeakReply, setSimSpeakReply] = useState(false);
  const [simBusy, setSimBusy] = useState(false);
  const [simReply, setSimReply] = useState<{
    ok: boolean;
    spokenResponse: string;
    taskCount?: number;
    importedCount?: number;
    usedFallback?: boolean;
  } | null>(null);

  const speechAvailable = isSpeechSynthesisSupported();
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-hearth-app.example';

  useEffect(() => {
    setNameInput(profile.name);
  }, [profile.name]);

  useEffect(() => {
    setSiriCodeDraft(nudgeSettings.siriCode);
  }, [nudgeSettings.siriCode]);

  useEffect(() => {
    setCustomFreqInput(String(nudgeSettings.listReminderFrequencyMinutes));
    if (!REMINDER_PRESETS.includes(nudgeSettings.listReminderFrequencyMinutes)) {
      setCustomFreqMode(true);
    }
  }, [nudgeSettings.listReminderFrequencyMinutes]);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (siriSectionOpenSignal > 0) {
      setSiriOpen(true);
      window.requestAnimationFrame(() => {
        document.getElementById('siri-driving-setup')?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  }, [siriSectionOpenSignal]);

  const savedSparkCounts = useMemo(() => {
    const counts = { All: profile.savedSparks.length, History: 0, Philosophy: 0, Science: 0 };
    for (const s of profile.savedSparks) {
      const cat: RewardCategory =
        s.category === 'History' || s.category === 'Philosophy' ? s.category : 'Science';
      counts[cat] += 1;
    }
    return counts;
  }, [profile.savedSparks]);

  const filteredSavedSparks = useMemo(() => {
    if (savedCategoryFilter === 'All') return profile.savedSparks;
    return profile.savedSparks.filter((s) => (s.category ?? 'Science') === savedCategoryFilter);
  }, [profile.savedSparks, savedCategoryFilter]);

  const handleReadSavedSpark = (sparkId: string, text: string) => {
    if (speakingSparkId === sparkId) {
      stopSpeaking();
      setSpeakingSparkId(null);
      return;
    }
    const started = speakText(text, () => setSpeakingSparkId(null));
    if (started) setSpeakingSparkId(sparkId);
  };

  const calibration = useMemo(
    () => getTimeCalibrationSummary(profile.calibrationSamples),
    [profile.calibrationSamples]
  );

  const weeklyInsights = useMemo(
    () => getWeeklyAndChronotypeInsights(profile.completionHistory),
    [profile.completionHistory]
  );

  const minutesUntilNextReminder = useMemo(() => {
    const intervalMs = nudgeSettings.listReminderFrequencyMinutes * 60_000;
    const elapsed = Math.max(0, nowMs - lastListReminderAt);
    const remainingMs = Math.max(0, intervalMs - elapsed);
    return Math.ceil(remainingMs / 60_000);
  }, [nowMs, lastListReminderAt, nudgeSettings.listReminderFrequencyMinutes]);

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors gracefully
    }
  };

  const handleApplyCustomFreq = (raw: string) => {
    setCustomFreqInput(raw);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 480) {
      onUpdateNudgeSettings({ listReminderFrequencyMinutes: Math.round(parsed) });
    }
  };

  const handleSaveSiriCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeLinkCode(siriCodeDraft);
    if (cleaned.length >= 4) {
      setSiriCodeDraft(cleaned);
      onUpdateNudgeSettings({ siriCode: cleaned });
    }
  };

  const handleSimulateSiriDump = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedText = simText.trim();
    const code = sanitizeLinkCode(nudgeSettings.siriCode);
    if (!cleanedText || code.length < 4) return;
    setSimBusy(true);
    setSimReply(null);
    try {
      const data = await sendSiriBrainDump(code, cleanedText);
      if (data.ok && data.spokenResponse && simSpeakReply) {
        speakText(data.spokenResponse);
      }
      const importedCount = data.ok ? await onCheckSiriInboxNow() : 0;
      setSimReply({
        ok: Boolean(data.ok),
        spokenResponse: data.spokenResponse || data.error || 'Could not reach Siri endpoint.',
        taskCount: data.taskCount,
        importedCount,
        usedFallback: data.usedFallback,
      });
    } catch {
      setSimReply({
        ok: false,
        spokenResponse: 'Network error while testing Siri Brain Dump endpoint.',
      });
    } finally {
      setSimBusy(false);
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (cleaned) {
      onUpdateProfile({ name: cleaned });
    }
  };

  const handleRequestBrowserNotif = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      onUpdateNudgeSettings({ browserNotificationsEnabled: true });
    }
  };

  const handleAddBreakItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newBreakItem.trim();
    if (!cleaned) return;
    if (!profile.breakMenu.includes(cleaned)) {
      onUpdateProfile({ breakMenu: [...profile.breakMenu, cleaned] });
    }
    setNewBreakItem('');
  };

  const handleRemoveBreakItem = (item: string) => {
    if (profile.breakMenu.length <= 1) return;
    onUpdateProfile({ breakMenu: profile.breakMenu.filter((x) => x !== item) });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(fullState, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hearth-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupMessage('Backup exported to your downloads.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        const validNew = Boolean(parsed?.profile && Array.isArray(parsed?.tasks));
        const validLegacy = Boolean(parsed?.hero && Array.isArray(parsed?.quests));
        if (!validNew && !validLegacy) {
          setBackupMessage('That file does not look like a valid Hearth backup.');
          return;
        }
        onImportState(normalizeAppState(parsed));
        setBackupMessage('Backup restored successfully.');
      } catch {
        setBackupMessage('Could not read that JSON file. Please check the format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSyncPush = async (force = false) => {
    const code = syncCode.trim() || generateSyncCode();
    if (!syncCode.trim()) setSyncCode(code);
    setSyncBusy('push');
    setSyncMessage(null);
    setSyncConflict(null);
    try {
      await pushSyncState(code, fullState, syncPassphrase, { force });
      setSyncMessage(
        syncPassphrase.trim()
          ? `Encrypted snapshot saved to "${code}". Use the same Sync Code + passphrase on another device.`
          : `Snapshot saved to "${code}". Enter this Sync Code on another device to pull your workspace.`
      );
    } catch (err) {
      if (err instanceof SyncConflictError) {
        setSyncConflict(err.message);
      } else {
        setSyncMessage(err instanceof Error ? err.message : 'Sync push failed.');
      }
    } finally {
      setSyncBusy(null);
    }
  };

  const handleSyncPull = async () => {
    setSyncBusy('pull');
    setSyncMessage(null);
    setSyncConflict(null);
    try {
      const { state } = await pullSyncState(syncCode, syncPassphrase);
      onImportState(normalizeAppState(state));
      setSyncMessage(`Restored workspace from "${syncCode.trim().toLowerCase()}".`);
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Sync pull failed.');
    } finally {
      setSyncBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Calm Header & Simple Activity Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Settings & Insights
          </h1>
          <p className="text-sm text-umber mt-1">
            Tailor gentle check-ins, break routines, time calibration, and sync preferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-umber font-mono tabular-nums">
          <span>{profile.tasksCompletedTotal} Tasks Done</span>
          <span aria-hidden="true">·</span>
          <span>{profile.projectsCompletedTotal} Projects Done</span>
          <span aria-hidden="true">·</span>
          <span>{profile.focusSprintsCompleted} Focus Sessions</span>
        </div>
      </div>

      {/* Two-column workspace grid: Smart Nudges + Profile & Time Calibration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Smart Notifications & Gentle Nudges Panel */}
        <section
          aria-labelledby="smart-nudges-heading"
          className="lg:col-span-7 bg-paper border border-stone-border rounded-xl p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="smart-nudges-heading" className="font-display text-xl font-semibold text-ink">
                Smart Nudges & Quiet Hours
              </h2>
              <p className="text-sm text-umber mt-0.5">
                Varied, gentle check-ins that respect quiet hours and offer to simplify a task if you snooze it twice.
              </p>
            </div>
            <Bell className="w-5 h-5 text-sage shrink-0 mt-0.5" />
          </div>

          <div className="space-y-4 pt-2 border-t border-stone-border/80">
            {/* Regular List Progress Reminders */}
            <div className="p-4 rounded-xl bg-cream border border-stone-border space-y-3.5">
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <ListChecks className="w-4 h-4 text-sage mt-0.5 shrink-0" />
                  <div>
                    <span className="block text-sm font-semibold text-ink">
                      Regular List Reminders
                    </span>
                    <span className="block text-xs text-umber">
                      Sends scheduled progress reminders showing how many tasks remain and your easiest next mini-task.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={nudgeSettings.listReminderEnabled}
                  onChange={(e) => onUpdateNudgeSettings({ listReminderEnabled: e.target.checked })}
                  className="w-4.5 h-4.5 accent-sage rounded shrink-0 mt-0.5"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="list-reminder-freq" className="block text-xs font-medium text-umber mb-1">
                    Reminder frequency
                  </label>
                  <select
                    id="list-reminder-freq"
                    value={customFreqMode ? 'custom' : String(nudgeSettings.listReminderFrequencyMinutes)}
                    disabled={!nudgeSettings.listReminderEnabled}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'custom') {
                        setCustomFreqMode(true);
                        setCustomFreqInput(String(nudgeSettings.listReminderFrequencyMinutes));
                      } else {
                        setCustomFreqMode(false);
                        onUpdateNudgeSettings({ listReminderFrequencyMinutes: Number(val) });
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-paper border border-stone-border rounded-lg text-ink disabled:opacity-50"
                  >
                    <option value="15">Every 15 minutes</option>
                    <option value="30">Every 30 minutes</option>
                    <option value="45">Every 45 minutes</option>
                    <option value="60">Every 1 hour</option>
                    <option value="90">Every 90 minutes</option>
                    <option value="120">Every 2 hours</option>
                    <option value="180">Every 3 hours</option>
                    <option value="240">Every 4 hours</option>
                    <option value="custom">Custom interval…</option>
                  </select>
                </div>

                {customFreqMode && (
                  <div>
                    <label htmlFor="list-reminder-custom" className="block text-xs font-medium text-umber mb-1">
                      Custom minutes (5–480)
                    </label>
                    <input
                      id="list-reminder-custom"
                      type="number"
                      min={5}
                      max={480}
                      step={1}
                      value={customFreqInput}
                      disabled={!nudgeSettings.listReminderEnabled}
                      onChange={(e) => handleApplyCustomFreq(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-paper border border-stone-border rounded-lg text-ink disabled:opacity-50"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={nudgeSettings.listReminderOnlyWhenTasksRemain}
                    disabled={!nudgeSettings.listReminderEnabled}
                    onChange={(e) =>
                      onUpdateNudgeSettings({ listReminderOnlyWhenTasksRemain: e.target.checked })
                    }
                    className="w-4 h-4 accent-sage rounded"
                  />
                  <span>Only remind me when active tasks remain on my list</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={nudgeSettings.speakReminders}
                    disabled={!nudgeSettings.listReminderEnabled || !speechAvailable}
                    onChange={(e) => onUpdateNudgeSettings({ speakReminders: e.target.checked })}
                    className="w-4 h-4 accent-sage rounded"
                  />
                  <span>
                    Read reminder aloud (hands-free voice)
                    {!speechAvailable ? ' — unavailable in this browser' : ''}
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-umber font-mono tabular-nums">
                  {nudgeSettings.listReminderEnabled
                    ? minutesUntilNextReminder <= 0
                      ? 'Next list reminder due shortly'
                      : `Next list reminder in ~${minutesUntilNextReminder}m`
                    : 'List reminders paused'}
                </span>

                <button
                  type="button"
                  onClick={onTriggerTestListReminder}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Test List Reminder</span>
                </button>
              </div>

              <div className="pt-2.5 border-t border-stone-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-umber">
                <span className="min-w-0 truncate">
                  iOS closed-app automation URL:{' '}
                  <code className="font-mono text-ink">
                    {`${origin}/api/siri/next-reminder?code=${encodeURIComponent(nudgeSettings.siriCode)}`}
                  </code>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'reminder-url',
                      `${origin}/api/siri/next-reminder?code=${encodeURIComponent(nudgeSettings.siriCode)}`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-strong bg-paper text-ink hover:bg-linen whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'reminder-url' ? (
                    <>
                      <Check className="w-3 h-3 text-sage" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Frequent Stay-On-Task & Task Restart Pings */}
            <div className="p-4 rounded-xl bg-cream border border-stone-border space-y-4">
              <div className="space-y-2.5">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div className="flex items-start gap-2.5">
                    <Zap className="w-4 h-4 text-sage mt-0.5 shrink-0" />
                    <div>
                      <span className="block text-sm font-semibold text-ink">
                        Frequent Stay-On-Task Pings
                      </span>
                      <span className="block text-xs text-umber">
                        Short rhythmic check-ins to catch attention drift mid-task while working or running a focus timer.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={nudgeSettings.stayOnTaskEnabled}
                    onChange={(e) => onUpdateNudgeSettings({ stayOnTaskEnabled: e.target.checked })}
                    className="w-4.5 h-4.5 accent-sage rounded shrink-0 mt-0.5"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <select
                    aria-label="Stay-on-task ping frequency"
                    value={nudgeSettings.stayOnTaskIntervalMinutes}
                    disabled={!nudgeSettings.stayOnTaskEnabled}
                    onChange={(e) =>
                      onUpdateNudgeSettings({ stayOnTaskIntervalMinutes: Number(e.target.value) })
                    }
                    className="flex-1 min-w-[160px] px-3 py-1.5 text-xs bg-paper border border-stone-border rounded-lg text-ink disabled:opacity-50"
                  >
                    {[1, 2, 3, 5, 10, 15, 20, 30].map((m) => (
                      <option key={m} value={m}>
                        Every {m} minute{m === 1 ? '' : 's'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={onTriggerTestStayOnTask}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Test Stay-On-Task Ping</span>
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-border/70 space-y-2.5">
                <label className="flex items-start justify-between gap-4 cursor-pointer">
                  <div className="flex items-start gap-2.5">
                    <RotateCw className="w-4 h-4 text-clay mt-0.5 shrink-0" />
                    <div>
                      <span className="block text-sm font-semibold text-ink">
                        Task Restart Nudges
                      </span>
                      <span className="block text-xs text-umber">
                        Reminds you to restart a paused focus timer or partially completed task before momentum slips away.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={nudgeSettings.restartReminderEnabled}
                    onChange={(e) => onUpdateNudgeSettings({ restartReminderEnabled: e.target.checked })}
                    className="w-4.5 h-4.5 accent-clay rounded shrink-0 mt-0.5"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <select
                    aria-label="Task restart reminder delay"
                    value={nudgeSettings.restartReminderMinutes}
                    disabled={!nudgeSettings.restartReminderEnabled}
                    onChange={(e) =>
                      onUpdateNudgeSettings({ restartReminderMinutes: Number(e.target.value) })
                    }
                    className="flex-1 min-w-[160px] px-3 py-1.5 text-xs bg-paper border border-stone-border rounded-lg text-ink disabled:opacity-50"
                  >
                    {[2, 5, 10, 15, 20, 30].map((m) => (
                      <option key={m} value={m}>
                        After {m} minutes paused/idle
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={onTriggerTestRestart}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Test Restart Nudge</span>
                  </button>
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 cursor-pointer pt-1">
              <div>
                <span className="block text-sm font-medium text-ink">Enable gentle drift check-ins</span>
                <span className="block text-xs text-umber">
                  Checks in calmly with varied phrasing when you have not touched a task for a while.
                </span>
              </div>
              <input
                type="checkbox"
                checked={nudgeSettings.enabled}
                onChange={(e) => onUpdateNudgeSettings({ enabled: e.target.checked })}
                className="w-4.5 h-4.5 accent-sage rounded shrink-0"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label htmlFor="checkin-interval" className="block text-xs font-medium text-umber mb-1.5">
                  Check-in rhythm
                </label>
                <select
                  id="checkin-interval"
                  value={nudgeSettings.checkInIntervalMinutes}
                  onChange={(e) =>
                    onUpdateNudgeSettings({ checkInIntervalMinutes: Number(e.target.value) })
                  }
                  disabled={!nudgeSettings.enabled}
                  className="w-full px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink disabled:opacity-50"
                >
                  <option value={10}>Every 10 minutes (High support)</option>
                  <option value={20}>Every 20 minutes (Balanced)</option>
                  <option value={30}>Every 30 minutes (Light touch)</option>
                  <option value={45}>Every 45 minutes (Minimal)</option>
                </select>
              </div>

              <div>
                <label htmlFor="idle-threshold" className="block text-xs font-medium text-umber mb-1.5">
                  Idle priority reminder
                </label>
                <select
                  id="idle-threshold"
                  value={nudgeSettings.idleTaskMinutes}
                  onChange={(e) =>
                    onUpdateNudgeSettings({ idleTaskMinutes: Number(e.target.value) })
                  }
                  disabled={!nudgeSettings.enabled}
                  className="w-full px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink disabled:opacity-50"
                >
                  <option value={15}>After 15 minutes untouched</option>
                  <option value={30}>After 30 minutes untouched</option>
                  <option value={60}>After 60 minutes untouched</option>
                </select>
              </div>
            </div>

            {/* Quiet Hours */}
            <div className="pt-3 border-t border-stone-border/70 space-y-3">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div className="flex items-start gap-2">
                  <Moon className="w-4 h-4 text-sage mt-0.5 shrink-0" />
                  <div>
                    <span className="block text-sm font-medium text-ink">Quiet Hours</span>
                    <span className="block text-xs text-umber">
                      Pause automatic check-in nudges and chimes while winding down or sleeping.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={nudgeSettings.quietHoursEnabled}
                  onChange={(e) => onUpdateNudgeSettings({ quietHoursEnabled: e.target.checked })}
                  className="w-4.5 h-4.5 accent-sage rounded shrink-0"
                />
              </label>

              {nudgeSettings.quietHoursEnabled && (
                <div className="grid grid-cols-2 gap-3 pl-6">
                  <div>
                    <label htmlFor="quiet-start" className="block text-xs text-umber mb-1">
                      Starts at
                    </label>
                    <select
                      id="quiet-start"
                      value={nudgeSettings.quietStartHour}
                      onChange={(e) =>
                        onUpdateNudgeSettings({ quietStartHour: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-cream border border-stone-border rounded-lg text-ink"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="quiet-end" className="block text-xs text-umber mb-1">
                      Ends at
                    </label>
                    <select
                      id="quiet-end"
                      value={nudgeSettings.quietEndHour}
                      onChange={(e) =>
                        onUpdateNudgeSettings({ quietEndHour: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-cream border border-stone-border rounded-lg text-ink"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Chime Style */}
            <div className="pt-2">
              <label htmlFor="chime-select" className="block text-xs font-medium text-umber mb-1.5">
                Soft chime sound
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="chime-select"
                  value={nudgeSettings.chimeStyle}
                  onChange={(e) =>
                    onUpdateNudgeSettings({ chimeStyle: e.target.value as ChimeStyle })
                  }
                  className="flex-1 min-w-[180px] px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                >
                  <option value="marimba">Warm Marimba</option>
                  <option value="bowl">Singing Bowl</option>
                  <option value="harp">Soft Harp Pluck</option>
                  <option value="mute">Muted (Visual only)</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    playSoftChime(
                      nudgeSettings.chimeStyle === 'mute' ? 'marimba' : nudgeSettings.chimeStyle,
                      'nudge'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Preview Chime</span>
                </button>

                <button
                  type="button"
                  onClick={onTriggerTestNudge}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Test Nudge</span>
                </button>
              </div>
            </div>

            {/* Browser Notifications Opt-in */}
            <div className="pt-4 border-t border-stone-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Desktop browser notifications</p>
                <p className="text-xs text-umber">
                  Status:{' '}
                  <strong className="text-ink font-medium">
                    {notifPerm === 'granted'
                      ? nudgeSettings.browserNotificationsEnabled
                        ? 'Enabled'
                        : 'Permitted (Paused)'
                      : notifPerm === 'denied'
                      ? 'Blocked in browser settings'
                      : notifPerm === 'unsupported'
                      ? 'Unavailable in this preview (in-app nudges active)'
                      : 'Not enabled yet'}
                  </strong>
                </p>
              </div>

              {notifPerm === 'granted' ? (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateNudgeSettings({
                      browserNotificationsEnabled: !nudgeSettings.browserNotificationsEnabled,
                    })
                  }
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen whitespace-nowrap self-start sm:self-center"
                >
                  {nudgeSettings.browserNotificationsEnabled ? 'Pause Browser Alerts' : 'Resume Browser Alerts'}
                </button>
              ) : notifPerm === 'default' ? (
                <button
                  type="button"
                  onClick={handleRequestBrowserNotif}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen whitespace-nowrap self-start sm:self-center"
                >
                  Enable Browser Alerts
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Right Column: Profile + Science Rewards + Time Calibration */}
        <div className="lg:col-span-5 space-y-6">
          {/* Display Name */}
          <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">Personalization</h2>
              <User className="w-4.5 h-4.5 text-sage" />
            </div>

            <form onSubmit={handleSaveName} className="space-y-2">
              <label htmlFor="profile-name-input" className="block text-xs font-medium text-umber">
                Your name (used for greetings)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="profile-name-input"
                  type="text"
                  maxLength={32}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 whitespace-nowrap"
                >
                  Save
                </button>
              </div>
            </form>
          </section>

          {/* Visual Colour Theme */}
          <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                Visual Colour Theme
              </h2>
              <Palette className="w-4.5 h-4.5 text-sage" />
            </div>
            <p className="text-xs text-umber">
              Pick a bold, high-contrast palette that stays crisp and motivating on desktop and iPhone.
            </p>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  {
                    id: 'cobalt' as ColorTheme,
                    name: 'Cobalt & Coral',
                    desc: 'Electric blue, vivid coral, crisp white',
                    swatches: ['#2563EB', '#F43F5E', '#D97706'],
                  },
                  {
                    id: 'midnight' as ColorTheme,
                    name: 'Midnight Neon',
                    desc: 'High-contrast OLED dark + indigo & rose',
                    swatches: ['#0A0F1F', '#6366F1', '#F43F5E'],
                  },
                  {
                    id: 'emerald' as ColorTheme,
                    name: 'Emerald & Magenta',
                    desc: 'Vivid emerald, sharp magenta, tangerine',
                    swatches: ['#059669', '#DB2777', '#EA580C'],
                  },
                ]
              ).map((theme) => {
                const active = nudgeSettings.colorTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onUpdateNudgeSettings({ colorTheme: theme.id })}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-sage-soft border-sage ring-1 ring-sage'
                        : 'bg-cream border-stone-border hover:border-stone-strong'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{theme.name}</span>
                      <span className="block text-[11px] text-umber">{theme.desc}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                      {theme.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="w-4.5 h-4.5 rounded-full border border-white/60 shadow-xs"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Task & Mini-Task Rewards */}
          <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                Task &amp; Mini-Task Rewards
              </h2>
              <FlaskConical className="w-4.5 h-4.5 text-sage" />
            </div>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <span className="text-xs text-umber leading-relaxed">
                Unlock 3 short, sharp facts &amp; statements after every completed mini-task or task (162 offline sparks + optional AI refresh).
              </span>
              <input
                type="checkbox"
                checked={nudgeSettings.scienceFactRewardsEnabled}
                onChange={(e) =>
                  onUpdateNudgeSettings({ scienceFactRewardsEnabled: e.target.checked })
                }
                className="w-4.5 h-4.5 accent-sage rounded shrink-0 mt-0.5"
              />
            </label>

            <div>
              <label htmlFor="reward-topic-mode" className="block text-xs font-medium text-umber mb-1">
                Reward style
              </label>
              <select
                id="reward-topic-mode"
                value={nudgeSettings.rewardTopicMode}
                disabled={!nudgeSettings.scienceFactRewardsEnabled}
                onChange={(e) =>
                  onUpdateNudgeSettings({ rewardTopicMode: e.target.value as RewardTopicMode })
                }
                className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink disabled:opacity-50"
              >
                <option value="balanced">Balanced: History + Philosophy + Science</option>
                <option value="science">Science Only</option>
                <option value="history">History Only</option>
                <option value="philosophy">Philosophy Only</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onPreviewScienceFacts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-strong bg-cream text-ink hover:bg-linen transition-colors whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5 text-sage" />
              <span>Preview 3 Sparks</span>
            </button>
          </section>

          {/* Time-Blindness Calibration */}
          <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                Time-Blindness Calibration
              </h2>
              <Clock className="w-4.5 h-4.5 text-sage" />
            </div>
            {calibration ? (
              <>
                <p className="text-sm text-umber leading-relaxed">{calibration.insight}</p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="bg-cream border border-stone-border rounded-lg p-2.5">
                    <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {calibration.avgEstimated}m
                    </p>
                    <p className="text-[11px] text-umber">Avg Estimated</p>
                  </div>
                  <div className="bg-cream border border-stone-border rounded-lg p-2.5">
                    <p className="font-mono text-sm font-semibold text-sage tabular-nums">
                      {calibration.avgActual}m
                    </p>
                    <p className="text-[11px] text-umber">Avg Actual</p>
                  </div>
                  <div className="bg-cream border border-stone-border rounded-lg p-2.5">
                    <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {calibration.count}
                    </p>
                    <p className="text-[11px] text-umber">Tracked Steps</p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-umber leading-relaxed">
                Complete at least 2 micro-steps during Focus Timer sessions and Hearth will gently compare your estimated vs. actual times here—no judgment, just steady time intuition.
              </p>
            )}
          </section>
          {/* Weekly Rhythm & Natural Focus Window (Strictly Non-Gamified) */}
          <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Weekly Rhythm & Focus Window
                </h2>
                <p className="text-xs text-umber">
                  Quiet days are neutral—this simply shows when your energy naturally flows.
                </p>
              </div>
              <BarChart3 className="w-4.5 h-4.5 text-sage shrink-0" />
            </div>

            {(() => {
              const maxSteps = Math.max(1, ...weeklyInsights.days.map((d) => d.steps));
              return (
                <div className="grid grid-cols-7 gap-2 items-end pt-2" aria-label="Steps completed over the last 7 days">
                  {weeklyInsights.days.map((day) => {
                    const heightPct = day.steps > 0 ? Math.max(18, Math.round((day.steps / maxSteps) * 100)) : 8;
                    return (
                      <div key={day.date} className="flex flex-col items-center gap-1.5">
                        <span className="text-[10px] font-mono tabular-nums text-umber">
                          {day.steps > 0 ? day.steps : '·'}
                        </span>
                        <div className="w-full h-16 flex items-end justify-center">
                          <div
                            title={`${day.dayLabel}: ${day.steps} steps, ${day.focusMinutes}m focused`}
                            className={`w-full max-w-[26px] rounded-t-md transition-all ${
                              day.steps > 0 ? 'bg-sage/80' : 'bg-linen'
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-umber">{day.dayLabel}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {weeklyInsights.peakWindow ? (
              <div className="p-3 rounded-lg bg-sage-soft/60 border border-sage/20 space-y-1 text-xs">
                <p className="font-semibold text-sage-dark">
                  Peak Focus Window: {weeklyInsights.peakWindow.label} ({weeklyInsights.peakWindow.sharePct}% of completions)
                </p>
                <p className="text-ink/85 leading-relaxed">{weeklyInsights.peakWindow.advice}</p>
              </div>
            ) : (
              <p className="text-xs text-umber leading-relaxed">
                Finish at least 5 steps or focus sessions and Hearth will spot your natural peak focus window here.
              </p>
            )}
          </section>

          {/* Compact Keyboard Shortcuts Reference */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-ink">Keyboard Shortcuts</h2>
              <Keyboard className="w-4 h-4 text-sage" />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-umber">
              <div className="flex items-center justify-between bg-cream px-2.5 py-1.5 rounded-md border border-stone-border">
                <span>Brain Dump</span>
                <kbd className="font-mono text-[11px] font-semibold text-ink">B</kbd>
              </div>
              <div className="flex items-center justify-between bg-cream px-2.5 py-1.5 rounded-md border border-stone-border">
                <span>One Thing Mode</span>
                <kbd className="font-mono text-[11px] font-semibold text-ink">O</kbd>
              </div>
              <div className="flex items-center justify-between bg-cream px-2.5 py-1.5 rounded-md border border-stone-border">
                <span>Focus Timer</span>
                <kbd className="font-mono text-[11px] font-semibold text-ink">F</kbd>
              </div>
              <div className="flex items-center justify-between bg-cream px-2.5 py-1.5 rounded-md border border-stone-border">
                <span>Switch Tabs</span>
                <kbd className="font-mono text-[11px] font-semibold text-ink">1 – 5</kbd>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Collapsible Saved Sparks Collection */}
      <section
        aria-labelledby="saved-sparks-heading"
        className="bg-paper border border-stone-border rounded-xl overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setSavedSparksOpen((open) => !open)}
          aria-expanded={savedSparksOpen}
          className="w-full min-h-[44px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-cream/60 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Bookmark className="w-5 h-5 text-ochre shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="saved-sparks-heading" className="font-display text-lg font-semibold text-ink">
                  Saved Sparks
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-ochre-soft text-ochre tabular-nums">
                  {profile.savedSparks.length} saved
                </span>
              </div>
              <p className="text-xs text-umber mt-0.5 truncate">
                Your bookmarked History, Philosophy &amp; Science facts from completed tasks.
              </p>
            </div>
          </div>
          {savedSparksOpen ? (
            <ChevronUp className="w-5 h-5 text-umber shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-umber shrink-0" />
          )}
        </button>

        {savedSparksOpen && (
          <div className="px-6 pb-6 pt-3 border-t border-stone-border/80 space-y-4">
            {profile.savedSparks.length === 0 ? (
              <p className="text-xs text-umber leading-relaxed">
                No sparks saved yet. Tap the bookmark icon on any reward spark after finishing a mini-task (or click Preview 3 Sparks above) to keep favourites here.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter saved sparks by category">
                  {(['All', 'History', 'Philosophy', 'Science'] as const).map((cat) => {
                    const active = savedCategoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSavedCategoryFilter(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-sage text-white border-sage'
                            : 'bg-cream border-stone-border text-umber hover:text-ink'
                        }`}
                      >
                        {cat} ({savedSparkCounts[cat]})
                      </button>
                    );
                  })}
                </div>

                {filteredSavedSparks.length === 0 ? (
                  <p className="text-xs text-umber">No saved {savedCategoryFilter} sparks yet.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredSavedSparks.map((spark) => {
                      const cat: RewardCategory =
                        spark.category === 'History' || spark.category === 'Philosophy'
                          ? spark.category
                          : 'Science';
                      const catBadgeClass =
                        cat === 'History'
                          ? 'bg-ochre-soft text-ochre border border-ochre/25'
                          : cat === 'Philosophy'
                          ? 'bg-clay-soft text-clay-dark border border-clay/25'
                          : 'bg-sage-soft text-sage-dark border border-sage/25';
                      return (
                        <article
                          key={spark.id}
                          className="p-3.5 rounded-xl bg-cream border border-stone-border flex items-start gap-3"
                        >
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${catBadgeClass}`}>
                                {cat}
                              </span>
                              <span className="font-mono text-[10px] text-umber tabular-nums">
                                {spark.year}
                              </span>
                              <span className="text-[10px] text-umber">{spark.field}</span>
                            </div>
                            <h3 className="font-display text-sm font-semibold text-ink leading-snug">
                              {spark.title}
                            </h3>
                            <p className="text-xs text-umber leading-relaxed">{spark.fact}</p>
                          </div>

                          <div className="flex flex-col items-center gap-1 shrink-0">
                            {speechAvailable && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleReadSavedSpark(
                                    spark.id,
                                    `${cat}. ${spark.year}, ${spark.field}. ${spark.title}. ${spark.fact}`
                                  )
                                }
                                aria-label={speakingSparkId === spark.id ? 'Stop reading spark' : `Read ${spark.title} aloud`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors"
                              >
                                {speakingSparkId === spark.id ? (
                                  <Square className="w-3.5 h-3.5 fill-current text-clay" />
                                ) : (
                                  <Volume2 className="w-4 h-4" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (speakingSparkId === spark.id) {
                                  stopSpeaking();
                                  setSpeakingSparkId(null);
                                }
                                onRemoveSavedSpark(spark.id);
                              }}
                              aria-label={`Remove ${spark.title} from Saved Sparks`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-umber hover:text-clay hover:bg-clay-soft/50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Siri & Hands-Free Driving Brain Dump (Collapsible) */}
      <section
        id="siri-driving-setup"
        aria-labelledby="siri-driving-heading"
        className="bg-paper border border-stone-border rounded-xl overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setSiriOpen((open) => !open)}
          aria-expanded={siriOpen}
          className="w-full min-h-[44px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-cream/60 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Car className="w-5 h-5 text-sage shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="siri-driving-heading" className="font-display text-lg sm:text-xl font-semibold text-ink">
                  Siri &amp; Hands-Free Driving Brain Dump
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-sage-soft text-sage-dark">
                  Code: {nudgeSettings.siriCode}
                </span>
              </div>
              <p className="text-xs text-umber mt-0.5 truncate">
                iPhone Shortcuts setup, link code, copyable endpoints &amp; live driving simulator.
              </p>
            </div>
          </div>
          {siriOpen ? (
            <ChevronUp className="w-5 h-5 text-umber shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-umber shrink-0" />
          )}
        </button>

        {siriOpen && (
          <div className="px-6 pb-6 pt-3 border-t border-stone-border/80 space-y-5">
            <p className="text-xs text-umber leading-relaxed">
              Connect iPhone Shortcuts so you can say “Hey Siri, Hearth Brain Dump” while driving—Hearth organizes your thoughts into mini-tasks and reads back a calm confirmation.
            </p>

            {/* Link Code + Auto-Import */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={handleSaveSiriCode} className="space-y-1.5">
            <label htmlFor="siri-link-code" className="block text-xs font-medium text-umber">
              Personal Siri Link Code
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="siri-link-code"
                type="text"
                value={siriCodeDraft}
                onChange={(e) => setSiriCodeDraft(e.target.value)}
                placeholder="hearth-amber-4821"
                className="flex-1 min-w-[160px] px-3 py-2 text-xs font-mono bg-cream border border-stone-border rounded-lg text-ink"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 whitespace-nowrap"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => handleCopyText('siri-code', nudgeSettings.siriCode)}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen whitespace-nowrap"
              >
                {copiedKey === 'siri-code' ? <Check className="w-3.5 h-3.5 text-sage" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'siri-code' ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextCode = generateLinkCode();
                  setSiriCodeDraft(nextCode);
                  onUpdateNudgeSettings({ siriCode: nextCode });
                }}
                className="px-2.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen whitespace-nowrap"
              >
                New Code
              </button>
            </div>
          </form>

          <label className="flex items-start justify-between gap-4 cursor-pointer p-3.5 rounded-xl bg-cream border border-stone-border self-end">
            <div>
              <span className="block text-sm font-medium text-ink">
                Auto-add Siri driving dumps straight to my list
              </span>
              <span className="block text-xs text-umber">
                Turn off if you prefer to review drafts inside the Brain Dump modal first.
              </span>
            </div>
            <input
              type="checkbox"
              checked={nudgeSettings.siriAutoImport}
              onChange={(e) => onUpdateNudgeSettings({ siriAutoImport: e.target.checked })}
              className="w-4.5 h-4.5 accent-sage rounded shrink-0 mt-0.5"
            />
          </label>
        </div>

        {/* Copyable URLs & Payload */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              key: 'siri-endpoint',
              label: 'Endpoint URL (POST)',
              value: `${origin}/api/siri/brain-dump`,
            },
            {
              key: 'siri-json',
              label: 'JSON Payload Template',
              value: JSON.stringify({ code: nudgeSettings.siriCode, text: '<Dictated Text>' }),
            },
            {
              key: 'siri-deeplink',
              label: '1-Tap Open-App Deep Link',
              value: `${origin}/?action=brain-dump&voice=1`,
            },
          ].map((entry) => (
            <div key={entry.key} className="p-3 rounded-xl bg-cream border border-stone-border space-y-2 flex flex-col justify-between">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-umber uppercase tracking-wide">
                  {entry.label}
                </p>
                <code className="block text-[11px] font-mono text-ink break-all">
                  {entry.value}
                </code>
              </div>
              <button
                type="button"
                onClick={() => handleCopyText(entry.key, entry.value)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen transition-colors w-full"
              >
                {copiedKey === entry.key ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-sage" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        {/* 4-Step Apple Shortcuts Guide */}
        <div className="p-4 rounded-xl bg-sage-soft/55 border border-sage/20 space-y-2">
          <h3 className="font-display text-sm font-semibold text-sage-dark">
            4-Step Apple Shortcuts Setup (“Hey Siri, Hearth Brain Dump”)
          </h3>
          <ol className="list-decimal list-inside space-y-1 text-xs text-ink leading-relaxed">
            <li>
              Open the iPhone <strong>Shortcuts</strong> app, tap <strong>+</strong>, and name the shortcut <strong>Hearth Brain Dump</strong>.
            </li>
            <li>
              Add <strong>Dictate Text</strong> (turn on <em>Stop Listening: After Pause</em> for hands-free driving).
            </li>
            <li>
              Add <strong>Get Contents of URL</strong>: paste the <strong>Endpoint URL</strong> above, set Method to <strong>POST</strong>, Request Body to <strong>JSON</strong>, add text key <code className="font-mono bg-paper px-1 rounded">code</code> = <code className="font-mono bg-paper px-1 rounded">{nudgeSettings.siriCode}</code>, and text key <code className="font-mono bg-paper px-1 rounded">text</code> = <em>Dictated Text</em>.
            </li>
            <li>
              Add <strong>Get Dictionary Value</strong> for key <code className="font-mono bg-paper px-1 rounded">spokenResponse</code>, then add <strong>Speak Text</strong> so Siri confirms your saved tasks safely over CarPlay or speaker.
            </li>
          </ol>
        </div>

        {/* Live Siri Driving Simulator */}
        <form onSubmit={handleSimulateSiriDump} className="p-4 rounded-xl bg-cream border border-stone-border space-y-3">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-clay" />
            <h3 className="font-display text-sm font-semibold text-ink">
              Live Siri Driving Simulator
            </h3>
          </div>
          <textarea
            rows={2}
            value={simText}
            onChange={(e) => setSimText(e.target.value)}
            placeholder="Speak or type a driving brain dump to test the exact Siri endpoint..."
            className="w-full px-3 py-2 text-xs bg-paper border border-stone-border rounded-lg text-ink resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={simSpeakReply}
                disabled={!speechAvailable}
                onChange={(e) => setSimSpeakReply(e.target.checked)}
                className="w-4 h-4 accent-sage rounded"
              />
              <span>Speak Siri’s reply aloud</span>
            </label>

            <button
              type="submit"
              disabled={simBusy || !simText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {simBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending to Hearth...</span>
                </>
              ) : (
                <>
                  <Car className="w-3.5 h-3.5" />
                  <span>Test Siri Brain Dump</span>
                </>
              )}
            </button>
          </div>

          {simReply && (
            <div
              role="status"
              className={`p-3 rounded-lg border text-xs space-y-1 ${
                simReply.ok
                  ? 'bg-sage-soft/75 border-sage/25 text-sage-dark'
                  : 'bg-clay-soft border-clay/25 text-clay-dark'
              }`}
            >
              <p className="font-semibold">
                Siri would say: “{simReply.spokenResponse}”
              </p>
              {simReply.ok && (
                <p className="text-[11px] opacity-90">
                  Parsed {simReply.taskCount ?? 0} task{(simReply.taskCount ?? 0) === 1 ? '' : 's'}
                  {simReply.usedFallback ? ' (local parser fallback — Gemini key not configured)' : ' (AI organized)'}
                  {typeof simReply.importedCount === 'number' && simReply.importedCount > 0
                    ? ` · Synced ${simReply.importedCount} dump${simReply.importedCount === 1 ? '' : 's'} into Hearth.`
                    : '.'}
                </p>
              )}
            </div>
          )}
        </form>
          </div>
        )}
      </section>

      {/* Break Reset Menu Editor (Collapsible) */}
      <section className="bg-paper border border-stone-border rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setBreakMenuOpen((open) => !open)}
          aria-expanded={breakMenuOpen}
          className="w-full min-h-[44px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-cream/60 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Coffee className="w-5 h-5 text-ochre shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Guided Break Menu
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-ochre-soft text-ochre tabular-nums">
                  {profile.breakMenu.length} ideas
                </span>
              </div>
              <p className="text-xs text-umber mt-0.5 truncate">
                Quick 3–5 minute restorative activities offered after Focus Timer sessions.
              </p>
            </div>
          </div>
          {breakMenuOpen ? (
            <ChevronUp className="w-5 h-5 text-umber shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-umber shrink-0" />
          )}
        </button>

        {breakMenuOpen && (
          <div className="px-6 pb-6 pt-3 border-t border-stone-border/80 space-y-3">
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {profile.breakMenu.map((item) => (
                <li
                  key={item}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-cream border border-stone-border text-xs text-ink"
                >
                  <span className="truncate">{item}</span>
                  {profile.breakMenu.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveBreakItem(item)}
                      aria-label={`Remove ${item}`}
                      className="p-1 text-umber hover:text-clay shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <form onSubmit={handleAddBreakItem} className="flex items-center gap-2 pt-1 max-w-lg">
              <input
                type="text"
                value={newBreakItem}
                onChange={(e) => setNewBreakItem(e.target.value)}
                placeholder="Add a 3-min restorative break idea..."
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
              />
              <button
                type="submit"
                disabled={!newBreakItem.trim()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Cross-Device Sync Vault + Local Backup & Reset (Collapsible) */}
      <section className="bg-paper border border-stone-border rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setSyncBackupOpen((open) => !open)}
          aria-expanded={syncBackupOpen}
          className="w-full min-h-[44px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-cream/60 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Cloud className="w-5 h-5 text-sage shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Cross-Device Sync Vault &amp; Local Backup
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-sage-soft text-sage-dark">
                  {syncCode ? `Linked: ${syncCode}` : 'Local auto-save active'}
                </span>
                {autoSyncStatus && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-ochre-soft text-ochre">
                    {autoSyncStatus}
                  </span>
                )}
              </div>
              <p className="text-xs text-umber mt-0.5 truncate">
                Optional encrypted sync, JSON export/restore &amp; workspace reset.
              </p>
            </div>
          </div>
          {syncBackupOpen ? (
            <ChevronUp className="w-5 h-5 text-umber shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-umber shrink-0" />
          )}
        </button>

        {syncBackupOpen && (
          <div className="px-6 pb-6 pt-3 border-t border-stone-border/80 space-y-5">
        <div className="space-y-3">
          <p className="text-xs text-umber">
            Capture on mobile, work on desktop—zero account needed. Add an optional passphrase to encrypt your snapshot client-side before syncing.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sync-code" className="block text-xs font-medium text-umber mb-1">
                Sync Code
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="sync-code"
                  type="text"
                  value={syncCode}
                  onChange={(e) => setSyncCode(e.target.value)}
                  placeholder="e.g., sage-lantern-a4f812b0"
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-cream border border-stone-border rounded-lg text-ink"
                />
                <button
                  type="button"
                  onClick={() => setSyncCode(generateSyncCode())}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen whitespace-nowrap"
                >
                  Generate
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sync-passphrase" className="block text-xs font-medium text-umber mb-1">
                Encryption passphrase (optional)
              </label>
              <input
                id="sync-passphrase"
                type="password"
                value={syncPassphrase}
                onChange={(e) => setSyncPassphrase(e.target.value)}
                placeholder="Leave blank or set a secret passphrase"
                className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-umber cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={nudgeSettings.autoSyncEnabled}
              disabled={!syncCode.trim() || Boolean(syncPassphrase.trim())}
              onChange={(e) => onUpdateNudgeSettings({ autoSyncEnabled: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-sage rounded shrink-0"
            />
            <span>
              <strong className="text-ink font-medium">Auto-sync changes in the background</strong>{' '}
              (pushes 4s after edits when using a Sync Code without a passphrase; encrypted vaults stay manual so your passphrase is never stored on disk).
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSyncPush(false)}
              disabled={syncBusy !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark disabled:opacity-50"
            >
              {syncBusy === 'push' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Save to Sync Vault</span>
            </button>

            <button
              type="button"
              onClick={handleSyncPull}
              disabled={syncBusy !== null || !syncCode.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen disabled:opacity-50"
            >
              {syncBusy === 'pull' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Pull from Sync Vault</span>
            </button>
          </div>

          {syncConflict && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-ochre-soft/75 border border-ochre/35 space-y-2.5 text-xs"
            >
              <div className="flex items-start gap-2 text-ink">
                <AlertTriangle className="w-4 h-4 text-ochre shrink-0 mt-0.5" />
                <span>{syncConflict}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncPull}
                  disabled={syncBusy !== null}
                  className="px-3 py-1.5 rounded-lg font-semibold bg-sage text-white hover:bg-sage-dark"
                >
                  Pull Newer Version
                </button>
                <button
                  type="button"
                  onClick={() => handleSyncPush(true)}
                  disabled={syncBusy !== null}
                  className="px-3 py-1.5 rounded-lg font-semibold border border-stone-strong bg-paper text-ink hover:bg-linen"
                >
                  Force Overwrite Vault
                </button>
              </div>
            </div>
          )}

          {syncMessage && (
            <p className="text-xs text-sage-dark font-medium" role="status">
              {syncMessage}
            </p>
          )}

          <p className="text-[11px] text-umber/90 leading-relaxed">
            Storage note: Sync Vault uses the server’s configured storage directory (set{' '}
            <code className="font-mono text-ink">SYNC_DATA_DIR</code> on a persistent volume when self-hosting). On ephemeral hosting containers, use Export JSON Backup below for long-term archival.
          </p>
        </div>

        <div className="pt-5 border-t border-stone-border/80 space-y-3">
          <div>
            <h3 className="font-display text-base font-semibold text-ink">Local JSON Backup & Reset</h3>
            <p className="text-xs text-umber mt-0.5">
              Everything is always saved automatically in this browser with zero login required.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON Backup</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Restore Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />

            {confirmReset ? (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                    setBackupMessage('Fresh starter workspace restored.');
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark whitespace-nowrap"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-clay hover:bg-clay-soft/60 transition-colors whitespace-nowrap ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Workspace</span>
              </button>
            )}
          </div>

          {backupMessage && (
            <p className="text-xs text-sage-dark font-medium" role="status">
              {backupMessage}
            </p>
          )}
        </div>
          </div>
        )}
      </section>
    </div>
  );
}
