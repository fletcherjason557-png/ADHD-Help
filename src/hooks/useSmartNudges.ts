import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveNudge, NudgeSettings, Task } from '../types';
import { isWithinQuietHours, makeId, pickGentleNudgeCopy } from '../lib/store';
import { playSoftChime, sendBrowserNotification } from '../lib/audio';

interface UseSmartNudgesOptions {
  nudgeSettings: NudgeSettings;
  dailyTasks: Task[];
  activeProjects: Task[];
  activeTasks: Task[];
  isBlocked: boolean; // focus running or modal open
}

export function useSmartNudges({
  nudgeSettings,
  dailyTasks,
  activeProjects,
  activeTasks,
  isBlocked,
}: UseSmartNudgesOptions) {
  const [activeNudge, setActiveNudge] = useState<ActiveNudge | null>(null);

  const settingsRef = useRef(nudgeSettings);
  settingsRef.current = nudgeSettings;

  const lastInteractionRef = useRef<number>(Date.now());
  const snoozeUntilRef = useRef<number>(0);
  const nudgeRotationRef = useRef<number>(0);
  const snoozeCountsRef = useRef<Record<string, number>>({});

  const touchActivity = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  const clearSnoozeForStep = useCallback((taskId: string, stepId: string) => {
    delete snoozeCountsRef.current[`${taskId}:${stepId}`];
  }, []);

  const triggerGentleNudge = useCallback(
    (forceKind?: 'checkin' | 'idle', ignoreQuietHours = false) => {
      const settings = settingsRef.current;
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
    if (!nudgeSettings.enabled) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (isBlocked || now < snoozeUntilRef.current) return;

      const settings = settingsRef.current;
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
  }, [dailyTasks, isBlocked, nudgeSettings.enabled, triggerGentleNudge]);

  const snoozeNudge = useCallback(() => {
    if (activeNudge?.taskId) {
      const key = activeNudge.stepId
        ? `${activeNudge.taskId}:${activeNudge.stepId}`
        : activeNudge.taskId;
      snoozeCountsRef.current[key] = (snoozeCountsRef.current[key] ?? 0) + 1;
    }
    snoozeUntilRef.current = Date.now() + 15 * 60 * 1000;
    setActiveNudge(null);
  }, [activeNudge]);

  return {
    activeNudge,
    setActiveNudge,
    touchActivity,
    clearSnoozeForStep,
    triggerGentleNudge,
    snoozeNudge,
  };
}
