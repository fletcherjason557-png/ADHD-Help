import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusState, NudgeSettings } from '../types';
import { loadPersistedFocus, savePersistedFocus } from '../lib/store';
import { playSoftChime, sendBrowserNotification } from '../lib/audio';

const DEFAULT_TITLE = 'Hearth — ADHD Task & Focus Companion';

function formatTabClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface UseFocusTimerOptions {
  nudgeSettings: NudgeSettings;
  onFocusSessionCompleted: (completedMinutes: number) => void;
  onBreakCompleted: () => void;
}

export function useFocusTimer({
  nudgeSettings,
  onFocusSessionCompleted,
  onBreakCompleted,
}: UseFocusTimerOptions) {
  const [focus, setFocus] = useState<FocusState>(() => loadPersistedFocus());
  const settingsRef = useRef(nudgeSettings);
  settingsRef.current = nudgeSettings;

  const onFocusDoneRef = useRef(onFocusSessionCompleted);
  onFocusDoneRef.current = onFocusSessionCompleted;

  const onBreakDoneRef = useRef(onBreakCompleted);
  onBreakDoneRef.current = onBreakCompleted;

  useEffect(() => {
    savePersistedFocus(focus);
  }, [focus]);

  // Live tab title clock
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

  // Drift-free timestamp countdown synced on visibilitychange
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
          };
        }

        if (nextRemaining === prev.remainingSeconds) return prev;
        return { ...prev, remainingSeconds: nextRemaining };
      });
    };

    const interval = window.setInterval(syncClock, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [focus.isRunning, focus.endsAt]);

  // Race-free halfway chime effect
  useEffect(() => {
    if (
      !focus.isRunning ||
      focus.mode !== 'focus' ||
      focus.halfwayChimePlayed ||
      focus.durationSeconds < 120 ||
      !nudgeSettings.halfwayChime
    ) {
      return;
    }
    const halfPoint = Math.floor(focus.durationSeconds / 2);
    if (focus.remainingSeconds > 0 && focus.remainingSeconds <= halfPoint) {
      playSoftChime(nudgeSettings.chimeStyle, 'halfway');
      setFocus((prev) => (prev.halfwayChimePlayed ? prev : { ...prev, halfwayChimePlayed: true }));
    }
  }, [
    focus.isRunning,
    focus.mode,
    focus.halfwayChimePlayed,
    focus.durationSeconds,
    focus.remainingSeconds,
    nudgeSettings.halfwayChime,
    nudgeSettings.chimeStyle,
  ]);

  // Completion detector
  const prevRemainingRef = useRef<number>(focus.remainingSeconds);
  useEffect(() => {
    if (prevRemainingRef.current > 0 && focus.remainingSeconds === 0) {
      const settings = settingsRef.current;
      if (focus.mode === 'break') {
        playSoftChime(settings.chimeStyle, 'breakDone');
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            'Hearth · Break Complete',
            'Welcome back. Ready to jump right back where you left off?'
          );
        }
        onBreakDoneRef.current();
      } else {
        const completedMins = Math.max(1, Math.round(focus.durationSeconds / 60));
        playSoftChime(settings.chimeStyle, 'timerDone');
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            'Hearth · Focus Session Complete',
            `You focused for ${completedMins} minutes.`
          );
        }
        onFocusDoneRef.current(completedMins);
      }
    }
    prevRemainingRef.current = focus.remainingSeconds;
  }, [focus.durationSeconds, focus.mode, focus.remainingSeconds]);

  const startFocusSession = useCallback(
    (taskId: string | null, stepId: string | null, minutes: number, autoRun = true) => {
      const secs = minutes * 60;
      const now = Date.now();
      setFocus((prev) => ({
        ...prev,
        mode: 'focus',
        activeTaskId: taskId,
        activeStepId: stepId,
        durationSeconds: secs,
        remainingSeconds: secs,
        endsAt: autoRun ? now + secs * 1000 : null,
        sessionStartedAt: autoRun ? now : null,
        accumulatedFocusSeconds: 0,
        isRunning: autoRun,
        halfwayChimePlayed: false,
        awaitingCheckIn: false,
      }));
    },
    []
  );

  const toggleRun = useCallback(() => {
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
    });
  }, []);

  const resetTimer = useCallback(() => {
    setFocus((prev) => ({
      ...prev,
      remainingSeconds: prev.durationSeconds,
      endsAt: null,
      sessionStartedAt: null,
      accumulatedFocusSeconds: 0,
      isRunning: false,
      halfwayChimePlayed: false,
      awaitingCheckIn: false,
    }));
  }, []);

  const setDurationMinutes = useCallback((minutes: number) => {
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
    }));
  }, []);

  const extendMinutes = useCallback((minutes: number) => {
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
    });
  }, []);

  const startBreak = useCallback((minutes: number, activity: string) => {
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
    });
  }, []);

  const endBreakAndResume = useCallback((autoRun: boolean) => {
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
      };
    });
  }, []);

  const resetElapsedSegment = useCallback(() => {
    setFocus((prev) => ({
      ...prev,
      accumulatedFocusSeconds: 0,
      sessionStartedAt: prev.isRunning ? Date.now() : null,
    }));
  }, []);

  const setIntention = useCallback((intention: string) => {
    setFocus((prev) => ({ ...prev, intention }));
  }, []);

  const setAfterReward = useCallback((afterReward: string) => {
    setFocus((prev) => ({ ...prev, afterReward }));
  }, []);

  const toggleZenMode = useCallback(() => {
    setFocus((prev) => ({ ...prev, isZenMode: !prev.isZenMode }));
  }, []);

  const selectTaskStep = useCallback((taskId: string, stepId?: string) => {
    setFocus((prev) => ({ ...prev, activeTaskId: taskId, activeStepId: stepId ?? null }));
  }, []);

  const dismissCheckIn = useCallback(() => {
    setFocus((prev) => ({ ...prev, awaitingCheckIn: false }));
  }, []);

  return {
    focus,
    startFocusSession,
    toggleRun,
    resetTimer,
    setDurationMinutes,
    extendMinutes,
    startBreak,
    endBreakAndResume,
    resetElapsedSegment,
    setIntention,
    setAfterReward,
    toggleZenMode,
    selectTaskStep,
    dismissCheckIn,
  };
}
