import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Sparkles, WifiOff } from 'lucide-react';
import type { ActiveNudge, AmbientSound, EnergyLevel, ViewTab } from './types';
import { makeId } from './lib/store';
import { setAmbientVolume, startAmbientSound, stopAmbientSound } from './lib/audio';
import { useTaskStore } from './hooks/useTaskStore';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useSmartNudges } from './hooks/useSmartNudges';
import { Sidebar } from './components/Sidebar';
import { TodayView } from './components/TodayView';
import { ProjectsView } from './components/ProjectsView';
import { TaskLogView } from './components/TaskLogView';
import { FocusSanctuaryView } from './components/FocusSanctuaryView';
import { SettingsAndInsightsView } from './components/SettingsAndInsightsView';
import { BrainDumpModal } from './components/BrainDumpModal';
import { EveningWindDownModal } from './components/EveningWindDownModal';
import { NudgeToast } from './components/NudgeToast';

const VIEW_LABELS: Record<ViewTab, string> = {
  today: 'Today',
  projects: 'Big Projects',
  tasks: 'All Tasks',
  focus: 'Focus Timer',
  settings: 'Settings & Insights',
};

const TAB_KEYS: Record<string, ViewTab> = {
  '1': 'today',
  '2': 'projects',
  '3': 'tasks',
  '4': 'focus',
  '5': 'settings',
  f: 'focus',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('today');
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [brainDumpAutoVoice, setBrainDumpAutoVoice] = useState(false);
  const [windDownOpen, setWindDownOpen] = useState(false);

  // Explicit session playback flag so browser autoplay blocks never leave UI lying about active sound
  const [isAmbientPlaying, setIsAmbientPlaying] = useState(false);

  // Live offline status indicator
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );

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

  // Stop ambient sound cleanly on unmount
  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  // Bridge refs to keep hook composition acyclic and re-render-free
  const touchActivityRef = useRef<() => void>(() => {});
  const clearSnoozeRef = useRef<(taskId: string, stepId: string) => void>(() => {});
  const setActiveNudgeRef = useRef<(nudge: ActiveNudge | null) => void>(() => {});
  const resetElapsedRef = useRef<() => void>(() => {});

  const stableTouchActivity = useCallback(() => touchActivityRef.current(), []);
  const stableClearSnooze = useCallback(
    (taskId: string, stepId: string) => clearSnoozeRef.current(taskId, stepId),
    []
  );
  const stableSetActiveNudge = useCallback(
    (nudge: ActiveNudge | null) => setActiveNudgeRef.current(nudge),
    []
  );
  const stableStepCompletedInFocus = useCallback(() => resetElapsedRef.current(), []);

  // 1. Task, step, profile, rollover & background auto-sync store
  const store = useTaskStore({
    touchActivity: stableTouchActivity,
    clearSnoozeForStep: stableClearSnooze,
    setActiveNudge: stableSetActiveNudge,
    onStepCompletedInFocus: stableStepCompletedInFocus,
  });

  // 2. Isolated drift-free visual focus & guided break timer
  const handleBreakCompleted = useCallback(() => {
    setActiveNudgeRef.current({
      id: makeId('break'),
      kind: 'checkin',
      title: 'Break complete — welcome back',
      message: 'Ready to jump right back where you paused? Your breadcrumb is waiting in Focus Timer.',
      createdAt: Date.now(),
    });
  }, []);

  const timer = useFocusTimer({
    nudgeSettings: store.state.nudgeSettings,
    onFocusSessionCompleted: store.recordFocusSprintCompletion,
    onBreakCompleted: handleBreakCompleted,
  });
  resetElapsedRef.current = timer.resetElapsedSegment;

  // 3. Quiet-hours-aware smart nudges & toast scheduler
  const nudges = useSmartNudges({
    nudgeSettings: store.state.nudgeSettings,
    dailyTasks: store.dailyTasks,
    activeProjects: store.activeProjects,
    activeTasks: store.activeTasks,
    isBlocked: timer.focus.isRunning || brainDumpOpen || windDownOpen,
  });
  touchActivityRef.current = nudges.touchActivity;
  clearSnoozeRef.current = nudges.clearSnoozeForStep;
  setActiveNudgeRef.current = nudges.setActiveNudge;

  // Global keyboard shortcuts outside text inputs (B, F, O, 1-5)
  useEffect(() => {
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
        store.updateProfile({ oneThingMode: !store.stateRef.current.profile.oneThingMode });
        setActiveTab('today');
        return;
      }
      const nextTab = TAB_KEYS[key];
      if (nextTab) {
        e.preventDefault();
        setActiveTab(nextTab);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [brainDumpOpen, windDownOpen, store]);

  const handleStartFocus = useCallback(
    (taskId?: string, stepId?: string, durationMinutes?: number, autoRun = true) => {
      const resolvedTaskId =
        taskId ?? store.dailyTasks[0]?.id ?? store.activeTasks[0]?.id ?? null;
      const task = resolvedTaskId
        ? store.stateRef.current.tasks.find((t) => t.id === resolvedTaskId)
        : undefined;
      const targetStep =
        (stepId ? task?.microSteps.find((s) => s.id === stepId) : undefined) ??
        task?.microSteps.find((s) => !s.done);
      const mins =
        durationMinutes ?? Math.min(25, Math.max(5, targetStep?.minutes ?? 15));

      timer.startFocusSession(resolvedTaskId, targetStep?.id ?? null, mins, autoRun);
      setActiveTab('focus');
      nudges.setActiveNudge(null);
      nudges.touchActivity();
    },
    [nudges, store.activeTasks, store.dailyTasks, store.stateRef, timer]
  );

  const handleQuickSprint = useCallback(
    (taskId: string, stepId: string, minutes: number, modeLabel?: string) => {
      handleStartFocus(taskId, stepId, minutes, true);
      if (modeLabel) {
        timer.setIntention(modeLabel);
      }
    },
    [handleStartFocus, timer]
  );

  const handleChangeAmbientSound = useCallback(
    (sound: AmbientSound) => {
      const vol = store.stateRef.current.nudgeSettings.ambientVolume;
      if (sound === 'off') {
        stopAmbientSound();
        setIsAmbientPlaying(false);
      } else {
        startAmbientSound(sound, vol);
        setIsAmbientPlaying(true);
      }
      store.updateNudgeSettings({ ambientSound: sound });
    },
    [store]
  );

  const hideChromeForZen = activeTab === 'focus' && timer.focus.isZenMode;

  return (
    <div className="min-h-screen flex bg-cream text-ink">
      {/* Workspace Sidebar (desktop) + Bottom Nav (mobile) */}
      {!hideChromeForZen && (
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          profile={store.state.profile}
          dailyActiveCount={Math.min(store.dailyTasks.length, store.dailyCap)}
          dailyCap={store.dailyCap}
          projectsActiveCount={store.activeProjects.length}
          totalActiveCount={store.activeTasks.length}
          focus={timer.focus}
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

              {isOffline && (
                <span
                  role="status"
                  className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ochre-soft/80 border border-ochre/30 text-[11px] font-medium text-ink whitespace-nowrap"
                >
                  <WifiOff className="w-3 h-3 text-ochre shrink-0" />
                  <span>
                    Offline mode
                    <span className="hidden md:inline">
                      {' '}— tasks, timer & local Brain Dump work offline
                    </span>
                  </span>
                </span>
              )}
            </div>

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
          </header>
        )}

        {/* Active View Canvas */}
        <main className="flex-1 w-full max-w-[1060px] mx-auto px-5 sm:px-8 pt-6 sm:pt-8 pb-24 lg:pb-10">
          {activeTab === 'today' && (
            <TodayView
              profile={store.state.profile}
              dailyTasks={store.dailyTasks}
              dailyCap={store.dailyCap}
              activeProject={store.activeProjects[0] ?? null}
              totalActiveProjects={store.activeProjects.length}
              activeTasks={store.activeTasks}
              laterTasksCount={store.laterTasksCount}
              hasStarterSamples={store.hasStarterSamples}
              shrinkingStepId={store.shrinkingStepId}
              shrinkError={store.shrinkError}
              onQuickCatch={store.quickCatch}
              onLoadSampleTasks={store.loadSampleTasks}
              onOpenBrainDump={(autoVoice = false) => {
                setBrainDumpAutoVoice(autoVoice);
                setBrainDumpOpen(true);
              }}
              onOpenWindDown={() => setWindDownOpen(true)}
              onSetEnergy={(energy: EnergyLevel) =>
                store.updateProfile({
                  currentEnergy: energy,
                  bareMinimumMode: energy === 'low' ? store.state.profile.bareMinimumMode : false,
                })
              }
              onToggleBareMinimum={() =>
                store.updateProfile({ bareMinimumMode: !store.state.profile.bareMinimumMode })
              }
              onToggleOneThingMode={() =>
                store.updateProfile({ oneThingMode: !store.state.profile.oneThingMode })
              }
              onToggleStep={store.toggleStep}
              onShrinkStep={store.shrinkStep}
              onStuckRescue={store.stuckRescue}
              onApplyLocalShrink={store.applyLocalShrinkFallback}
              onQuickSprint={handleQuickSprint}
              onAddStep={store.addStep}
              onUpdateTask={store.updateTask}
              onUpdateStep={store.updateStep}
              onDeleteStep={store.deleteStep}
              onMoveStep={store.moveStep}
              onStartFocus={(tId, sId) => handleStartFocus(tId, sId, undefined, true)}
              onChangeCategory={store.changeCategory}
              onSwapIntoDaily={store.swapIntoDaily}
              onDeleteTask={store.deleteTask}
              onClearSamples={store.clearSamples}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsView
              activeProjects={store.activeProjects}
              completedProjects={store.completedProjects}
              shrinkingStepId={store.shrinkingStepId}
              shrinkError={store.shrinkError}
              onToggleStep={store.toggleStep}
              onShrinkStep={store.shrinkStep}
              onStuckRescue={store.stuckRescue}
              onApplyLocalShrink={store.applyLocalShrinkFallback}
              onQuickSprint={handleQuickSprint}
              onAddStep={store.addStep}
              onUpdateTask={store.updateTask}
              onUpdateStep={store.updateStep}
              onDeleteStep={store.deleteStep}
              onMoveStep={store.moveStep}
              onChangeCategory={store.changeCategory}
              onDeleteTask={store.deleteTask}
              onStartFocus={(tId, sId) => handleStartFocus(tId, sId, undefined, true)}
              onCreateProject={(title, notes, steps, meta) =>
                store.createTask(title, notes, 'project', steps, meta)
              }
            />
          )}

          {activeTab === 'tasks' && (
            <TaskLogView
              tasks={store.state.tasks}
              dailyTasks={store.dailyTasks.slice(0, store.dailyCap)}
              dailyCap={store.dailyCap}
              shrinkingStepId={store.shrinkingStepId}
              shrinkError={store.shrinkError}
              onToggleStep={store.toggleStep}
              onShrinkStep={store.shrinkStep}
              onStuckRescue={store.stuckRescue}
              onApplyLocalShrink={store.applyLocalShrinkFallback}
              onQuickSprint={handleQuickSprint}
              onAddStep={store.addStep}
              onUpdateTask={store.updateTask}
              onUpdateStep={store.updateStep}
              onDeleteStep={store.deleteStep}
              onMoveStep={store.moveStep}
              onStartFocus={(tId, sId) => handleStartFocus(tId, sId, undefined, true)}
              onChangeCategory={store.changeCategory}
              onSwapIntoDaily={store.swapIntoDaily}
              onDeleteTask={store.deleteTask}
              onRefreshStaleTask={store.refreshStaleTask}
              onReopenTask={store.reopenTask}
              onCreateTask={store.createTask}
              onAddRoutineTemplate={store.addRoutineTemplate}
              onOpenBrainDump={() => {
                setBrainDumpAutoVoice(false);
                setBrainDumpOpen(true);
              }}
            />
          )}

          {activeTab === 'focus' && (
            <FocusSanctuaryView
              focus={timer.focus}
              activeTasks={store.activeTasks}
              breakMenu={store.state.profile.breakMenu}
              chimeStyle={store.state.nudgeSettings.chimeStyle}
              halfwayChime={store.state.nudgeSettings.halfwayChime}
              ambientSound={store.state.nudgeSettings.ambientSound}
              ambientVolume={store.state.nudgeSettings.ambientVolume}
              isAmbientPlaying={isAmbientPlaying}
              shrinkingStepId={store.shrinkingStepId}
              shrinkError={store.shrinkError}
              onToggleRun={timer.toggleRun}
              onReset={timer.resetTimer}
              onSetDurationMinutes={timer.setDurationMinutes}
              onExtendMinutes={timer.extendMinutes}
              onStartBreak={timer.startBreak}
              onEndBreakAndResume={timer.endBreakAndResume}
              onDismissCheckIn={timer.dismissCheckIn}
              onSetIntention={timer.setIntention}
              onSetAfterReward={timer.setAfterReward}
              onSaveResumeNote={store.saveResumeNote}
              onToggleZenMode={timer.toggleZenMode}
              onSelectTaskStep={timer.selectTaskStep}
              onCompleteCurrentStep={store.toggleStep}
              onShrinkStep={store.shrinkStep}
              onStuckRescue={store.stuckRescue}
              onApplyLocalShrink={store.applyLocalShrinkFallback}
              onQuickSprint={handleQuickSprint}
              onParkDistraction={store.parkDistraction}
              onToggleHalfwayChime={() =>
                store.updateNudgeSettings({ halfwayChime: !store.state.nudgeSettings.halfwayChime })
              }
              onChangeChimeStyle={(style) => store.updateNudgeSettings({ chimeStyle: style })}
              onChangeAmbientSound={handleChangeAmbientSound}
              onChangeAmbientVolume={(vol: number) => {
                setAmbientVolume(vol);
                store.updateNudgeSettings({ ambientVolume: vol });
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsAndInsightsView
              profile={store.state.profile}
              nudgeSettings={store.state.nudgeSettings}
              fullState={store.state}
              autoSyncStatus={store.autoSyncStatus}
              onUpdateProfile={store.updateProfile}
              onUpdateNudgeSettings={store.updateNudgeSettings}
              onTriggerTestNudge={() => nudges.triggerGentleNudge('checkin', true)}
              onImportState={store.importState}
              onResetAll={() => {
                stopAmbientSound();
                setIsAmbientPlaying(false);
                store.resetAll();
              }}
            />
          )}
        </main>
      </div>

      {/* AI Brain Dump Modal */}
      <BrainDumpModal
        isOpen={brainDumpOpen}
        autoStartVoice={brainDumpAutoVoice}
        activeDailyCount={Math.min(store.dailyTasks.length, store.dailyCap)}
        dailyCap={store.dailyCap}
        onClose={() => {
          setBrainDumpOpen(false);
          setBrainDumpAutoVoice(false);
        }}
        onCommitTasks={store.commitBrainDump}
      />

      {/* End-of-Day Wind-Down Modal */}
      <EveningWindDownModal
        isOpen={windDownOpen}
        profile={store.state.profile}
        unfinishedDailyTasks={store.dailyTasks}
        onClose={() => setWindDownOpen(false)}
        onMoveToLater={(taskId) => store.changeCategory(taskId, 'later')}
        onCompleteWindDown={store.completeWindDown}
      />

      {/* Gentle Nudge & Undo Toast */}
      <NudgeToast
        nudge={nudges.activeNudge}
        onDismiss={() => nudges.setActiveNudge(null)}
        onSnooze={nudges.snoozeNudge}
        onFocusNow={(tId, sId) => handleStartFocus(tId, sId, 5, true)}
        onShrinkStep={store.shrinkStep}
        onMoveToLater={(tId) => store.changeCategory(tId, 'later')}
        onUndo={store.undoAction}
      />
    </div>
  );
}
