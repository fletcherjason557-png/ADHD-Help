import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Clock,
  Cloud,
  Coffee,
  Download,
  Keyboard,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  User,
  Volume2,
} from 'lucide-react';
import type { AppState, ChimeStyle, NudgeSettings, UserProfile } from '../types';
import {
  getTimeCalibrationSummary,
  getWeeklyAndChronotypeInsights,
  normalizeAppState,
} from '../lib/store';
import {
  getBrowserNotificationPermission,
  playSoftChime,
  requestBrowserNotificationPermission,
} from '../lib/audio';
import {
  SyncConflictError,
  generateSyncCode,
  loadSyncMeta,
  pullSyncState,
  pushSyncState,
} from '../lib/sync';

interface SettingsAndInsightsViewProps {
  profile: UserProfile;
  nudgeSettings: NudgeSettings;
  fullState: AppState;
  autoSyncStatus: string | null;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateNudgeSettings: (patch: Partial<NudgeSettings>) => void;
  onTriggerTestNudge: () => void;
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
  autoSyncStatus,
  onUpdateProfile,
  onUpdateNudgeSettings,
  onTriggerTestNudge,
  onImportState,
  onResetAll,
}: SettingsAndInsightsViewProps) {
  const [nameInput, setNameInput] = useState(profile.name);
  const [notifPerm, setNotifPerm] = useState(getBrowserNotificationPermission());
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [newBreakItem, setNewBreakItem] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync Vault state
  const [syncCode, setSyncCode] = useState(() => loadSyncMeta().syncCode);
  const [syncPassphrase, setSyncPassphrase] = useState('');
  const [syncBusy, setSyncBusy] = useState<'push' | 'pull' | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(profile.name);
  }, [profile.name]);

  const calibration = useMemo(
    () => getTimeCalibrationSummary(profile.calibrationSamples),
    [profile.calibrationSamples]
  );

  const weeklyInsights = useMemo(
    () => getWeeklyAndChronotypeInsights(profile.completionHistory),
    [profile.completionHistory]
  );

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
            <label className="flex items-center justify-between gap-4 cursor-pointer">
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

        {/* Right Column: Profile + Time-Blindness Calibration */}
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

      {/* Break Reset Menu Editor */}
      <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Guided Break Menu
            </h2>
            <p className="text-xs text-umber">
              Quick 3–5 minute restorative activities offered after Focus Timer sessions so breaks don’t turn into doomscrolling.
            </p>
          </div>
          <Coffee className="w-4.5 h-4.5 text-ochre shrink-0" />
        </div>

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
      </section>

      {/* Cross-Device Sync Vault + Local Backup & Reset */}
      <section className="bg-paper border border-stone-border rounded-xl p-6 space-y-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="w-4.5 h-4.5 text-sage" />
              <h2 className="font-display text-lg font-semibold text-ink">
                Cross-Device Sync Vault (Optional)
              </h2>
            </div>
            {autoSyncStatus && (
              <span className="text-xs font-medium text-sage-dark bg-sage-soft/70 px-2.5 py-0.5 rounded-full">
                {autoSyncStatus}
              </span>
            )}
          </div>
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
      </section>
    </div>
  );
}
