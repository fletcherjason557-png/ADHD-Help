import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveNudge,
  AppState,
  BrainDumpDraftTask,
  EnergyLevel,
  NudgeSettings,
  RecurrenceRule,
  RoutineTemplate,
  ShrinkErrorState,
  StuckReason,
  Task,
  TaskCategory,
  TimeBlock,
  UndoAction,
  UserProfile,
} from '../types';
import {
  buildOfflineShrinkSteps,
  createInitialState,
  createSampleTasks,
  getTodayDateString,
  loadPersistedState,
  makeId,
  normalizeAppState,
  rolloverStateForToday,
  savePersistedState,
} from '../lib/store';
import { playSoftChime } from '../lib/audio';
import { loadSyncMeta, pushSyncState } from '../lib/sync';

interface UseTaskStoreOptions {
  touchActivity: () => void;
  clearSnoozeForStep: (taskId: string, stepId: string) => void;
  setActiveNudge: (nudge: ActiveNudge | null) => void;
  onStepCompletedInFocus?: () => void;
}

export function useTaskStore({
  touchActivity,
  clearSnoozeForStep,
  setActiveNudge,
  onStepCompletedInFocus,
}: UseTaskStoreOptions) {
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [shrinkingStepId, setShrinkingStepId] = useState<string | null>(null);
  const [shrinkError, setShrinkError] = useState<ShrinkErrorState | null>(null);
  const [autoSyncStatus, setAutoSyncStatus] = useState<string | null>(null);

  // Persist to localStorage
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Automatic midnight rollover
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

  // Optional debounced background Auto-Sync (removes manual sync prospective-memory burden)
  const autoSyncTimerRef = useRef<number | null>(null);
  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    if (!state.nudgeSettings.autoSyncEnabled) return;
    const meta = loadSyncMeta();
    if (!meta.syncCode) return;

    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      pushSyncState(meta.syncCode, stateRef.current, '')
        .then(() => {
          setAutoSyncStatus('Auto-synced');
        })
        .catch(() => {
          setAutoSyncStatus('Auto-sync paused (conflict or offline — check Settings)');
        });
    }, 4000);

    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [state]);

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

  const recordFocusSprintCompletion = useCallback((completedMins: number) => {
    const now = new Date();
    const histId = makeId('hist');
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        focusMinutesToday: prev.profile.focusMinutesToday + completedMins,
        focusSprintsCompleted: prev.profile.focusSprintsCompleted + 1,
        todayLog: [
          {
            id: makeId('log'),
            label: `Completed ${completedMins}-minute Focus Session`,
            kind: 'sprint' as const,
            minutes: completedMins,
            at: now.toISOString(),
          },
          ...prev.profile.todayLog,
        ].slice(0, 60),
        completionHistory: [
          ...prev.profile.completionHistory,
          {
            id: histId,
            date: getTodayDateString(),
            hour: now.getHours(),
            minutes: completedMins,
            kind: 'sprint' as const,
          },
        ].slice(-200),
      },
    }));
  }, []);

  const toggleStep = useCallback(
    (taskId: string, stepId: string, actualMinutes?: number) => {
      touchActivity();
      setShrinkError(null);

      const current = stateRef.current;
      const now = new Date();
      const nowIso = now.toISOString();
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
      let createdHistoryId: string | undefined;
      const newLogEntries = [...current.profile.todayLog];
      const newHistory = [...current.profile.completionHistory];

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

        createdHistoryId = makeId('hist');
        newHistory.push({
          id: createdHistoryId,
          date: getTodayDateString(),
          hour: now.getHours(),
          minutes: actualMinutes ?? toggledStepEst,
          kind: 'step',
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
        completionHistory: newHistory.slice(-200),
      };

      setState({
        ...current,
        profile: nextProfile,
        tasks: updatedTasks,
      });

      if (stepNowDone && actualMinutes) {
        onStepCompletedInFocus?.();
      }

      clearSnoozeForStep(taskId, stepId);

      if (completedTask) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'task');
        const finished = completedTask as Task;
        setActiveNudge({
          id: makeId('win'),
          kind: 'done',
          title: finished.category === 'project' ? 'Project Complete' : 'Task Complete',
          message: `"${finished.title}" is finished.`,
          createdAt: Date.now(),
          undoAction: {
            label: 'Undo step',
            kind: 'uncomplete-step',
            taskId,
            stepId,
            wasTaskCompleted: true,
            wasProjectCompleted: finished.category === 'project',
            logEntryId: createdLogId,
            historyEventId: createdHistoryId,
          },
        });
      } else if (stepNowDone) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'step');
      }
    },
    [clearSnoozeForStep, onStepCompletedInFocus, setActiveNudge, touchActivity]
  );

  const applyLocalShrinkFallback = useCallback(
    (taskId: string, stepId: string, reason: StuckReason = 'too_big') => {
      touchActivity();
      setShrinkError(null);
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const idx = t.microSteps.findIndex((s) => s.id === stepId);
          if (idx === -1) return t;
          const localSteps = buildOfflineShrinkSteps(t.microSteps[idx].label, reason).map((s) => ({
            id: makeId('step'),
            label: s.label,
            minutes: s.minutes,
            done: false,
          }));
          const nextSteps = [...t.microSteps];
          nextSteps.splice(idx, 1, ...localSteps);
          return { ...t, microSteps: nextSteps, lastTouchedAt: new Date().toISOString() };
        }),
      }));
      playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
    },
    [touchActivity]
  );

  const shrinkStep = useCallback(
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
          body: JSON.stringify({ taskTitle: targetTask.title, stepLabel: targetStep.label }),
        });
        const data = await res.json();
        if (!res.ok) {
          setShrinkError({
            taskId,
            stepId,
            reason: 'too_big',
            message: data?.error || 'Could not shrink that step with AI right now.',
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
            reason: 'too_big',
            message: 'AI did not return smaller steps.',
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
            return { ...t, microSteps: nextSteps, lastTouchedAt: new Date().toISOString() };
          }),
        }));
      } catch {
        setShrinkError({
          taskId,
          stepId,
          reason: 'too_big',
          message: 'Offline or network error while contacting AI step helper.',
        });
      } finally {
        setShrinkingStepId(null);
      }
    },
    [touchActivity]
  );

  const stuckRescue = useCallback(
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
          body: JSON.stringify({ taskTitle: targetTask.title, stepLabel: targetStep.label, reason }),
        });
        const data = await res.json();
        if (!res.ok) {
          setShrinkError({
            taskId,
            stepId,
            reason,
            message: data?.error || 'Could not reach AI rescue right now.',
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
            return { ...t, notes: nextNotes, microSteps: nextSteps, lastTouchedAt: new Date().toISOString() };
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
          reason,
          message: 'Offline or network error while contacting AI rescue helper.',
        });
      } finally {
        setShrinkingStepId(null);
      }
    },
    [setActiveNudge, touchActivity]
  );

  const addStep = useCallback(
    (taskId: string, label: string, minutes: number) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id !== taskId
            ? t
            : {
                ...t,
                microSteps: [...t.microSteps, { id: makeId('step'), label, minutes, done: false }],
                estimatedMinutes: t.estimatedMinutes + minutes,
                lastTouchedAt: new Date().toISOString(),
              }
        ),
      }));
    },
    [touchActivity]
  );

  const updateTask = useCallback(
    (
      taskId: string,
      patch: Partial<
        Pick<Task, 'title' | 'notes' | 'dueLabel' | 'dueDate' | 'recurrence' | 'energyLevel' | 'timeBlock'>
      >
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

  const saveResumeNote = useCallback(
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

  const refreshStaleTask = useCallback(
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

  const updateStep = useCallback(
    (taskId: string, stepId: string, label: string, minutes: number) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextSteps = t.microSteps.map((s) => (s.id === stepId ? { ...s, label, minutes } : s));
          return {
            ...t,
            microSteps: nextSteps,
            estimatedMinutes: nextSteps.reduce((sum, s) => sum + s.minutes, 0),
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const deleteStep = useCallback(
    (taskId: string, stepId: string) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId || t.microSteps.length <= 1) return t;
          const nextSteps = t.microSteps.filter((s) => s.id !== stepId);
          return {
            ...t,
            microSteps: nextSteps,
            estimatedMinutes: nextSteps.reduce((sum, s) => sum + s.minutes, 0),
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const moveStep = useCallback(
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
            if (idx <= 0) return t;
            const [picked] = copy.splice(idx, 1);
            copy.unshift(picked);
          } else if (direction === 'up') {
            if (idx <= 0) return t;
            [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
          } else {
            if (idx >= copy.length - 1) return t;
            [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
          }
          return { ...t, microSteps: copy, lastTouchedAt: new Date().toISOString() };
        }),
      }));
    },
    [touchActivity]
  );

  const quickCatch = useCallback(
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
          { id: makeId('step'), label: `Spend 2 minutes starting "${title}"`, done: false, minutes: 2 },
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

  const loadSampleTasks = useCallback(() => {
    touchActivity();
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, hasSeenWelcome: true },
      tasks: [...createSampleTasks(), ...prev.tasks],
    }));
  }, [touchActivity]);

  const parkDistraction = useCallback(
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
          { id: makeId('step'), label: `Spend 2 minutes checking "${thought}"`, done: false, minutes: 2 },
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

  const commitBrainDump = useCallback(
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
          dueDate: d.dueDate || undefined,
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
    },
    [touchActivity]
  );

  const createTask = useCallback(
    (
      title: string,
      notes: string,
      requestedCategory: TaskCategory,
      stepLabels: string[],
      meta?: {
        dueLabel?: string;
        dueDate?: string;
        recurrence?: RecurrenceRule;
        energyLevel?: EnergyLevel;
        timeBlock?: TimeBlock;
      }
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
          dueDate: meta?.dueDate,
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

  const addRoutineTemplate = useCallback(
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
    [setActiveNudge, touchActivity]
  );

  const changeCategory = useCallback(
    (taskId: string, newCategory: TaskCategory) => {
      touchActivity();
      setState((prev) => {
        const cap = prev.profile.bareMinimumMode ? 1 : 3;
        const currentDaily = prev.tasks.filter(
          (t) => t.status === 'active' && t.category === 'daily' && t.id !== taskId
        ).length;
        if (newCategory === 'daily' && currentDaily >= cap) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId ? { ...t, category: newCategory, lastTouchedAt: new Date().toISOString() } : t
          ),
        };
      });
    },
    [touchActivity]
  );

  const swapIntoDaily = useCallback(
    (promoteId: string, demoteDailyId: string) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id === promoteId) return { ...t, category: 'daily', lastTouchedAt: nowIso };
          if (t.id === demoteDailyId) return { ...t, category: 'later', lastTouchedAt: nowIso };
          return t;
        }),
      }));
      playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
    },
    [touchActivity]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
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
          undoAction: { label: 'Undo Delete', kind: 'restore-task', taskSnapshot: target },
        });
      }
    },
    [setActiveNudge]
  );

  const undoAction = useCallback((action: UndoAction) => {
    if (action.kind === 'restore-task' && action.taskSnapshot) {
      const restored = action.taskSnapshot;
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.some((t) => t.id === restored.id) ? prev.tasks : [restored, ...prev.tasks],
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
            ? prev.profile.completionHistory.filter((e) => e.id !== action.historyEventId)
            : prev.profile.completionHistory,
        },
        tasks: prev.tasks.map((t) => {
          if (t.id !== targetTaskId) return t;
          return {
            ...t,
            status: 'active',
            completedAt: undefined,
            microSteps: t.microSteps.map((s) => (s.id === targetStepId ? { ...s, done: false } : s)),
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    }
  }, []);

  const reopenTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id !== taskId
          ? t
          : {
              ...t,
              status: 'active',
              completedAt: undefined,
              microSteps: t.microSteps.map((s) => ({ ...s, done: false })),
              lastTouchedAt: new Date().toISOString(),
            }
      ),
    }));
  }, []);

  const clearSamples = useCallback(() => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => !t.isStarterSample) }));
  }, []);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  }, []);

  const updateNudgeSettings = useCallback((patch: Partial<NudgeSettings>) => {
    setState((prev) => ({ ...prev, nudgeSettings: { ...prev.nudgeSettings, ...patch } }));
  }, []);

  const completeWindDown = useCallback((note: string) => {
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

  const importState = useCallback((imported: AppState) => {
    setState(normalizeAppState(imported));
  }, []);

  const resetAll = useCallback(() => {
    setState(createInitialState(false));
  }, []);

  return {
    state,
    stateRef,
    dailyCap,
    activeTasks,
    dailyTasks,
    activeProjects,
    completedProjects,
    laterTasksCount,
    hasStarterSamples,
    shrinkingStepId,
    shrinkError,
    autoSyncStatus,
    recordFocusSprintCompletion,
    toggleStep,
    shrinkStep,
    stuckRescue,
    applyLocalShrinkFallback,
    addStep,
    updateTask,
    saveResumeNote,
    refreshStaleTask,
    updateStep,
    deleteStep,
    moveStep,
    quickCatch,
    loadSampleTasks,
    parkDistraction,
    commitBrainDump,
    createTask,
    addRoutineTemplate,
    changeCategory,
    swapIntoDaily,
    deleteTask,
    undoAction,
    reopenTask,
    clearSamples,
    updateProfile,
    updateNudgeSettings,
    completeWindDown,
    importState,
    resetAll,
  };
}
