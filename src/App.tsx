import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Palette, Sparkles, WifiOff } from 'lucide-react';
import type {
  ActiveNudge,
  AmbientSound,
  AppState,
  BrainDumpDraftTask,
  ColorTheme,
  EnergyLevel,
  FocusState,
  NudgeSettings,
  RecurrenceRule,
  RoutineTemplate,
  ScienceFact,
  ScienceRewardState,
  ShrinkErrorState,
  SiriInboxItem,
  StuckReason,
  Task,
  TaskCategory,
  TimeBlock,
  UndoAction,
  UserProfile,
  ViewTab,
} from './types';
import {
  buildOfflineShrinkSteps,
  createInitialState,
  createSampleTasks,
  getTodayDateString,
  isWithinQuietHours,
  loadLastListReminderAt,
  loadPersistedFocus,
  loadPersistedState,
  makeId,
  normalizeAppState,
  pickGentleNudgeCopy,
  pickListProgressReminderCopy,
  pickRestartTaskCopy,
  pickStayOnTaskPingCopy,
  rolloverStateForToday,
  saveLastListReminderAt,
  savePersistedFocus,
  savePersistedState,
} from './lib/store';
import {
  SyncConflictError,
  loadSyncMeta,
  pushSyncState,
} from './lib/sync';
import {
  acquireWakeLock,
  installIosAudioUnlock,
  playSoftChime,
  releaseWakeLock,
  sendBrowserNotification,
  setAmbientVolume,
  startAmbientSound,
  stopAmbientSound,
} from './lib/audio';
import {
  ackSiriInbox,
  fetchSiriInbox,
  speakText,
  syncSiriListStatus,
} from './lib/siri';
import { Sidebar } from './components/Sidebar';
import { TodayView } from './components/TodayView';
import { NudgeToast } from './components/NudgeToast';

const ProjectsView = lazy(() =>
  import('./components/ProjectsView').then((m) => ({ default: m.ProjectsView }))
);
const TaskLogView = lazy(() =>
  import('./components/TaskLogView').then((m) => ({ default: m.TaskLogView }))
);
const FocusSanctuaryView = lazy(() =>
  import('./components/FocusSanctuaryView').then((m) => ({ default: m.FocusSanctuaryView }))
);
const SettingsAndInsightsView = lazy(() =>
  import('./components/SettingsAndInsightsView').then((m) => ({ default: m.SettingsAndInsightsView }))
);
const BrainDumpModal = lazy(() =>
  import('./components/BrainDumpModal').then((m) => ({ default: m.BrainDumpModal }))
);
const EveningWindDownModal = lazy(() =>
  import('./components/EveningWindDownModal').then((m) => ({ default: m.EveningWindDownModal }))
);
const ScienceFactsRewardModal = lazy(() =>
  import('./components/ScienceFactsRewardModal').then((m) => ({ default: m.ScienceFactsRewardModal }))
);

const VIEW_LABELS: Record<ViewTab, string> = {
  today: 'Today',
  projects: 'Big Projects',
  tasks: 'All Tasks',
  focus: 'Focus Timer',
  settings: 'Settings & Insights',
};

const DEFAULT_TITLE = 'Hearth — ADHD Task & Focus Companion';

function formatTabClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [focus, setFocus] = useState<FocusState>(() => loadPersistedFocus());

  const [activeTab, setActiveTab] = useState<ViewTab>('today');
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [brainDumpAutoVoice, setBrainDumpAutoVoice] = useState(false);
  const [brainDumpInitText, setBrainDumpInitText] = useState('');
  const [brainDumpAutoAnalyze, setBrainDumpAutoAnalyze] = useState(false);
  const [brainDumpAutoOrganizeVoice, setBrainDumpAutoOrganizeVoice] = useState(false);
  const [brainDumpInitDrafts, setBrainDumpInitDrafts] = useState<BrainDumpDraftTask[] | undefined>(undefined);
  const [brainDumpInitEncouragement, setBrainDumpInitEncouragement] = useState<string | null>(null);
  const [windDownOpen, setWindDownOpen] = useState(false);
  const [activeNudge, setActiveNudge] = useState<ActiveNudge | null>(null);
  const [scienceReward, setScienceReward] = useState<ScienceRewardState | null>(null);
  const [loadingMoreFacts, setLoadingMoreFacts] = useState(false);
  const [factRefreshNotice, setFactRefreshNotice] = useState<string | null>(null);
  const [lastListReminderAt, setLastListReminderAt] = useState<number>(() => loadLastListReminderAt());
  const [siriSectionOpenSignal, setSiriSectionOpenSignal] = useState(0);
  const [shrinkingStepId, setShrinkingStepId] = useState<string | null>(null);
  const [shrinkError, setShrinkError] = useState<ShrinkErrorState | null>(null);

  // Explicit session playback flag so browser autoplay blocks never leave UI lying about active sound
  const [isAmbientPlaying, setIsAmbientPlaying] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [autoSyncStatus, setAutoSyncStatus] = useState<string | null>(null);
  const autoSyncInitRef = useRef(false);

  const lastInteractionRef = useRef<number>(Date.now());
  const lastListReminderAtRef = useRef<number>(lastListReminderAt);
  lastListReminderAtRef.current = lastListReminderAt;
  const snoozeUntilRef = useRef<number>(0);
  const nudgeRotationRef = useRef<number>(0);
  const listReminderRotationRef = useRef<number>(0);
  const snoozeCountsRef = useRef<Record<string, number>>({});
  const siriSyncBusyRef = useRef(false);
  const siriDeepLinkHandledRef = useRef(false);
  const lastStayOnTaskPingRef = useRef<number>(Date.now());
  const stayOnTaskRotationRef = useRef<number>(0);
  const lastRestartPingRef = useRef<number>(Date.now());
  const restartRotationRef = useRef<number>(0);
  const focusPausedAtRef = useRef<number | null>(null);

  // Persist app state & active focus timer cleanly to localStorage
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  useEffect(() => {
    savePersistedFocus(focus);
  }, [focus]);

  // Sync visual colour theme attribute + mobile browser theme-color meta tag
  useEffect(() => {
    const theme = state.nudgeSettings.colorTheme;
    document.documentElement.dataset.theme = theme;
    const metaHex: Record<ColorTheme, string> = {
      cobalt: '#2563EB',
      midnight: '#0A0F1F',
      emerald: '#059669',
    };
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', metaHex[theme]);
    }
  }, [state.nudgeSettings.colorTheme]);

  // Unlock Web Audio on first user touch/click for iOS Safari
  useEffect(() => {
    return installIosAudioUnlock();
  }, []);

  // Track when Focus Timer is paused mid-session for Task Restart nudges
  useEffect(() => {
    if (
      !focus.isRunning &&
      focus.mode === 'focus' &&
      focus.remainingSeconds > 0 &&
      focus.remainingSeconds < focus.durationSeconds
    ) {
      if (focusPausedAtRef.current === null) {
        focusPausedAtRef.current = Date.now();
      }
    } else {
      focusPausedAtRef.current = null;
    }
  }, [focus.durationSeconds, focus.isRunning, focus.mode, focus.remainingSeconds]);

  // Screen Wake Lock while Focus Timer is actively running (gracefully ignored if unsupported)
  useEffect(() => {
    if (!focus.isRunning) {
      void releaseWakeLock();
      return;
    }
    void acquireWakeLock();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void releaseWakeLock();
    };
  }, [focus.isRunning]);

  // Automatic midnight rollover if tab stays open overnight
  useEffect(() => {
    const checkRollover = () => {
      setState((prev) => rolloverStateForToday(prev));
    };
    const interval = window.setInterval(checkRollover, 60_000);
    window.addEventListener('focus', checkRollover);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkRollover);
    };
  }, []);

  // Stop ambient sound cleanly on unmount
  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  // Mirror live countdown in browser tab title for time blindness support
  useEffect(() => {
    if (focus.isRunning && focus.remainingSeconds > 0) {
      const prefix = focus.mode === 'break' ? 'Break' : 'Focus';
      document.title = `${formatTabClock(focus.remainingSeconds)} · ${prefix} · Hearth`;
    } else {
      document.title = DEFAULT_TITLE;
    }
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [focus.isRunning, focus.mode, focus.remainingSeconds]);

  // Track network status for calm offline PWA indicator
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Optional debounced background Auto-Sync (4s) for unencrypted Sync Codes
  useEffect(() => {
    if (!state.nudgeSettings.autoSyncEnabled) {
      setAutoSyncStatus(null);
      return;
    }
    if (!autoSyncInitRef.current) {
      autoSyncInitRef.current = true;
      return;
    }
    const meta = loadSyncMeta();
    if (!meta.syncCode.trim() || meta.syncCode.trim().length < 8) return;

    setAutoSyncStatus('Pending sync…');
    const timer = window.setTimeout(() => {
      setAutoSyncStatus('Syncing…');
      pushSyncState(meta.syncCode, stateRef.current, '')
        .then(() => {
          setAutoSyncStatus('Auto-synced');
        })
        .catch((err) => {
          if (err instanceof SyncConflictError) {
            setAutoSyncStatus('Conflict — open Sync Vault');
          } else {
            setAutoSyncStatus('Sync paused (offline)');
          }
        });
    }, 4000);

    return () => window.clearTimeout(timer);
  }, [state]);

  // Global keyboard shortcuts outside text inputs (B, O, F, 1-5)
  useEffect(() => {
    const tabKeys: Record<string, ViewTab> = {
      '1': 'today',
      '2': 'projects',
      '3': 'tasks',
      '4': 'focus',
      '5': 'settings',
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing || brainDumpOpen || windDownOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        setBrainDumpAutoVoice(false);
        setBrainDumpOpen(true);
        return;
      }
      if (key === 'o') {
        e.preventDefault();
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            oneThingMode: !prev.profile.oneThingMode,
          },
        }));
        setActiveTab('today');
        return;
      }
      if (key === 'f') {
        e.preventDefault();
        setActiveTab('focus');
        return;
      }
      const nextTab = tabKeys[key];
      if (nextTab) {
        e.preventDefault();
        setActiveTab(nextTab);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [brainDumpOpen, windDownOpen]);

  const dailyCap = state.profile.bareMinimumMode ? 1 : 3;

  const activeTasks = useMemo(
    () => state.tasks.filter((t) => t.status === 'active'),
    [state.tasks]
  );

  const dailyTasks = useMemo(
    () => activeTasks.filter((t) => t.category === 'daily'),
    [activeTasks]
  );

  const activeProjects = useMemo(
    () => activeTasks.filter((t) => t.category === 'project'),
    [activeTasks]
  );

  const completedProjects = useMemo(
    () => state.tasks.filter((t) => t.category === 'project' && t.status === 'completed'),
    [state.tasks]
  );

  const laterTasksCount = useMemo(
    () => activeTasks.filter((t) => t.category === 'later').length,
    [activeTasks]
  );

  const hasStarterSamples = useMemo(
    () => state.tasks.some((t) => t.isStarterSample),
    [state.tasks]
  );

  const touchActivity = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  const triggerGentleNudge = useCallback(
    (forceKind?: 'checkin' | 'idle', ignoreQuietHours = false) => {
      const settings = stateRef.current.nudgeSettings;
      if (
        !ignoreQuietHours &&
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }

      const targetTask = dailyTasks[0] ?? activeProjects[0] ?? activeTasks[0];
      const nextStep = targetTask?.microSteps.find((s) => !s.done);
      const snoozeKey = nextStep ? `${targetTask?.id}:${nextStep.id}` : targetTask?.id ?? 'none';
      const snoozeCount = snoozeCountsRef.current[snoozeKey] ?? 0;

      const copy = pickGentleNudgeCopy(
        forceKind ?? 'checkin',
        targetTask?.title,
        nextStep?.label,
        nextStep?.minutes,
        snoozeCount,
        nudgeRotationRef.current++
      );

      playSoftChime(settings.chimeStyle, 'nudge');
      if (settings.browserNotificationsEnabled) {
        sendBrowserNotification('Hearth · Gentle Nudge', copy.message);
      }

      setActiveNudge({
        id: makeId('nudge'),
        kind: forceKind ?? 'checkin',
        title: copy.title,
        message: copy.message,
        taskId: targetTask?.id,
        stepId: nextStep?.id,
        createdAt: Date.now(),
        offerPark: copy.offerPark,
      });
    },
    [activeProjects, activeTasks, dailyTasks]
  );

  // Background Smart Nudge Scheduler
  useEffect(() => {
    if (!state.nudgeSettings.enabled) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (focus.isRunning || brainDumpOpen || windDownOpen || now < snoozeUntilRef.current) return;

      const settings = stateRef.current.nudgeSettings;
      if (isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)) {
        return;
      }

      const checkInMs = settings.checkInIntervalMinutes * 60 * 1000;
      const idleMs = settings.idleTaskMinutes * 60 * 1000;
      const sinceInteraction = now - lastInteractionRef.current;

      if (sinceInteraction >= checkInMs) {
        lastInteractionRef.current = now;
        const hasIdlePriority = dailyTasks.some(
          (t) => now - new Date(t.lastTouchedAt).getTime() >= idleMs
        );
        triggerGentleNudge(hasIdlePriority ? 'idle' : 'checkin', false);
      }
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [
    brainDumpOpen,
    windDownOpen,
    dailyTasks,
    focus.isRunning,
    state.nudgeSettings.enabled,
    triggerGentleNudge,
  ]);

  // Regular List-Progress Reminder Trigger & Scheduler
  const triggerListReminder = useCallback(
    (ignoreQuietHours = false) => {
      const current = stateRef.current;
      const settings = current.nudgeSettings;
      if (
        !ignoreQuietHours &&
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }

      const active = current.tasks.filter((t) => t.status === 'active');
      if (!ignoreQuietHours && settings.listReminderOnlyWhenTasksRemain && active.length === 0) {
        return;
      }

      const dailyOpen = active.filter((t) => t.category === 'daily');
      const projectOpen = active.filter((t) => t.category === 'project');
      const targetTask = dailyOpen[0] ?? projectOpen[0] ?? active[0];
      const nextStep = targetTask?.microSteps.find((s) => !s.done);

      const copy = pickListProgressReminderCopy({
        activeTasksCount: active.length,
        dailyRemainingCount: dailyOpen.length,
        stepsCompletedToday: current.profile.stepsCompletedToday,
        nextTaskTitle: targetTask?.title,
        nextStepLabel: nextStep?.label,
        nextStepMinutes: nextStep?.minutes,
        rotationIndex: listReminderRotationRef.current++,
      });

      const now = Date.now();
      setLastListReminderAt(now);
      saveLastListReminderAt(now);

      playSoftChime(settings.chimeStyle, 'nudge');
      if (settings.browserNotificationsEnabled) {
        sendBrowserNotification(copy.title, copy.message);
      }
      if (settings.speakReminders) {
        speakText(copy.spokenResponse);
      }

      setActiveNudge({
        id: makeId('listrem'),
        kind: 'list-reminder',
        title: copy.title,
        message: copy.message,
        taskId: targetTask?.id,
        stepId: nextStep?.id,
        createdAt: now,
      });
    },
    []
  );

  useEffect(() => {
    if (!state.nudgeSettings.listReminderEnabled) return;

    const checkListReminder = () => {
      const now = Date.now();
      if (
        focus.isRunning ||
        brainDumpOpen ||
        windDownOpen ||
        Boolean(scienceReward) ||
        now < snoozeUntilRef.current
      ) {
        return;
      }
      const settings = stateRef.current.nudgeSettings;
      if (
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }
      const freqMs = Math.max(5, settings.listReminderFrequencyMinutes) * 60_000;
      if (now - lastListReminderAtRef.current >= freqMs) {
        triggerListReminder(false);
      }
    };

    const interval = window.setInterval(checkListReminder, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkListReminder();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkListReminder);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkListReminder);
    };
  }, [
    brainDumpOpen,
    focus.isRunning,
    scienceReward,
    state.nudgeSettings.listReminderEnabled,
    state.nudgeSettings.listReminderFrequencyMinutes,
    triggerListReminder,
    windDownOpen,
  ]);

  // Frequent Stay-On-Task Ping Trigger & Scheduler
  const triggerStayOnTaskPing = useCallback(
    (ignoreQuietHours = false) => {
      const current = stateRef.current;
      const settings = current.nudgeSettings;
      if (
        !ignoreQuietHours &&
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }

      const active = current.tasks.filter((t) => t.status === 'active');
      const focusTask =
        (focus.activeTaskId ? active.find((t) => t.id === focus.activeTaskId) : undefined) ??
        dailyTasks[0] ??
        activeProjects[0] ??
        active[0];
      const nextStep =
        focusTask?.microSteps.find((s) => s.id === focus.activeStepId && !s.done) ??
        focusTask?.microSteps.find((s) => !s.done);
      const elapsedMins =
        focus.isRunning && focus.mode === 'focus' && focus.sessionStartedAt
          ? Math.max(
              0,
              Math.floor(
                (focus.accumulatedFocusSeconds + (Date.now() - focus.sessionStartedAt) / 1000) / 60
              )
            )
          : 0;

      const copy = pickStayOnTaskPingCopy({
        taskTitle: focusTask?.title,
        stepLabel: nextStep?.label,
        minutesElapsed: elapsedMins,
        rotationIndex: stayOnTaskRotationRef.current++,
      });

      lastStayOnTaskPingRef.current = Date.now();
      playSoftChime(settings.chimeStyle, 'ping');
      if (settings.browserNotificationsEnabled) {
        sendBrowserNotification(copy.title, copy.message);
      }
      if (settings.speakReminders) {
        speakText(copy.spokenResponse);
      }

      setActiveNudge({
        id: makeId('stay'),
        kind: 'stay-on-task',
        title: copy.title,
        message: copy.message,
        taskId: focusTask?.id,
        stepId: nextStep?.id,
        createdAt: Date.now(),
      });
    },
    [activeProjects, dailyTasks, focus.accumulatedFocusSeconds, focus.activeStepId, focus.activeTaskId, focus.isRunning, focus.mode, focus.sessionStartedAt]
  );

  // Task Restart Reminder Trigger & Scheduler
  const triggerRestartNudge = useCallback(
    (ignoreQuietHours = false, forcePausedTask = false) => {
      const current = stateRef.current;
      const settings = current.nudgeSettings;
      if (
        !ignoreQuietHours &&
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }

      const active = current.tasks.filter((t) => t.status === 'active');
      const isPaused = forcePausedTask || focusPausedAtRef.current !== null;
      const partialTask = active.find(
        (t) => t.microSteps.some((s) => s.done) && t.microSteps.some((s) => !s.done)
      );
      const targetTask =
        (isPaused && focus.activeTaskId
          ? active.find((t) => t.id === focus.activeTaskId)
          : undefined) ??
        partialTask ??
        dailyTasks[0] ??
        activeProjects[0] ??
        active[0];

      if (!targetTask) return;
      const completedSteps = targetTask.microSteps.filter((s) => s.done).length;
      const totalSteps = targetTask.microSteps.length;
      const nextStep =
        targetTask.microSteps.find((s) => s.id === focus.activeStepId && !s.done) ??
        targetTask.microSteps.find((s) => !s.done);

      const copy = pickRestartTaskCopy({
        taskTitle: targetTask.title,
        stepLabel: nextStep?.label,
        completedSteps,
        totalSteps,
        isPausedTimer: isPaused && !forcePausedTask ? true : focusPausedAtRef.current !== null,
        rotationIndex: restartRotationRef.current++,
      });

      lastRestartPingRef.current = Date.now();
      playSoftChime(settings.chimeStyle, 'nudge');
      if (settings.browserNotificationsEnabled) {
        sendBrowserNotification(copy.title, copy.message);
      }
      if (settings.speakReminders) {
        speakText(copy.spokenResponse);
      }

      setActiveNudge({
        id: makeId('restart'),
        kind: 'restart',
        title: copy.title,
        message: copy.message,
        taskId: targetTask.id,
        stepId: nextStep?.id,
        createdAt: Date.now(),
      });
    },
    [activeProjects, dailyTasks, focus.activeStepId, focus.activeTaskId]
  );

  // Stay-on-task scheduler (ticks every 10s so 1-minute pulses feel responsive)
  useEffect(() => {
    if (!state.nudgeSettings.stayOnTaskEnabled) return;
    lastStayOnTaskPingRef.current = Date.now();

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (
        focus.quietSprint ||
        brainDumpOpen ||
        windDownOpen ||
        Boolean(scienceReward) ||
        now < snoozeUntilRef.current
      ) {
        return;
      }
      const settings = stateRef.current.nudgeSettings;
      if (
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }

      const activeCount = stateRef.current.tasks.filter((t) => t.status === 'active').length;
      const shouldPing = (focus.isRunning && focus.mode === 'focus') || activeCount > 0;
      if (!shouldPing) return;

      const intervalMs = Math.max(1, settings.stayOnTaskIntervalMinutes) * 60_000;
      if (now - lastStayOnTaskPingRef.current >= intervalMs) {
        triggerStayOnTaskPing(false);
      }
    }, 10_000);

    return () => window.clearInterval(timer);
  }, [
    brainDumpOpen,
    focus.isRunning,
    focus.mode,
    focus.quietSprint,
    scienceReward,
    state.nudgeSettings.stayOnTaskEnabled,
    state.nudgeSettings.stayOnTaskIntervalMinutes,
    triggerStayOnTaskPing,
    windDownOpen,
  ]);

  // Task restart scheduler (fires when focus timer is paused or a partially-done task sits untouched)
  useEffect(() => {
    if (!state.nudgeSettings.restartReminderEnabled) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (
        focus.isRunning ||
        brainDumpOpen ||
        windDownOpen ||
        Boolean(scienceReward) ||
        now < snoozeUntilRef.current
      ) {
        return;
      }
      const settings = stateRef.current.nudgeSettings;
      if (
        isWithinQuietHours(settings.quietHoursEnabled, settings.quietStartHour, settings.quietEndHour)
      ) {
        return;
      }

      const delayMs = Math.max(2, settings.restartReminderMinutes) * 60_000;
      if (now - lastRestartPingRef.current < delayMs) return;

      const pausedLongEnough =
        focusPausedAtRef.current !== null && now - focusPausedAtRef.current >= delayMs;

      const hasIdlePartialTask = stateRef.current.tasks.some((t) => {
        if (t.status !== 'active') return false;
        const hasDone = t.microSteps.some((s) => s.done);
        const hasTodo = t.microSteps.some((s) => !s.done);
        if (!hasDone || !hasTodo) return false;
        const touched = new Date(t.lastTouchedAt).getTime();
        return Number.isFinite(touched) && now - touched >= delayMs;
      });

      if (pausedLongEnough || hasIdlePartialTask) {
        triggerRestartNudge(false, pausedLongEnough);
      }
    }, 15_000);

    return () => window.clearInterval(timer);
  }, [
    brainDumpOpen,
    focus.isRunning,
    scienceReward,
    state.nudgeSettings.restartReminderEnabled,
    state.nudgeSettings.restartReminderMinutes,
    triggerRestartNudge,
    windDownOpen,
  ]);

  // Siri URL Deep-Link Handler (/?action=brain-dump&text=... or &voice=1&driving=1)
  useEffect(() => {
    if (siriDeepLinkHandledRef.current || typeof window === 'undefined') return;
    siriDeepLinkHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const action = (params.get('action') || params.get('siri') || '').toLowerCase();
    if (action !== 'brain-dump') return;

    const text = (params.get('text') || '').trim();
    const voice = params.get('voice') === '1' || params.get('driving') === '1';

    setBrainDumpInitDrafts(undefined);
    setBrainDumpInitEncouragement(null);
    if (text) {
      setBrainDumpInitText(text);
      setBrainDumpAutoAnalyze(true);
      setBrainDumpAutoVoice(false);
      setBrainDumpAutoOrganizeVoice(false);
      setBrainDumpOpen(true);
    } else if (voice) {
      setBrainDumpInitText('');
      setBrainDumpAutoAnalyze(false);
      setBrainDumpAutoVoice(true);
      setBrainDumpAutoOrganizeVoice(true);
      setBrainDumpOpen(true);
    } else {
      setBrainDumpOpen(true);
    }

    params.delete('action');
    params.delete('siri');
    params.delete('text');
    params.delete('voice');
    params.delete('driving');
    const cleanSearch = params.toString();
    const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }, []);

  // Siri Inbox Auto-Sync (imports driving brain dumps captured via Apple Shortcuts)
  const checkSiriInbox = useCallback(async (): Promise<number> => {
    const code = stateRef.current.nudgeSettings.siriCode;
    if (!code || code.length < 4 || siriSyncBusyRef.current) return 0;
    siriSyncBusyRef.current = true;
    try {
      const items: SiriInboxItem[] = await fetchSiriInbox(code);
      if (items.length === 0) return 0;

      const allDrafts: BrainDumpDraftTask[] = items.flatMap((item) =>
        item.tasks.map((t) => ({
          tempId: makeId('draft'),
          selected: true,
          title: t.title,
          notes: t.notes,
          category: t.category,
          estimatedMinutes: t.estimatedMinutes,
          energyLevel: t.energyLevel,
          recurrence: t.recurrence,
          dueLabel: t.dueLabel,
          dueAt: t.dueAt,
          timeBlock: t.timeBlock,
          microSteps: t.microSteps.map((s) => ({
            id: makeId('dstep'),
            label: s.label,
            minutes: s.minutes,
          })),
        }))
      );

      if (allDrafts.length === 0) {
        await ackSiriInbox(
          code,
          items.map((i) => i.id)
        );
        return 0;
      }

      const current = stateRef.current;
      if (current.nudgeSettings.siriAutoImport) {
        const nowIso = new Date().toISOString();
        const cap = current.profile.bareMinimumMode ? 1 : 3;
        let currentDailyCount = current.tasks.filter(
          (t) => t.status === 'active' && t.category === 'daily'
        ).length;

        const created: Task[] = allDrafts.map((d) => {
          let assignedCategory: TaskCategory = d.category;
          if (assignedCategory === 'daily') {
            if (currentDailyCount >= cap) {
              assignedCategory = 'later';
            } else {
              currentDailyCount += 1;
            }
          }
          const steps = d.microSteps.map((s) => ({
            id: makeId('step'),
            label: s.label.trim() || 'Start for 2 minutes',
            minutes: s.minutes,
            done: false,
          }));
          return {
            id: makeId('task'),
            title: d.title.trim(),
            notes: d.notes.trim(),
            category: assignedCategory,
            status: 'active',
            estimatedMinutes: steps.reduce((sum, s) => sum + s.minutes, 0) || d.estimatedMinutes,
            energyLevel: d.energyLevel || 'steady',
            recurrence: d.recurrence || 'none',
            dueLabel: d.dueLabel.trim() || undefined,
            dueAt: d.dueAt,
            timeBlock: d.timeBlock || 'anytime',
            createdAt: nowIso,
            lastTouchedAt: nowIso,
            microSteps: steps,
          };
        });

        setState((prev) => ({
          ...prev,
          profile: { ...prev.profile, hasSeenWelcome: true },
          tasks: [...created, ...prev.tasks],
        }));

        await ackSiriInbox(
          code,
          items.map((i) => i.id)
        );
        playSoftChime(current.nudgeSettings.chimeStyle, 'task');
        setActiveNudge({
          id: makeId('siri-imp'),
          kind: 'info',
          title: 'Siri Driving Dump imported',
          message: `Added ${created.length} task${created.length === 1 ? '' : 's'} from your hands-free voice note.`,
          createdAt: Date.now(),
        });
      } else {
        await ackSiriInbox(
          code,
          items.map((i) => i.id)
        );
        setBrainDumpInitText('');
        setBrainDumpAutoAnalyze(false);
        setBrainDumpAutoVoice(false);
        setBrainDumpInitDrafts(allDrafts);
        setBrainDumpInitEncouragement(items[0]?.encouragement || 'Captured via Siri while driving.');
        setBrainDumpOpen(true);
      }

      return items.length;
    } catch {
      return 0;
    } finally {
      siriSyncBusyRef.current = false;
    }
  }, []);

  useEffect(() => {
    void checkSiriInbox();
    const interval = window.setInterval(() => {
      void checkSiriInbox();
    }, 45_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkSiriInbox();
      }
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkSiriInbox, state.nudgeSettings.siriCode]);

  // Debounced Siri List Status Sync (powers iOS closed-app reminder endpoint)
  useEffect(() => {
    const code = state.nudgeSettings.siriCode;
    if (!code || code.length < 4) return;
    const timer = window.setTimeout(() => {
      const targetTask = dailyTasks[0] ?? activeProjects[0] ?? activeTasks[0];
      const nextStep = targetTask?.microSteps.find((s) => !s.done);
      void syncSiriListStatus(code, {
        activeTasksCount: activeTasks.length,
        dailyRemainingCount: dailyTasks.length,
        completedTodayCount: state.profile.stepsCompletedToday,
        nextTaskTitle: targetTask?.title,
        nextStepLabel: nextStep?.label,
        nextStepMinutes: nextStep?.minutes,
      });
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [
    activeProjects,
    activeTasks,
    dailyTasks,
    state.nudgeSettings.siriCode,
    state.profile.stepsCompletedToday,
  ]);

  // Drift-Free Timestamp Focus / Break Countdown Ticker (100% accurate wall-clock elapsed math)
  useEffect(() => {
    if (!focus.isRunning || !focus.endsAt) return;

    const syncClock = () => {
      const now = Date.now();
      setFocus((prev) => {
        if (!prev.isRunning || !prev.endsAt) return prev;
        const nextRemaining = Math.max(0, Math.ceil((prev.endsAt - now) / 1000));

        if (nextRemaining <= 0) {
          const finalSegment =
            prev.mode === 'focus' && prev.sessionStartedAt
              ? Math.max(0, Math.round((prev.endsAt - prev.sessionStartedAt) / 1000))
              : 0;
          return {
            ...prev,
            remainingSeconds: 0,
            endsAt: null,
            sessionStartedAt: null,
            accumulatedFocusSeconds: prev.accumulatedFocusSeconds + finalSegment,
            isRunning: false,
            awaitingCheckIn: prev.mode === 'focus',
            lastCompletedMinutes: Math.max(1, Math.round(prev.durationSeconds / 60)),
            quietSprint: false,
          };
        }

        if (nextRemaining === prev.remainingSeconds) {
          return prev;
        }

        return {
          ...prev,
          remainingSeconds: nextRemaining,
        };
      });
    };

    const interval = window.setInterval(syncClock, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [focus.isRunning, focus.endsAt]);

  // Race-free Halfway Chime Effect (never depends on synchronous React updater mutation)
  useEffect(() => {
    if (
      !focus.isRunning ||
      focus.mode !== 'focus' ||
      focus.halfwayChimePlayed ||
      focus.durationSeconds < 120 ||
      !state.nudgeSettings.halfwayChime
    ) {
      return;
    }
    const halfPoint = Math.floor(focus.durationSeconds / 2);
    if (focus.remainingSeconds > 0 && focus.remainingSeconds <= halfPoint) {
      playSoftChime(state.nudgeSettings.chimeStyle, 'halfway');
      setFocus((prev) => (prev.halfwayChimePlayed ? prev : { ...prev, halfwayChimePlayed: true }));
    }
  }, [
    focus.isRunning,
    focus.mode,
    focus.halfwayChimePlayed,
    focus.durationSeconds,
    focus.remainingSeconds,
    state.nudgeSettings.halfwayChime,
    state.nudgeSettings.chimeStyle,
  ]);

  // Detect Focus Session or Guided Break completion
  const prevRemainingRef = useRef<number>(focus.remainingSeconds);
  useEffect(() => {
    if (prevRemainingRef.current > 0 && focus.remainingSeconds === 0) {
      const settings = stateRef.current.nudgeSettings;

      if (focus.mode === 'break') {
        playSoftChime(settings.chimeStyle, 'breakDone');
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            'Hearth · Break Complete',
            'Welcome back. Ready to jump right back where you left off?'
          );
        }
        setActiveNudge({
          id: makeId('breakdone'),
          kind: 'info',
          title: 'Break complete — welcome back',
          message: 'Tap Resume Where I Left Off in Focus Timer whenever you’re ready.',
          createdAt: Date.now(),
        });
      } else {
        const completedMins = Math.max(1, Math.round(focus.durationSeconds / 60));
        const current = stateRef.current;

        playSoftChime(settings.chimeStyle, 'timerDone');
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            'Hearth · Focus Session Complete',
            `You focused for ${completedMins} minutes.`
          );
        }

        const completedNow = new Date();
        const nextProfile: UserProfile = {
          ...current.profile,
          focusMinutesToday: current.profile.focusMinutesToday + completedMins,
          focusSprintsCompleted: current.profile.focusSprintsCompleted + 1,
          todayLog: [
            {
              id: makeId('log'),
              label: `Completed ${completedMins}-minute Focus Session`,
              kind: 'sprint' as const,
              minutes: completedMins,
              at: completedNow.toISOString(),
            },
            ...current.profile.todayLog,
          ].slice(0, 60),
          completionHistory: [
            ...current.profile.completionHistory,
            {
              id: makeId('hist'),
              date: getTodayDateString(completedNow),
              hour: completedNow.getHours(),
              minutes: completedMins,
              kind: 'sprint' as const,
            },
          ].slice(-200),
        };

        setState((prev) => ({ ...prev, profile: nextProfile }));
        setActiveNudge({
          id: makeId('done'),
          kind: 'done',
          title: `Focus session complete (${completedMins} min)`,
          message: 'Check in on your step or take a 3–5 minute guided break.',
          createdAt: Date.now(),
        });
      }
    }
    prevRemainingRef.current = focus.remainingSeconds;
  }, [focus.durationSeconds, focus.mode, focus.remainingSeconds]);

  const handleToggleStep = useCallback(
    (taskId: string, stepId: string, actualMinutes?: number) => {
      touchActivity();
      setShrinkError(null);

      const current = stateRef.current;
      const nowIso = new Date().toISOString();
      let completedTask: Task | null = null;
      let stepNowDone = false;
      let toggledStepLabel = '';
      let toggledStepEst = 5;
      let toggledTaskTitle = '';

      const updatedTasks = current.tasks.map((t) => {
        if (t.id !== taskId) return t;
        toggledTaskTitle = t.title;
        const wasCompleted = t.status === 'completed';

        const newSteps = t.microSteps.map((s) => {
          if (s.id !== stepId) return s;
          stepNowDone = !s.done;
          toggledStepLabel = s.label;
          toggledStepEst = s.minutes;
          return {
            ...s,
            done: !s.done,
            actualMinutes: !s.done && actualMinutes ? actualMinutes : s.actualMinutes,
          };
        });

        const allDone = newSteps.length > 0 && newSteps.every((s) => s.done);
        const nextStatus: Task['status'] = allDone ? 'completed' : 'active';
        const updatedTask: Task = {
          ...t,
          microSteps: newSteps,
          status: nextStatus,
          lastTouchedAt: nowIso,
          completedAt: allDone ? nowIso : undefined,
          actualMinutesSpent:
            stepNowDone && actualMinutes
              ? (t.actualMinutesSpent ?? 0) + actualMinutes
              : t.actualMinutesSpent,
        };

        if (allDone && !wasCompleted) {
          completedTask = updatedTask;
        }

        return updatedTask;
      });

      let createdLogId: string | undefined;
      const newLogEntries = [...current.profile.todayLog];
      if (stepNowDone && toggledStepLabel) {
        createdLogId = makeId('log');
        newLogEntries.unshift({
          id: createdLogId,
          label: completedTask
            ? `Finished "${toggledTaskTitle}"`
            : `${toggledStepLabel} (${toggledTaskTitle})`,
          kind: completedTask ? 'task' : 'step',
          minutes: actualMinutes ?? toggledStepEst,
          at: nowIso,
        });
      }

      const newCalibration = [...current.profile.calibrationSamples];
      if (stepNowDone && actualMinutes && actualMinutes > 0) {
        newCalibration.push({
          id: makeId('cal'),
          taskTitle: toggledTaskTitle,
          estimatedMinutes: toggledStepEst,
          actualMinutes,
          at: nowIso,
        });
      }

      let createdHistoryId: string | undefined;
      const nextHistory = [...current.profile.completionHistory];
      if (stepNowDone) {
        const nowDate = new Date(nowIso);
        createdHistoryId = makeId('hist');
        nextHistory.push({
          id: createdHistoryId,
          date: getTodayDateString(nowDate),
          hour: nowDate.getHours(),
          minutes: actualMinutes ?? toggledStepEst,
          kind: 'step',
        });
      }

      const nextProfile: UserProfile = {
        ...current.profile,
        stepsCompletedToday: Math.max(
          0,
          current.profile.stepsCompletedToday + (stepNowDone ? 1 : -1)
        ),
        tasksCompletedTotal: current.profile.tasksCompletedTotal + (completedTask ? 1 : 0),
        projectsCompletedTotal:
          current.profile.projectsCompletedTotal +
          (completedTask && (completedTask as Task).category === 'project' ? 1 : 0),
        todayLog: newLogEntries.slice(0, 60),
        calibrationSamples: newCalibration.slice(-30),
        completionHistory: nextHistory.slice(-200),
      };

      setState({
        ...current,
        profile: nextProfile,
        tasks: updatedTasks,
      });

      if (stepNowDone && actualMinutes) {
        setFocus((prev) => ({
          ...prev,
          accumulatedFocusSeconds: 0,
          sessionStartedAt: prev.isRunning ? Date.now() : null,
        }));
      }

      delete snoozeCountsRef.current[`${taskId}:${stepId}`];

      const rewardEnabled = current.nudgeSettings.scienceFactRewardsEnabled;
      const undoStepAction: UndoAction = {
        label: 'Undo step',
        kind: 'uncomplete-step',
        taskId,
        stepId,
        wasTaskCompleted: Boolean(completedTask),
        wasProjectCompleted: Boolean(completedTask && (completedTask as Task).category === 'project'),
        logEntryId: createdLogId,
        historyEventId: createdHistoryId,
      };

      if (stepNowDone && rewardEnabled) {
        playSoftChime(current.nudgeSettings.chimeStyle, completedTask ? 'task' : 'step');
        setFactRefreshNotice(null);
        const topicMode = current.nudgeSettings.rewardTopicMode;
        void import('./lib/scienceFacts').then(({ drawThreeRewardSparks }) => {
          setScienceReward({
            id: makeId('sci'),
            stepLabel: toggledStepLabel,
            taskTitle: toggledTaskTitle,
            completedWholeTask: Boolean(completedTask),
            facts: drawThreeRewardSparks(topicMode),
            undoAction: undoStepAction,
          });
        });
      } else if (completedTask) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'task');
        const finished = completedTask as Task;
        setActiveNudge({
          id: makeId('win'),
          kind: 'done',
          title: finished.category === 'project' ? 'Project Complete' : 'Task Complete',
          message: `"${finished.title}" is finished.`,
          createdAt: Date.now(),
          undoAction: undoStepAction,
        });
      } else if (stepNowDone) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'step');
      }
    },
    [touchActivity]
  );

  const handleRefreshScienceFacts = useCallback(async () => {
    setLoadingMoreFacts(true);
    setFactRefreshNotice(null);
    const currentReward = scienceReward;
    const mode = stateRef.current.nudgeSettings.rewardTopicMode;
    const excludeTitles = currentReward ? currentReward.facts.map((f) => f.title) : [];
    const excludeIds = currentReward ? currentReward.facts.map((f) => f.id) : [];

    try {
      const { drawThreeRewardSparks, fetchAiScienceFacts } = await import('./lib/scienceFacts');
      const aiFacts = await fetchAiScienceFacts(excludeTitles, currentReward?.stepLabel, mode);
      if (aiFacts && aiFacts.length === 3) {
        setScienceReward((prev) => (prev ? { ...prev, id: makeId('sci'), facts: aiFacts } : prev));
        setFactRefreshNotice('Generated 3 fresh sparks with AI.');
      } else {
        const nextFacts = drawThreeRewardSparks(mode, excludeIds);
        setScienceReward((prev) => (prev ? { ...prev, id: makeId('sci'), facts: nextFacts } : prev));
        setFactRefreshNotice('Showing 3 more sparks from your curated History, Philosophy & Science deck.');
      }
    } finally {
      setLoadingMoreFacts(false);
    }
  }, [scienceReward]);

  const handlePreviewScienceFacts = useCallback(() => {
    setFactRefreshNotice(null);
    const topicMode = stateRef.current.nudgeSettings.rewardTopicMode;
    void import('./lib/scienceFacts').then(({ drawThreeRewardSparks }) => {
      setScienceReward({
        id: makeId('sci'),
        stepLabel: 'Preview reward',
        taskTitle: 'History · Philosophy · Science',
        completedWholeTask: false,
        facts: drawThreeRewardSparks(topicMode),
      });
    });
  }, []);

  const savedSparkIds = useMemo(
    () => new Set(state.profile.savedSparks.map((s) => s.id)),
    [state.profile.savedSparks]
  );

  const handleToggleSaveSpark = useCallback((spark: ScienceFact) => {
    setState((prev) => {
      const exists = prev.profile.savedSparks.some((s) => s.id === spark.id);
      const nextSaved = exists
        ? prev.profile.savedSparks.filter((s) => s.id !== spark.id)
        : [spark, ...prev.profile.savedSparks].slice(0, 200);
      return {
        ...prev,
        profile: {
          ...prev.profile,
          savedSparks: nextSaved,
        },
      };
    });
  }, []);

  const handleRemoveSavedSpark = useCallback((sparkId: string) => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        savedSparks: prev.profile.savedSparks.filter((s) => s.id !== sparkId),
      },
    }));
  }, []);

  const handleShrinkStep = useCallback(
    async (taskId: string, stepId: string) => {
      touchActivity();
      const targetTask = stateRef.current.tasks.find((t) => t.id === taskId);
      const targetStep = targetTask?.microSteps.find((s) => s.id === stepId);
      if (!targetTask || !targetStep) return;

      setShrinkingStepId(stepId);
      setShrinkError(null);

      try {
        const res = await fetch('/api/ai/shrink-step', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taskTitle: targetTask.title,
            stepLabel: targetStep.label,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setShrinkError({
            taskId,
            stepId,
            message: data?.error || 'Could not shrink that step right now.',
            reason: 'too_big',
          });
          return;
        }

        const tinySteps = Array.isArray(data.steps)
          ? data.steps.map((s: { label: string; minutes: number }) => ({
              id: makeId('step'),
              label: s.label,
              minutes: s.minutes,
              done: false,
            }))
          : [];

        if (tinySteps.length === 0) {
          setShrinkError({
            taskId,
            stepId,
            message: 'AI did not return smaller steps. Try editing the step manually.',
            reason: 'too_big',
          });
          return;
        }

        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const idx = t.microSteps.findIndex((s) => s.id === stepId);
            if (idx === -1) return t;
            const nextSteps = [...t.microSteps];
            nextSteps.splice(idx, 1, ...tinySteps);
            return {
              ...t,
              microSteps: nextSteps,
              lastTouchedAt: new Date().toISOString(),
            };
          }),
        }));
      } catch {
        setShrinkError({
          taskId,
          stepId,
          message: 'Network error while contacting AI step helper.',
          reason: 'too_big',
        });
      } finally {
        setShrinkingStepId(null);
      }
    },
    [touchActivity]
  );

  const handleStuckRescue = useCallback(
    async (taskId: string, stepId: string, reason: StuckReason) => {
      touchActivity();
      const targetTask = stateRef.current.tasks.find((t) => t.id === taskId);
      const targetStep = targetTask?.microSteps.find((s) => s.id === stepId);
      if (!targetTask || !targetStep) return;

      setShrinkingStepId(stepId);
      setShrinkError(null);

      try {
        const res = await fetch('/api/ai/stuck-rescue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taskTitle: targetTask.title,
            stepLabel: targetStep.label,
            reason,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setShrinkError({
            taskId,
            stepId,
            message: data?.error || 'Could not generate a stuck rescue right now.',
            reason,
          });
          return;
        }

        const rescuedSteps = Array.isArray(data.steps)
          ? data.steps.map((s: { label: string; minutes: number }) => ({
              id: makeId('step'),
              label: s.label,
              minutes: s.minutes,
              done: false,
            }))
          : [];

        const starterDraft = typeof data.starterDraft === 'string' ? data.starterDraft.trim() : '';
        const reframe = typeof data.reframe === 'string' ? data.reframe.trim() : '';

        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const idx = t.microSteps.findIndex((s) => s.id === stepId);
            const nextSteps = [...t.microSteps];
            if (idx !== -1 && rescuedSteps.length > 0) {
              nextSteps.splice(idx, 1, ...rescuedSteps);
            }
            const nextNotes = starterDraft
              ? t.notes
                ? `${t.notes}\nStarter draft: ${starterDraft}`
                : `Starter draft: ${starterDraft}`
              : t.notes;
            return {
              ...t,
              notes: nextNotes,
              microSteps: nextSteps,
              lastTouchedAt: new Date().toISOString(),
            };
          }),
        }));

        playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
        setActiveNudge({
          id: makeId('rescue'),
          kind: 'info',
          title: reason === 'unclear' ? 'Starter draft ready' : 'Smaller steps added',
          message: starterDraft ? `${reframe} Starter: "${starterDraft}"` : reframe,
          createdAt: Date.now(),
        });
      } catch {
        setShrinkError({
          taskId,
          stepId,
          message: 'Network error while contacting AI rescue helper.',
          reason,
        });
      } finally {
        setShrinkingStepId(null);
      }
    },
    [touchActivity]
  );

  const handleApplyLocalShrink = useCallback(
    (taskId: string, stepId: string, reason: StuckReason = 'too_big') => {
      touchActivity();
      const targetTask = stateRef.current.tasks.find((t) => t.id === taskId);
      const targetStep = targetTask?.microSteps.find((s) => s.id === stepId);
      if (!targetTask || !targetStep) return;

      const localSteps = buildOfflineShrinkSteps(targetStep.label, reason).map((s) => ({
        id: makeId('step'),
        label: s.label,
        minutes: s.minutes,
        done: false,
      }));

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const idx = t.microSteps.findIndex((s) => s.id === stepId);
          if (idx === -1) return t;
          const nextSteps = [...t.microSteps];
          nextSteps.splice(idx, 1, ...localSteps);
          return {
            ...t,
            microSteps: nextSteps,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
      setShrinkError(null);
      playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
    },
    [touchActivity]
  );

  const handleStartFocus = useCallback(
    (taskId?: string, stepId?: string, presetMinutes?: number, autoRun = true) => {
      touchActivity();
      const current = stateRef.current;
      const targetTask = taskId
        ? current.tasks.find((t) => t.id === taskId)
        : dailyTasks[0] ?? activeProjects[0] ?? activeTasks[0];
      const targetStep =
        targetTask?.microSteps.find((s) => s.id === stepId && !s.done) ??
        targetTask?.microSteps.find((s) => !s.done);

      const mins = presetMinutes ?? (targetStep ? Math.max(5, Math.min(25, targetStep.minutes)) : 15);
      const roundedPreset =
        presetMinutes !== undefined
          ? presetMinutes
          : mins <= 7
          ? 5
          : mins <= 18
          ? 15
          : 25;
      const secs = roundedPreset * 60;
      const now = Date.now();

      setFocus((prev) => ({
        ...prev,
        mode: 'focus',
        activeTaskId: targetTask?.id ?? null,
        activeStepId: targetStep?.id ?? null,
        durationSeconds: secs,
        remainingSeconds: secs,
        endsAt: autoRun ? now + secs * 1000 : null,
        sessionStartedAt: autoRun ? now : null,
        accumulatedFocusSeconds: 0,
        isRunning: autoRun,
        halfwayChimePlayed: false,
        awaitingCheckIn: false,
      }));
      setActiveTab('focus');
    },
    [activeProjects, activeTasks, dailyTasks, touchActivity]
  );

  const handleQuickSprint = useCallback(
    (taskId: string, stepId: string, minutes: number, modeLabel?: string) => {
      handleStartFocus(taskId, stepId, minutes, true);
      if (modeLabel) {
        setFocus((prev) => ({ ...prev, intention: modeLabel }));
        setActiveNudge({
          id: makeId('sprint'),
          kind: 'info',
          title: modeLabel,
          message: 'No perfectionism needed—just show up until the soft chime.',
          createdAt: Date.now(),
        });
      }
    },
    [handleStartFocus]
  );

  const handleAddStep = useCallback(
    (taskId: string, label: string, minutes: number) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            microSteps: [...t.microSteps, { id: makeId('step'), label, minutes, done: false }],
            estimatedMinutes: t.estimatedMinutes + minutes,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const handleUpdateTask = useCallback(
    (
      taskId: string,
      patch: Partial<Pick<Task, 'title' | 'notes' | 'dueLabel' | 'dueAt' | 'recurrence' | 'energyLevel' | 'timeBlock'>>
    ) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, ...patch, lastTouchedAt: new Date().toISOString() } : t
        ),
      }));
    },
    [touchActivity]
  );

  const handleSaveResumeNote = useCallback(
    (taskId: string, note: string) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, resumeNote: note || undefined, lastTouchedAt: new Date().toISOString() }
            : t
        ),
      }));
    },
    [touchActivity]
  );

  const handleRefreshStaleTask = useCallback(
    (taskId: string) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, lastTouchedAt: new Date().toISOString() } : t
        ),
      }));
    },
    [touchActivity]
  );

  const handleUpdateStep = useCallback(
    (taskId: string, stepId: string, label: string, minutes: number) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextSteps = t.microSteps.map((s) =>
            s.id === stepId ? { ...s, label, minutes } : s
          );
          const totalMins = nextSteps.reduce((sum, s) => sum + s.minutes, 0);
          return {
            ...t,
            microSteps: nextSteps,
            estimatedMinutes: totalMins,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const handleDeleteStep = useCallback(
    (taskId: string, stepId: string) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId || t.microSteps.length <= 1) return t;
          const nextSteps = t.microSteps.filter((s) => s.id !== stepId);
          const totalMins = nextSteps.reduce((sum, s) => sum + s.minutes, 0);
          return {
            ...t,
            microSteps: nextSteps,
            estimatedMinutes: totalMins,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const handleMoveStep = useCallback(
    (taskId: string, stepId: string, direction: 'up' | 'down' | 'top') => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const idx = t.microSteps.findIndex((s) => s.id === stepId);
          if (idx === -1) return t;
          const copy = [...t.microSteps];
          if (direction === 'top') {
            if (idx === 0) return t;
            const [picked] = copy.splice(idx, 1);
            copy.unshift(picked);
          } else if (direction === 'up') {
            if (idx === 0) return t;
            [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
          } else {
            if (idx >= copy.length - 1) return t;
            [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
          }
          return {
            ...t,
            microSteps: copy,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const handleQuickCatch = useCallback(
    (title: string): TaskCategory => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const current = stateRef.current;
      const cap = current.profile.bareMinimumMode ? 1 : 3;
      const currentDailyCount = current.tasks.filter(
        (t) => t.status === 'active' && t.category === 'daily'
      ).length;
      const category: TaskCategory = currentDailyCount < cap ? 'daily' : 'later';

      const newTask: Task = {
        id: makeId('task'),
        title,
        notes: '',
        category,
        status: 'active',
        estimatedMinutes: 10,
        energyLevel: 'low',
        recurrence: 'none',
        timeBlock: 'anytime',
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        microSteps: [
          {
            id: makeId('step'),
            label: `Spend 2 minutes starting "${title}"`,
            done: false,
            minutes: 2,
          },
        ],
      };

      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, hasSeenWelcome: true },
        tasks: [newTask, ...prev.tasks],
      }));
      playSoftChime(current.nudgeSettings.chimeStyle, 'step');
      return category;
    },
    [touchActivity]
  );

  const handleLoadSampleTasks = useCallback(() => {
    touchActivity();
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, hasSeenWelcome: true },
      tasks: [...createSampleTasks(), ...prev.tasks],
    }));
  }, [touchActivity]);

  const handleParkDistraction = useCallback(
    (thought: string) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const parked: Task = {
        id: makeId('task'),
        title: thought,
        notes: 'Parked during a Focus session so you could stay in flow.',
        category: 'later',
        status: 'active',
        estimatedMinutes: 5,
        energyLevel: 'low',
        recurrence: 'none',
        timeBlock: 'anytime',
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        microSteps: [
          {
            id: makeId('step'),
            label: `Spend 2 minutes checking "${thought}"`,
            done: false,
            minutes: 2,
          },
        ],
      };
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, hasSeenWelcome: true },
        tasks: [parked, ...prev.tasks],
      }));
    },
    [touchActivity]
  );

  const handleCommitBrainDump = useCallback(
    (drafts: BrainDumpDraftTask[]) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const current = stateRef.current;
      const cap = current.profile.bareMinimumMode ? 1 : 3;

      let currentDailyCount = current.tasks.filter(
        (t) => t.status === 'active' && t.category === 'daily'
      ).length;

      const created: Task[] = drafts.map((d) => {
        let assignedCategory: TaskCategory = d.category;
        if (assignedCategory === 'daily') {
          if (currentDailyCount >= cap) {
            assignedCategory = 'later';
          } else {
            currentDailyCount += 1;
          }
        }

        const steps = d.microSteps.map((s) => ({
          id: makeId('step'),
          label: s.label.trim() || 'Start for 2 minutes',
          minutes: s.minutes,
          done: false,
        }));

        return {
          id: makeId('task'),
          title: d.title.trim(),
          notes: d.notes.trim(),
          category: assignedCategory,
          status: 'active',
          estimatedMinutes: steps.reduce((sum, s) => sum + s.minutes, 0) || d.estimatedMinutes,
          energyLevel: d.energyLevel || 'steady',
          recurrence: d.recurrence || 'none',
          dueLabel: d.dueLabel.trim() || undefined,
          dueAt: d.dueAt,
          timeBlock: d.timeBlock || 'anytime',
          createdAt: nowIso,
          lastTouchedAt: nowIso,
          microSteps: steps,
        };
      });

      setState({
        ...current,
        profile: { ...current.profile, hasSeenWelcome: true },
        tasks: [...created, ...current.tasks],
      });

      playSoftChime(current.nudgeSettings.chimeStyle, 'task');
      setActiveTab('today');
    },
    [touchActivity]
  );

  const handleCreateTask = useCallback(
    (
      title: string,
      notes: string,
      requestedCategory: TaskCategory,
      stepLabels: string[],
      meta?: { dueLabel?: string; dueAt?: string; recurrence?: RecurrenceRule; energyLevel?: EnergyLevel; timeBlock?: TimeBlock }
    ) => {
      touchActivity();
      const nowIso = new Date().toISOString();

      setState((prev) => {
        const cap = prev.profile.bareMinimumMode ? 1 : 3;
        const currentDailyCount = prev.tasks.filter(
          (t) => t.status === 'active' && t.category === 'daily'
        ).length;
        const category: TaskCategory =
          requestedCategory === 'daily' && currentDailyCount >= cap ? 'later' : requestedCategory;

        const steps = stepLabels.map((label) => ({
          id: makeId('step'),
          label,
          done: false,
          minutes: 5,
        }));

        const newTask: Task = {
          id: makeId('task'),
          title,
          notes,
          category,
          status: 'active',
          estimatedMinutes: steps.length * 5,
          energyLevel: meta?.energyLevel ?? 'steady',
          recurrence: meta?.recurrence ?? 'none',
          dueLabel: meta?.dueLabel,
          dueAt: meta?.dueAt,
          timeBlock: meta?.timeBlock ?? 'anytime',
          createdAt: nowIso,
          lastTouchedAt: nowIso,
          microSteps: steps,
        };

        return {
          ...prev,
          profile: { ...prev.profile, hasSeenWelcome: true },
          tasks: [newTask, ...prev.tasks],
        };
      });
    },
    [touchActivity]
  );

  const handleAddRoutineTemplate = useCallback(
    (tpl: RoutineTemplate) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const current = stateRef.current;
      const cap = current.profile.bareMinimumMode ? 1 : 3;
      const currentDailyCount = current.tasks.filter(
        (t) => t.status === 'active' && t.category === 'daily'
      ).length;
      const assignedCategory: TaskCategory =
        tpl.category === 'daily' && currentDailyCount >= cap ? 'later' : tpl.category;

      const steps = tpl.steps.map((s) => ({
        id: makeId('step'),
        label: s.label,
        minutes: s.minutes,
        done: false,
      }));

      const newTask: Task = {
        id: makeId('task'),
        title: tpl.name,
        notes: tpl.notes,
        category: assignedCategory,
        status: 'active',
        estimatedMinutes: steps.reduce((acc, s) => acc + s.minutes, 0),
        energyLevel: tpl.energyLevel,
        recurrence: tpl.recurrence,
        timeBlock: tpl.timeBlock,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        microSteps: steps,
      };

      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, hasSeenWelcome: true },
        tasks: [newTask, ...prev.tasks],
      }));
      playSoftChime(current.nudgeSettings.chimeStyle, 'step');
      setActiveNudge({
        id: makeId('routine'),
        kind: 'info',
        title: `Routine Added: ${tpl.name}`,
        message: `Auto-resets (${tpl.recurrence}) so you don't have to rebuild it.`,
        createdAt: Date.now(),
      });
    },
    [touchActivity]
  );

  const handleChangeCategory = useCallback(
    (taskId: string, newCategory: TaskCategory) => {
      touchActivity();
      setState((prev) => {
        const cap = prev.profile.bareMinimumMode ? 1 : 3;
        const currentDaily = prev.tasks.filter(
          (t) => t.status === 'active' && t.category === 'daily' && t.id !== taskId
        ).length;
        if (newCategory === 'daily' && currentDaily >= cap) {
          return prev;
        }
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? { ...t, category: newCategory, lastTouchedAt: new Date().toISOString() }
              : t
          ),
        };
      });
    },
    [touchActivity]
  );

  const handleSwapIntoDaily = useCallback(
    (promoteId: string, demoteDailyId: string) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id === promoteId) {
            return { ...t, category: 'daily', lastTouchedAt: nowIso };
          }
          if (t.id === demoteDailyId) {
            return { ...t, category: 'later', lastTouchedAt: nowIso };
          }
          return t;
        }),
      }));
      playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
    },
    [touchActivity]
  );

  const handleDeleteTask = useCallback((taskId: string) => {
    const target = stateRef.current.tasks.find((t) => t.id === taskId);
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
    if (target) {
      setActiveNudge({
        id: makeId('del'),
        kind: 'info',
        title: 'Task removed',
        message: `"${target.title}" was deleted.`,
        createdAt: Date.now(),
        undoAction: {
          label: 'Undo Delete',
          kind: 'restore-task',
          taskSnapshot: target,
        },
      });
    }
  }, []);

  // Exact Undo rollback (restores deleted tasks OR cleanly reverses completion counters + todayLog)
  const handleUndo = useCallback((action: UndoAction) => {
    if (action.kind === 'restore-task' && action.taskSnapshot) {
      const restored = action.taskSnapshot;
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.some((t) => t.id === restored.id)
          ? prev.tasks
          : [restored, ...prev.tasks],
      }));
    } else if (action.kind === 'uncomplete-step' && action.taskId && action.stepId) {
      const targetTaskId = action.taskId;
      const targetStepId = action.stepId;
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          stepsCompletedToday: Math.max(0, prev.profile.stepsCompletedToday - 1),
          tasksCompletedTotal: Math.max(
            0,
            prev.profile.tasksCompletedTotal - (action.wasTaskCompleted ? 1 : 0)
          ),
          projectsCompletedTotal: Math.max(
            0,
            prev.profile.projectsCompletedTotal - (action.wasProjectCompleted ? 1 : 0)
          ),
          todayLog: action.logEntryId
            ? prev.profile.todayLog.filter((entry) => entry.id !== action.logEntryId)
            : prev.profile.todayLog,
          completionHistory: action.historyEventId
            ? prev.profile.completionHistory.filter((ev) => ev.id !== action.historyEventId)
            : prev.profile.completionHistory,
        },
        tasks: prev.tasks.map((t) => {
          if (t.id !== targetTaskId) return t;
          const nextSteps = t.microSteps.map((s) =>
            s.id === targetStepId ? { ...s, done: false } : s
          );
          return {
            ...t,
            status: 'active',
            completedAt: undefined,
            microSteps: nextSteps,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    }
  }, []);

  const handleReopenTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const resetSteps = t.microSteps.map((s) => ({ ...s, done: false }));
        return {
          ...t,
          status: 'active',
          completedAt: undefined,
          microSteps: resetSteps,
          lastTouchedAt: new Date().toISOString(),
        };
      }),
    }));
  }, []);

  const handleClearSamples = useCallback(() => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !t.isStarterSample),
    }));
  }, []);

  const handleUpdateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const handleUpdateNudgeSettings = useCallback((patch: Partial<NudgeSettings>) => {
    setState((prev) => ({
      ...prev,
      nudgeSettings: { ...prev.nudgeSettings, ...patch },
    }));
  }, []);

  const handleChangeAmbientSound = useCallback(
    (sound: AmbientSound) => {
      const vol = stateRef.current.nudgeSettings.ambientVolume;
      if (sound === 'off') {
        stopAmbientSound();
        setIsAmbientPlaying(false);
      } else {
        startAmbientSound(sound, vol);
        setIsAmbientPlaying(true);
      }
      handleUpdateNudgeSettings({ ambientSound: sound });
    },
    [handleUpdateNudgeSettings]
  );

  const handleCompleteWindDown = useCallback((note: string) => {
    const today = getTodayDateString();
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        lastWindDownDate: today,
        lastWindDownNote: note || prev.profile.lastWindDownNote,
      },
    }));
    playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'task');
  }, []);

  const handleSnoozeNudge = useCallback(() => {
    if (activeNudge?.taskId) {
      const key = activeNudge.stepId
        ? `${activeNudge.taskId}:${activeNudge.stepId}`
        : activeNudge.taskId;
      snoozeCountsRef.current[key] = (snoozeCountsRef.current[key] ?? 0) + 1;
    }
    snoozeUntilRef.current = Date.now() + 15 * 60 * 1000;
    setActiveNudge(null);
  }, [activeNudge]);

  const hideChromeForZen = activeTab === 'focus' && focus.isZenMode;

  const cycleColorTheme = () => {
    const order: ColorTheme[] = ['cobalt', 'midnight', 'emerald'];
    const idx = order.indexOf(state.nudgeSettings.colorTheme);
    const next = order[(idx + 1) % order.length];
    handleUpdateNudgeSettings({ colorTheme: next });
  };

  return (
    <div className="min-h-dvh flex bg-cream text-ink">
      {/* Workspace Sidebar (desktop) + Bottom Nav (mobile, no duplicate drawer) */}
      {!hideChromeForZen && (
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          profile={state.profile}
          dailyActiveCount={Math.min(dailyTasks.length, dailyCap)}
          dailyCap={dailyCap}
          projectsActiveCount={activeProjects.length}
          totalActiveCount={activeTasks.length}
          focus={focus}
        />
      )}

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        {!hideChromeForZen && (
          <header className="sticky top-0 z-30 h-16 px-5 sm:px-8 bg-cream/95 backdrop-blur-xs border-b border-stone-border flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm min-w-0">
              <Compass className="lg:hidden w-4.5 h-4.5 text-sage shrink-0" />
              <span className="text-umber whitespace-nowrap">Hearth</span>
              <span className="text-stone-strong" aria-hidden="true">/</span>
              <span className="font-semibold text-ink truncate">{VIEW_LABELS[activeTab]}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isOffline && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-ochre-soft text-ochre border border-ochre/30 whitespace-nowrap"
                >
                  <WifiOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Offline</span>
                </span>
              )}
              <button
                type="button"
                onClick={cycleColorTheme}
                title={`Theme: ${state.nudgeSettings.colorTheme} (click to switch)`}
                aria-label="Switch colour theme"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen transition-colors whitespace-nowrap"
              >
                <Palette className="w-4 h-4 text-sage" />
                <span className="hidden sm:inline capitalize">{state.nudgeSettings.colorTheme}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBrainDumpAutoVoice(false);
                  setBrainDumpOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Brain Dump</span>
              </button>
            </div>
          </header>
        )}

        {/* Active View Canvas */}
        <main className="flex-1 w-full max-w-[1060px] mx-auto px-5 sm:px-8 pt-6 sm:pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10">
          {activeTab === 'today' && (
            <TodayView
              profile={state.profile}
              dailyTasks={dailyTasks}
              dailyCap={dailyCap}
              activeProject={activeProjects[0] ?? null}
              totalActiveProjects={activeProjects.length}
              activeTasks={activeTasks}
              laterTasksCount={laterTasksCount}
              hasStarterSamples={hasStarterSamples}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onQuickCatch={handleQuickCatch}
              onLoadSampleTasks={handleLoadSampleTasks}
              onOpenBrainDump={(autoVoice = false) => {
                setBrainDumpAutoVoice(autoVoice);
                setBrainDumpOpen(true);
              }}
              onOpenWindDown={() => setWindDownOpen(true)}
              onSetEnergy={(energy: EnergyLevel) =>
                handleUpdateProfile({
                  currentEnergy: energy,
                  bareMinimumMode: energy === 'low' ? state.profile.bareMinimumMode : false,
                })
              }
              onToggleBareMinimum={() =>
                handleUpdateProfile({ bareMinimumMode: !state.profile.bareMinimumMode })
              }
              onToggleOneThingMode={() =>
                handleUpdateProfile({ oneThingMode: !state.profile.oneThingMode })
              }
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onApplyLocalShrink={handleApplyLocalShrink}
              onQuickSprint={handleQuickSprint}
              onAddStep={handleAddStep}
              onUpdateTask={handleUpdateTask}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onMoveStep={handleMoveStep}
              onStartFocus={(tId, sId) => handleStartFocus(tId, sId, undefined, true)}
              onChangeCategory={handleChangeCategory}
              onSwapIntoDaily={handleSwapIntoDaily}
              onDeleteTask={handleDeleteTask}
              onClearSamples={handleClearSamples}
              onNavigate={setActiveTab}
            />
          )}

          <Suspense
            fallback={
              <div className="py-16 text-center text-sm text-umber" role="status">
                Loading…
              </div>
            }
          >
          {activeTab === 'projects' && (
            <ProjectsView
              activeProjects={activeProjects}
              completedProjects={completedProjects}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onApplyLocalShrink={handleApplyLocalShrink}
              onQuickSprint={handleQuickSprint}
              onAddStep={handleAddStep}
              onUpdateTask={handleUpdateTask}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onMoveStep={handleMoveStep}
              onChangeCategory={handleChangeCategory}
              onDeleteTask={handleDeleteTask}
              onStartFocus={(tId, sId) => handleStartFocus(tId, sId, undefined, true)}
              onCreateProject={(title, notes, steps, meta) =>
                handleCreateTask(title, notes, 'project', steps, meta)
              }
            />
          )}

          {activeTab === 'tasks' && (
            <TaskLogView
              tasks={state.tasks}
              dailyTasks={dailyTasks.slice(0, dailyCap)}
              dailyCap={dailyCap}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onApplyLocalShrink={handleApplyLocalShrink}
              onQuickSprint={handleQuickSprint}
              onAddStep={handleAddStep}
              onUpdateTask={handleUpdateTask}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onMoveStep={handleMoveStep}
              onStartFocus={(tId, sId) => handleStartFocus(tId, sId, undefined, true)}
              onChangeCategory={handleChangeCategory}
              onSwapIntoDaily={handleSwapIntoDaily}
              onDeleteTask={handleDeleteTask}
              onRefreshStaleTask={handleRefreshStaleTask}
              onReopenTask={handleReopenTask}
              onCreateTask={handleCreateTask}
              onAddRoutineTemplate={handleAddRoutineTemplate}
              onOpenBrainDump={() => {
                setBrainDumpAutoVoice(false);
                setBrainDumpOpen(true);
              }}
            />
          )}

          {activeTab === 'focus' && (
            <FocusSanctuaryView
              focus={focus}
              activeTasks={activeTasks}
              breakMenu={state.profile.breakMenu}
              chimeStyle={state.nudgeSettings.chimeStyle}
              halfwayChime={state.nudgeSettings.halfwayChime}
              ambientSound={state.nudgeSettings.ambientSound}
              ambientVolume={state.nudgeSettings.ambientVolume}
              isAmbientPlaying={isAmbientPlaying}
              stayOnTaskEnabled={state.nudgeSettings.stayOnTaskEnabled}
              stayOnTaskIntervalMinutes={state.nudgeSettings.stayOnTaskIntervalMinutes}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleRun={() =>
                setFocus((prev) => {
                  const now = Date.now();
                  if (prev.isRunning) {
                    const rem = prev.endsAt
                      ? Math.max(0, Math.ceil((prev.endsAt - now) / 1000))
                      : prev.remainingSeconds;
                    const segment =
                      prev.mode === 'focus' && prev.sessionStartedAt
                        ? Math.max(0, Math.round((now - prev.sessionStartedAt) / 1000))
                        : 0;
                    return {
                      ...prev,
                      remainingSeconds: rem,
                      endsAt: null,
                      sessionStartedAt: null,
                      accumulatedFocusSeconds: prev.accumulatedFocusSeconds + segment,
                      isRunning: false,
                    };
                  }
                  lastStayOnTaskPingRef.current = now;
                  const nextRem = prev.remainingSeconds === 0 ? prev.durationSeconds : prev.remainingSeconds;
                  return {
                    ...prev,
                    remainingSeconds: nextRem,
                    endsAt: now + nextRem * 1000,
                    sessionStartedAt: prev.mode === 'focus' ? now : null,
                    isRunning: true,
                    awaitingCheckIn: false,
                    halfwayChimePlayed: prev.remainingSeconds === 0 ? false : prev.halfwayChimePlayed,
                  };
                })
              }
              onReset={() =>
                setFocus((prev) => ({
                  ...prev,
                  remainingSeconds: prev.durationSeconds,
                  endsAt: null,
                  sessionStartedAt: null,
                  accumulatedFocusSeconds: 0,
                  isRunning: false,
                  halfwayChimePlayed: false,
                  awaitingCheckIn: false,
                  quietSprint: false,
                }))
              }
              onSetDurationMinutes={(minutes) =>
                setFocus((prev) => ({
                  ...prev,
                  mode: 'focus',
                  durationSeconds: minutes * 60,
                  remainingSeconds: minutes * 60,
                  endsAt: null,
                  sessionStartedAt: null,
                  accumulatedFocusSeconds: 0,
                  isRunning: false,
                  halfwayChimePlayed: false,
                  awaitingCheckIn: false,
                  quietSprint: false,
                }))
              }
              onExtendMinutes={(minutes) =>
                setFocus((prev) => {
                  const now = Date.now();
                  const addSecs = minutes * 60;
                  const nextRem = prev.remainingSeconds + addSecs;
                  return {
                    ...prev,
                    mode: 'focus',
                    durationSeconds: prev.durationSeconds + addSecs,
                    remainingSeconds: nextRem,
                    endsAt: now + nextRem * 1000,
                    sessionStartedAt: prev.sessionStartedAt ?? now,
                    isRunning: true,
                    awaitingCheckIn: false,
                  };
                })
              }
              onStartBreak={(minutes, activity) =>
                setFocus((prev) => {
                  const now = Date.now();
                  const secs = minutes * 60;
                  return {
                    ...prev,
                    mode: 'break',
                    activeBreakActivity: activity,
                    durationSeconds: secs,
                    remainingSeconds: secs,
                    endsAt: now + secs * 1000,
                    sessionStartedAt: null,
                    isRunning: true,
                    halfwayChimePlayed: true,
                    awaitingCheckIn: false,
                  };
                })
              }
              onEndBreakAndResume={(autoRun) =>
                setFocus((prev) => {
                  const now = Date.now();
                  const secs = 10 * 60;
                  return {
                    ...prev,
                    mode: 'focus',
                    activeBreakActivity: undefined,
                    durationSeconds: secs,
                    remainingSeconds: secs,
                    endsAt: autoRun ? now + secs * 1000 : null,
                    sessionStartedAt: autoRun ? now : null,
                    accumulatedFocusSeconds: 0,
                    isRunning: autoRun,
                    halfwayChimePlayed: false,
                    awaitingCheckIn: false,
                    quietSprint: false,
                  };
                })
              }
              onDismissCheckIn={() =>
                setFocus((prev) => ({ ...prev, awaitingCheckIn: false }))
              }
              onSetIntention={(intention) =>
                setFocus((prev) => ({ ...prev, intention }))
              }
              onSetAfterReward={(afterReward) =>
                setFocus((prev) => ({ ...prev, afterReward }))
              }
              onSaveResumeNote={handleSaveResumeNote}
              onToggleZenMode={() =>
                setFocus((prev) => ({ ...prev, isZenMode: !prev.isZenMode }))
              }
              onToggleQuietSprint={() =>
                setFocus((prev) => {
                  const nextQuiet = !prev.quietSprint;
                  if (!nextQuiet) {
                    lastStayOnTaskPingRef.current = Date.now();
                  }
                  return { ...prev, quietSprint: nextQuiet };
                })
              }
              onSelectTaskStep={(tId, sId) =>
                setFocus((prev) => ({
                  ...prev,
                  activeTaskId: tId,
                  activeStepId: sId ?? null,
                }))
              }
              onCompleteCurrentStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onApplyLocalShrink={handleApplyLocalShrink}
              onQuickSprint={handleQuickSprint}
              onParkDistraction={handleParkDistraction}
              onToggleHalfwayChime={() =>
                handleUpdateNudgeSettings({ halfwayChime: !state.nudgeSettings.halfwayChime })
              }
              onChangeChimeStyle={(style) => handleUpdateNudgeSettings({ chimeStyle: style })}
              onChangeAmbientSound={handleChangeAmbientSound}
              onChangeAmbientVolume={(vol: number) => {
                setAmbientVolume(vol);
                handleUpdateNudgeSettings({ ambientVolume: vol });
              }}
              onChangeStayOnTask={(enabled, mins) => {
                lastStayOnTaskPingRef.current = Date.now();
                handleUpdateNudgeSettings(
                  mins !== undefined
                    ? { stayOnTaskEnabled: enabled, stayOnTaskIntervalMinutes: mins }
                    : { stayOnTaskEnabled: enabled }
                );
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsAndInsightsView
              profile={state.profile}
              nudgeSettings={state.nudgeSettings}
              fullState={state}
              lastListReminderAt={lastListReminderAt}
              autoSyncStatus={autoSyncStatus}
              siriSectionOpenSignal={siriSectionOpenSignal}
              onUpdateProfile={handleUpdateProfile}
              onUpdateNudgeSettings={handleUpdateNudgeSettings}
              onTriggerTestNudge={() => triggerGentleNudge('checkin', true)}
              onTriggerTestListReminder={() => triggerListReminder(true)}
              onTriggerTestStayOnTask={() => triggerStayOnTaskPing(true)}
              onTriggerTestRestart={() => triggerRestartNudge(true, true)}
              onPreviewScienceFacts={handlePreviewScienceFacts}
              onRemoveSavedSpark={handleRemoveSavedSpark}
              onCheckSiriInboxNow={checkSiriInbox}
              onImportState={(imported) => setState(normalizeAppState(imported))}
              onResetAll={() => {
                stopAmbientSound();
                setIsAmbientPlaying(false);
                setState(createInitialState(false));
              }}
            />
          )}
          </Suspense>
        </main>
      </div>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {brainDumpOpen && (
          <BrainDumpModal
            isOpen={brainDumpOpen}
            autoStartVoice={brainDumpAutoVoice}
            initialText={brainDumpInitText}
            autoAnalyzeOnOpen={brainDumpAutoAnalyze}
            autoOrganizeVoiceDefault={brainDumpAutoOrganizeVoice}
            initialDrafts={brainDumpInitDrafts}
            initialEncouragement={brainDumpInitEncouragement}
            onOpenSiriSetup={() => {
              setBrainDumpOpen(false);
              setActiveTab('settings');
              setSiriSectionOpenSignal((n) => n + 1);
            }}
            activeDailyCount={Math.min(dailyTasks.length, dailyCap)}
            dailyCap={dailyCap}
            onClose={() => {
              setBrainDumpOpen(false);
              setBrainDumpAutoVoice(false);
              setBrainDumpInitText('');
              setBrainDumpAutoAnalyze(false);
              setBrainDumpAutoOrganizeVoice(false);
              setBrainDumpInitDrafts(undefined);
              setBrainDumpInitEncouragement(null);
            }}
            onCommitTasks={handleCommitBrainDump}
          />
        )}

        {windDownOpen && (
          <EveningWindDownModal
            isOpen={windDownOpen}
            profile={state.profile}
            unfinishedDailyTasks={dailyTasks}
            onClose={() => setWindDownOpen(false)}
            onMoveToLater={(taskId) => handleChangeCategory(taskId, 'later')}
            onCompleteWindDown={handleCompleteWindDown}
          />
        )}

        {scienceReward && (
          <ScienceFactsRewardModal
            reward={scienceReward}
            loadingMore={loadingMoreFacts}
            refreshNotice={factRefreshNotice}
            savedSparkIds={savedSparkIds}
            onToggleSaveSpark={handleToggleSaveSpark}
            onClose={() => {
              setScienceReward(null);
              setFactRefreshNotice(null);
            }}
            onRefreshFacts={() => {
              void handleRefreshScienceFacts();
            }}
            onUndo={handleUndo}
          />
        )}
      </Suspense>

      {/* Gentle Nudge & Undo Toast */}
      <NudgeToast
        nudge={activeNudge}
        onDismiss={() => {
          if (activeNudge?.kind === 'stay-on-task') {
            lastStayOnTaskPingRef.current = Date.now();
          }
          if (activeNudge?.kind === 'restart') {
            lastRestartPingRef.current = Date.now();
          }
          setActiveNudge(null);
        }}
        onSnooze={handleSnoozeNudge}
        onFocusNow={(tId, sId, mins) => handleStartFocus(tId, sId, mins ?? 5, true)}
        onShrinkStep={handleShrinkStep}
        onMoveToLater={(tId) => handleChangeCategory(tId, 'later')}
        onUndo={handleUndo}
        onOpenSettings={() => setActiveTab('settings')}
      />
    </div>
  );
}
