import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Sparkles } from 'lucide-react';
import type {
  ActiveNudge,
  AmbientSound,
  AppState,
  BrainDumpDraftQuest,
  EnergyLevel,
  FocusState,
  HeroProfile,
  NudgeSettings,
  Quest,
  QuestTier,
  RecurrenceRule,
  RoutineTemplate,
  ShrinkErrorState,
  StuckReason,
  UndoAction,
  ViewTab,
} from './types';
import {
  applyXpGain,
  calculateBossHp,
  createInitialState,
  evaluateRelics,
  isWithinQuietHours,
  loadPersistedState,
  makeId,
  markDailyActionForStreak,
  normalizeAppState,
  pickGentleNudgeCopy,
  rolloverStateForToday,
  savePersistedState,
} from './lib/rpg';
import {
  playSoftChime,
  sendBrowserNotification,
  setAmbientVolume,
  startAmbientSound,
  stopAmbientSound,
} from './lib/audio';
import { Sidebar } from './components/Sidebar';
import { TodayView } from './components/TodayView';
import { BossBattlesView } from './components/BossBattlesView';
import { QuestLogView } from './components/QuestLogView';
import { FocusSanctuaryView } from './components/FocusSanctuaryView';
import { HeroAndNudgesView } from './components/HeroAndNudgesView';
import { BrainDumpModal } from './components/BrainDumpModal';
import { CampfireWindDownModal } from './components/CampfireWindDownModal';
import { NudgeToast } from './components/NudgeToast';

const VIEW_LABELS: Record<ViewTab, string> = {
  today: 'Today',
  bosses: 'Boss Battles',
  quests: 'Quest Log',
  focus: 'Focus Timer',
  hero: 'Hero & Nudges',
};

const DEFAULT_TITLE = 'Hearthquest — ADHD RPG Quest & Focus Companion';

function formatTabClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [activeTab, setActiveTab] = useState<ViewTab>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [brainDumpAutoVoice, setBrainDumpAutoVoice] = useState(false);
  const [windDownOpen, setWindDownOpen] = useState(false);
  const [activeNudge, setActiveNudge] = useState<ActiveNudge | null>(null);
  const [shrinkingStepId, setShrinkingStepId] = useState<string | null>(null);
  const [shrinkError, setShrinkError] = useState<ShrinkErrorState | null>(null);

  const [focus, setFocus] = useState<FocusState>({
    mode: 'focus',
    activeQuestId: null,
    activeStepId: null,
    durationSeconds: 15 * 60,
    remainingSeconds: 15 * 60,
    endsAt: null,
    elapsedFocusSeconds: 0,
    isRunning: false,
    halfwayChimePlayed: false,
    isZenMode: false,
  });

  const lastInteractionRef = useRef<number>(Date.now());
  const snoozeUntilRef = useRef<number>(0);
  const nudgeRotationRef = useRef<number>(0);
  const snoozeCountsRef = useRef<Record<string, number>>({});
  const lastFocusTickRef = useRef<number>(Date.now());

  // Persist to localStorage whenever state updates
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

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

  // Ambient Soundscape lifecycle
  useEffect(() => {
    if (state.nudgeSettings.ambientSound === 'off') {
      stopAmbientSound();
    } else {
      startAmbientSound(state.nudgeSettings.ambientSound, state.nudgeSettings.ambientVolume);
    }
  }, [state.nudgeSettings.ambientSound, state.nudgeSettings.ambientVolume]);

  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  // Mirror live countdown in browser tab title for time blindness support
  useEffect(() => {
    if (focus.isRunning && focus.remainingSeconds > 0) {
      const prefix = focus.mode === 'break' ? 'Break' : 'Focus';
      document.title = `${formatTabClock(focus.remainingSeconds)} · ${prefix} · Hearthquest`;
    } else {
      document.title = DEFAULT_TITLE;
    }
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [focus.isRunning, focus.mode, focus.remainingSeconds]);

  // Keyboard shortcut: press 'b' outside inputs to launch AI Brain Dump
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
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setBrainDumpAutoVoice(false);
        setBrainDumpOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [brainDumpOpen, windDownOpen]);

  const dailyCap = state.hero.bareMinimumMode ? 1 : 3;

  const activeQuests = useMemo(
    () => state.quests.filter((q) => q.status === 'active'),
    [state.quests]
  );

  const dailyQuests = useMemo(
    () => activeQuests.filter((q) => q.tier === 'daily'),
    [activeQuests]
  );

  const activeBosses = useMemo(
    () => activeQuests.filter((q) => q.tier === 'boss'),
    [activeQuests]
  );

  const defeatedBosses = useMemo(
    () => state.quests.filter((q) => q.tier === 'boss' && q.status === 'completed'),
    [state.quests]
  );

  const sideQuestsCount = useMemo(
    () => activeQuests.filter((q) => q.tier === 'side').length,
    [activeQuests]
  );

  const hasStarterSamples = useMemo(
    () => state.quests.some((q) => q.isStarterSample),
    [state.quests]
  );

  const sprintXpBonus = state.hero.heroClass === 'Stargazer' ? 35 : 25;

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

      const targetQuest = dailyQuests[0] ?? activeBosses[0] ?? activeQuests[0];
      const nextStep = targetQuest?.microSteps.find((s) => !s.done);
      const snoozeKey = nextStep ? `${targetQuest?.id}:${nextStep.id}` : targetQuest?.id ?? 'none';
      const snoozeCount = snoozeCountsRef.current[snoozeKey] ?? 0;

      const copy = pickGentleNudgeCopy(
        forceKind ?? 'checkin',
        targetQuest?.title,
        nextStep?.label,
        nextStep?.minutes,
        snoozeCount,
        nudgeRotationRef.current++
      );

      playSoftChime(settings.chimeStyle, 'nudge');
      if (settings.browserNotificationsEnabled) {
        sendBrowserNotification('Hearthquest · Gentle Nudge', copy.message);
      }

      setActiveNudge({
        id: makeId('nudge'),
        kind: forceKind ?? 'checkin',
        title: copy.title,
        message: copy.message,
        questId: targetQuest?.id,
        stepId: nextStep?.id,
        createdAt: Date.now(),
        offerSwap: copy.offerSwap,
      });
    },
    [activeBosses, activeQuests, dailyQuests]
  );

  // Background Smart Nudge Scheduler (respects quiet hours, snooze, & activity)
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
        const hasIdlePriority = dailyQuests.some(
          (q) => now - new Date(q.lastTouchedAt).getTime() >= idleMs
        );
        triggerGentleNudge(hasIdlePriority ? 'idle' : 'checkin', false);
      }
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [
    brainDumpOpen,
    windDownOpen,
    dailyQuests,
    focus.isRunning,
    state.nudgeSettings.enabled,
    triggerGentleNudge,
  ]);

  // Drift-Free Timestamp Focus / Break Countdown Ticker
  useEffect(() => {
    if (!focus.isRunning || !focus.endsAt) return;
    lastFocusTickRef.current = Date.now();

    const syncClock = () => {
      const now = Date.now();
      const deltaSec = Math.max(0, Math.round((now - lastFocusTickRef.current) / 1000));
      lastFocusTickRef.current = now;

      let shouldPlayHalfway = false;

      setFocus((prev) => {
        if (!prev.isRunning || !prev.endsAt) return prev;
        const nextRemaining = Math.max(0, Math.ceil((prev.endsAt - now) / 1000));
        const nextElapsed =
          prev.mode === 'focus' ? prev.elapsedFocusSeconds + deltaSec : prev.elapsedFocusSeconds;

        if (nextRemaining <= 0) {
          return {
            ...prev,
            remainingSeconds: 0,
            endsAt: null,
            elapsedFocusSeconds: nextElapsed,
            isRunning: false,
          };
        }

        const halfPoint = Math.floor(prev.durationSeconds / 2);
        const halfNow =
          prev.mode === 'focus' &&
          stateRef.current.nudgeSettings.halfwayChime &&
          !prev.halfwayChimePlayed &&
          prev.durationSeconds >= 120 &&
          nextRemaining <= halfPoint;

        if (halfNow) {
          shouldPlayHalfway = true;
        }

        if (nextRemaining === prev.remainingSeconds && !halfNow && deltaSec === 0) {
          return prev;
        }

        return {
          ...prev,
          remainingSeconds: nextRemaining,
          elapsedFocusSeconds: nextElapsed,
          halfwayChimePlayed: prev.halfwayChimePlayed || halfNow,
        };
      });

      if (shouldPlayHalfway) {
        playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'halfway');
      }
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

  // Detect Focus Sprint or Guided Break completion (side-effect-safe outside setState!)
  const prevRemainingRef = useRef<number>(focus.remainingSeconds);
  useEffect(() => {
    if (prevRemainingRef.current > 0 && focus.remainingSeconds === 0) {
      const settings = stateRef.current.nudgeSettings;

      if (focus.mode === 'break') {
        playSoftChime(settings.chimeStyle, 'breakDone');
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            'Hearthquest · Break Complete',
            'Welcome back! Ready for your next small step?'
          );
        }
        setActiveNudge({
          id: makeId('breakdone'),
          kind: 'info',
          title: 'Break complete — welcome back',
          message: 'Hope that felt good. Pick one small step whenever you’re ready to roll again.',
          createdAt: Date.now(),
        });
      } else {
        const completedMins = Math.max(1, Math.round(focus.durationSeconds / 60));
        const current = stateRef.current;
        const xpAward = current.hero.heroClass === 'Stargazer' ? 35 : 25;

        playSoftChime(settings.chimeStyle, 'timerDone');
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            'Hearthquest · Focus Sprint Complete',
            `You focused for ${completedMins} minutes and earned +${xpAward} XP.`
          );
        }

        const streakedHero = markDailyActionForStreak(current.hero);
        const { updatedHero, leveledUp, newLevel } = applyXpGain(streakedHero, xpAward);
        const heroWithStats: HeroProfile = {
          ...updatedHero,
          focusMinutesToday: updatedHero.focusMinutesToday + completedMins,
          focusSprintsCompleted: updatedHero.focusSprintsCompleted + 1,
          todayLog: [
            {
              id: makeId('log'),
              label: `Completed ${completedMins}-minute Focus Sprint`,
              kind: 'sprint' as const,
              minutes: completedMins,
              at: new Date().toISOString(),
            },
            ...updatedHero.todayLog,
          ].slice(0, 60),
        };
        heroWithStats.unlockedRelics = evaluateRelics(heroWithStats);

        setState((prev) => ({ ...prev, hero: heroWithStats }));
        setActiveNudge({
          id: makeId('celebrate'),
          kind: leveledUp ? 'levelup' : 'celebration',
          title: leveledUp
            ? `Level ${newLevel} Reached!`
            : `Focus Sprint Complete (+${xpAward} XP)`,
          message: leveledUp
            ? `Your ${completedMins}-minute sprint pushed you to Level ${newLevel}. Take a guided break and enjoy the win.`
            : `Great steady work for ${completedMins} minutes. Check off your step or start a 3–5m Dopamine Break.`,
          createdAt: Date.now(),
        });
      }
    }
    prevRemainingRef.current = focus.remainingSeconds;
  }, [focus.durationSeconds, focus.mode, focus.remainingSeconds]);

  const handleToggleStep = useCallback(
    (questId: string, stepId: string, actualMinutes?: number) => {
      touchActivity();
      setShrinkError(null);

      const current = stateRef.current;
      const nowIso = new Date().toISOString();
      let xpDelta = 0;
      let completedQuest: Quest | null = null;
      let stepNowDone = false;
      let toggledStepLabel = '';
      let toggledStepEst = 5;
      let toggledQuestTitle = '';

      const updatedQuests = current.quests.map((q) => {
        if (q.id !== questId) return q;
        toggledQuestTitle = q.title;

        const newSteps = q.microSteps.map((s) => {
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
        const alreadyClaimed = Boolean(q.completionRewardClaimed);

        const nextStatus: Quest['status'] = allDone ? 'completed' : 'active';
        const updatedQuest: Quest = {
          ...q,
          microSteps: newSteps,
          status: nextStatus,
          lastTouchedAt: nowIso,
          completedAt: allDone ? nowIso : undefined,
          completionRewardClaimed: alreadyClaimed || allDone,
          actualMinutesSpent:
            stepNowDone && actualMinutes
              ? (q.actualMinutesSpent ?? 0) + actualMinutes
              : q.actualMinutesSpent,
        };

        const hp = calculateBossHp(updatedQuest);
        updatedQuest.bossCurrentHp = hp.currentHp;

        if (stepNowDone) {
          xpDelta += 15;
        } else {
          xpDelta -= 15;
        }

        // Prevent XP / completion farming when toggling a step off & back on
        if (allDone && !alreadyClaimed) {
          const bossBonus =
            q.tier === 'boss' && current.hero.heroClass === 'Artisan'
              ? Math.round(q.xpReward * 0.15)
              : 0;
          xpDelta += q.xpReward + bossBonus;
          completedQuest = { ...updatedQuest, xpReward: q.xpReward + bossBonus };
        }

        return updatedQuest;
      });

      const baseHero = stepNowDone ? markDailyActionForStreak(current.hero) : current.hero;
      const { updatedHero, leveledUp, newLevel } = applyXpGain(baseHero, xpDelta);

      const newLogEntries = [...updatedHero.todayLog];
      if (stepNowDone && toggledStepLabel) {
        newLogEntries.unshift({
          id: makeId('log'),
          label: completedQuest
            ? `Finished "${toggledQuestTitle}"`
            : `${toggledStepLabel} (${toggledQuestTitle})`,
          kind: completedQuest ? 'quest' : 'step',
          minutes: actualMinutes ?? toggledStepEst,
          at: nowIso,
        });
      }

      const newCalibration = [...updatedHero.calibrationSamples];
      if (stepNowDone && actualMinutes && actualMinutes > 0) {
        newCalibration.push({
          id: makeId('cal'),
          questTitle: toggledQuestTitle,
          estimatedMinutes: toggledStepEst,
          actualMinutes,
          at: nowIso,
        });
      }

      const nextHero: HeroProfile = {
        ...updatedHero,
        questsCompleted: updatedHero.questsCompleted + (completedQuest ? 1 : 0),
        bossesDefeated:
          updatedHero.bossesDefeated +
          (completedQuest && (completedQuest as Quest).tier === 'boss' ? 1 : 0),
        lowFogWins:
          updatedHero.lowFogWins + (stepNowDone && updatedHero.currentEnergy === 'low' ? 1 : 0),
        todayLog: newLogEntries.slice(0, 60),
        calibrationSamples: newCalibration.slice(-30),
      };
      nextHero.unlockedRelics = evaluateRelics(nextHero);

      setState({
        ...current,
        hero: nextHero,
        quests: updatedQuests,
      });

      // Reset elapsed timer counter when completing a step in focus mode
      if (stepNowDone && actualMinutes) {
        setFocus((prev) => ({ ...prev, elapsedFocusSeconds: 0 }));
      }

      // Reset snooze count for this step once touched
      delete snoozeCountsRef.current[`${questId}:${stepId}`];

      // Side effects triggered cleanly outside state updater
      if (leveledUp) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'levelup');
        setActiveNudge({
          id: makeId('lvl'),
          kind: 'levelup',
          title: `Level ${newLevel} Reached!`,
          message: `Steady momentum pays off. Visit Hero & Nudges to see your updated title and relics.`,
          createdAt: Date.now(),
        });
      } else if (completedQuest) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'quest');
        const finished = completedQuest as Quest;
        setActiveNudge({
          id: makeId('win'),
          kind: 'celebration',
          title:
            finished.tier === 'boss'
              ? `Boss Defeated (+${finished.xpReward} XP)`
              : `Quest Complete (+${finished.xpReward} XP)`,
          message: `"${finished.title}" is officially done.`,
          createdAt: Date.now(),
          undoAction: {
            label: 'Undo step',
            kind: 'uncomplete-step',
            questId,
            stepId,
          },
        });
      } else if (stepNowDone) {
        playSoftChime(current.nudgeSettings.chimeStyle, 'step');
      }
    },
    [touchActivity]
  );

  const handleShrinkStep = useCallback(
    async (questId: string, stepId: string) => {
      touchActivity();
      const targetQuest = stateRef.current.quests.find((q) => q.id === questId);
      const targetStep = targetQuest?.microSteps.find((s) => s.id === stepId);
      if (!targetQuest || !targetStep) return;

      setShrinkingStepId(stepId);
      setShrinkError(null);

      try {
        const res = await fetch('/api/ai/shrink-step', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questTitle: targetQuest.title,
            stepLabel: targetStep.label,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setShrinkError({
            questId,
            stepId,
            message: data?.error || 'Could not shrink that step right now.',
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
            questId,
            stepId,
            message: 'AI did not return smaller steps. Try editing the step manually.',
          });
          return;
        }

        setState((prev) => ({
          ...prev,
          quests: prev.quests.map((q) => {
            if (q.id !== questId) return q;
            const idx = q.microSteps.findIndex((s) => s.id === stepId);
            if (idx === -1) return q;
            const nextSteps = [...q.microSteps];
            nextSteps.splice(idx, 1, ...tinySteps);
            const updated: Quest = {
              ...q,
              microSteps: nextSteps,
              lastTouchedAt: new Date().toISOString(),
            };
            updated.bossCurrentHp = calculateBossHp(updated).currentHp;
            return updated;
          }),
        }));
      } catch {
        setShrinkError({
          questId,
          stepId,
          message: 'Network error while contacting AI step helper.',
        });
      } finally {
        setShrinkingStepId(null);
      }
    },
    [touchActivity]
  );

  const handleStuckRescue = useCallback(
    async (questId: string, stepId: string, reason: StuckReason) => {
      touchActivity();
      const targetQuest = stateRef.current.quests.find((q) => q.id === questId);
      const targetStep = targetQuest?.microSteps.find((s) => s.id === stepId);
      if (!targetQuest || !targetStep) return;

      setShrinkingStepId(stepId);
      setShrinkError(null);

      try {
        const res = await fetch('/api/ai/stuck-rescue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questTitle: targetQuest.title,
            stepLabel: targetStep.label,
            reason,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setShrinkError({
            questId,
            stepId,
            message: data?.error || 'Could not generate a stuck rescue right now.',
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
          quests: prev.quests.map((q) => {
            if (q.id !== questId) return q;
            const idx = q.microSteps.findIndex((s) => s.id === stepId);
            const nextSteps = [...q.microSteps];
            if (idx !== -1 && rescuedSteps.length > 0) {
              nextSteps.splice(idx, 1, ...rescuedSteps);
            }
            const nextNotes = starterDraft
              ? q.notes
                ? `${q.notes}\nStarter draft: ${starterDraft}`
                : `Starter draft: ${starterDraft}`
              : q.notes;
            const updated: Quest = {
              ...q,
              notes: nextNotes,
              microSteps: nextSteps,
              lastTouchedAt: new Date().toISOString(),
            };
            updated.bossCurrentHp = calculateBossHp(updated).currentHp;
            return updated;
          }),
        }));

        playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
        setActiveNudge({
          id: makeId('rescue'),
          kind: 'info',
          title: reason === 'unclear' ? 'Starter draft ready' : 'Gentle rescue steps added',
          message: starterDraft ? `${reframe} Starter: "${starterDraft}"` : reframe,
          createdAt: Date.now(),
        });
      } catch {
        setShrinkError({
          questId,
          stepId,
          message: 'Network error while contacting AI rescue helper.',
        });
      } finally {
        setShrinkingStepId(null);
      }
    },
    [touchActivity]
  );

  const handleStartFocus = useCallback(
    (questId?: string, stepId?: string, presetMinutes?: number, autoRun = true) => {
      touchActivity();
      const current = stateRef.current;
      const targetQuest = questId
        ? current.quests.find((q) => q.id === questId)
        : dailyQuests[0] ?? activeBosses[0] ?? activeQuests[0];
      const targetStep =
        targetQuest?.microSteps.find((s) => s.id === stepId && !s.done) ??
        targetQuest?.microSteps.find((s) => !s.done);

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

      setFocus((prev) => ({
        ...prev,
        mode: 'focus',
        activeQuestId: targetQuest?.id ?? null,
        activeStepId: targetStep?.id ?? null,
        durationSeconds: secs,
        remainingSeconds: secs,
        endsAt: autoRun ? Date.now() + secs * 1000 : null,
        elapsedFocusSeconds: 0,
        isRunning: autoRun,
        halfwayChimePlayed: false,
      }));
      setActiveTab('focus');
    },
    [activeBosses, activeQuests, dailyQuests, touchActivity]
  );

  const handleQuickSprint = useCallback(
    (questId: string, stepId: string, minutes: number, modeLabel?: string) => {
      handleStartFocus(questId, stepId, minutes, true);
      if (modeLabel) {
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
    (questId: string, label: string, minutes: number) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        quests: prev.quests.map((q) => {
          if (q.id !== questId) return q;
          const updated: Quest = {
            ...q,
            microSteps: [...q.microSteps, { id: makeId('step'), label, minutes, done: false }],
            estimatedMinutes: q.estimatedMinutes + minutes,
            lastTouchedAt: new Date().toISOString(),
          };
          updated.bossCurrentHp = calculateBossHp(updated).currentHp;
          return updated;
        }),
      }));
    },
    [touchActivity]
  );

  const handleUpdateQuest = useCallback(
    (
      questId: string,
      patch: Partial<Pick<Quest, 'title' | 'notes' | 'dueLabel' | 'recurrence' | 'energyLevel'>>
    ) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        quests: prev.quests.map((q) =>
          q.id === questId ? { ...q, ...patch, lastTouchedAt: new Date().toISOString() } : q
        ),
      }));
    },
    [touchActivity]
  );

  const handleUpdateStep = useCallback(
    (questId: string, stepId: string, label: string, minutes: number) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        quests: prev.quests.map((q) => {
          if (q.id !== questId) return q;
          const nextSteps = q.microSteps.map((s) =>
            s.id === stepId ? { ...s, label, minutes } : s
          );
          const totalMins = nextSteps.reduce((sum, s) => sum + s.minutes, 0);
          return {
            ...q,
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
    (questId: string, stepId: string) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        quests: prev.quests.map((q) => {
          if (q.id !== questId || q.microSteps.length <= 1) return q;
          const nextSteps = q.microSteps.filter((s) => s.id !== stepId);
          const totalMins = nextSteps.reduce((sum, s) => sum + s.minutes, 0);
          const updated: Quest = {
            ...q,
            microSteps: nextSteps,
            estimatedMinutes: totalMins,
            lastTouchedAt: new Date().toISOString(),
          };
          updated.bossCurrentHp = calculateBossHp(updated).currentHp;
          return updated;
        }),
      }));
    },
    [touchActivity]
  );

  const handleMoveStepToTop = useCallback(
    (questId: string, stepId: string) => {
      touchActivity();
      setState((prev) => ({
        ...prev,
        quests: prev.quests.map((q) => {
          if (q.id !== questId) return q;
          const idx = q.microSteps.findIndex((s) => s.id === stepId);
          if (idx <= 0) return q;
          const copy = [...q.microSteps];
          const [picked] = copy.splice(idx, 1);
          copy.unshift(picked);
          return {
            ...q,
            microSteps: copy,
            lastTouchedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [touchActivity]
  );

  const handleQuickCatch = useCallback(
    (title: string): QuestTier => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const current = stateRef.current;
      const cap = current.hero.bareMinimumMode ? 1 : 3;
      const currentDailyCount = current.quests.filter(
        (q) => q.status === 'active' && q.tier === 'daily'
      ).length;
      const tier: QuestTier = currentDailyCount < cap ? 'daily' : 'side';

      const newQuest: Quest = {
        id: makeId('quest'),
        title,
        notes: '',
        tier,
        status: 'active',
        estimatedMinutes: 10,
        xpReward: tier === 'daily' ? 95 : 60,
        bossMaxHp: 100,
        bossCurrentHp: 100,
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
        quests: [newQuest, ...prev.quests],
      }));
      playSoftChime(current.nudgeSettings.chimeStyle, 'step');
      return tier;
    },
    [touchActivity]
  );

  const handleParkDistraction = useCallback(
    (thought: string) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const parked: Quest = {
        id: makeId('quest'),
        title: thought,
        notes: 'Parked during a Focus Sprint so you could stay in flow.',
        tier: 'side',
        status: 'active',
        estimatedMinutes: 5,
        xpReward: 60,
        bossMaxHp: 100,
        bossCurrentHp: 100,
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
      setState((prev) => ({ ...prev, quests: [parked, ...prev.quests] }));
    },
    [touchActivity]
  );

  const handleCommitBrainDump = useCallback(
    (drafts: BrainDumpDraftQuest[]) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const current = stateRef.current;
      const cap = current.hero.bareMinimumMode ? 1 : 3;

      let currentDailyCount = current.quests.filter(
        (q) => q.status === 'active' && q.tier === 'daily'
      ).length;

      const created: Quest[] = drafts.map((d) => {
        let assignedTier: QuestTier = d.tier;
        if (assignedTier === 'daily') {
          if (currentDailyCount >= cap) {
            assignedTier = 'side';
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
          id: makeId('quest'),
          title: d.title.trim(),
          notes: d.notes.trim(),
          tier: assignedTier,
          status: 'active',
          estimatedMinutes: steps.reduce((sum, s) => sum + s.minutes, 0) || d.estimatedMinutes,
          xpReward: d.xpReward,
          bossMaxHp: 100,
          bossCurrentHp: 100,
          energyLevel: d.energyLevel || 'steady',
          recurrence: d.recurrence || 'none',
          dueLabel: d.dueLabel.trim() || undefined,
          timeBlock: d.timeBlock || 'anytime',
          createdAt: nowIso,
          lastTouchedAt: nowIso,
          microSteps: steps,
        };
      });

      const archivistBonus = current.hero.heroClass === 'Archivist' ? 15 : 0;
      const xpRes = applyXpGain(current.hero, archivistBonus);

      const nextHero: HeroProfile = {
        ...xpRes.updatedHero,
        brainDumpsUsed: xpRes.updatedHero.brainDumpsUsed + 1,
      };
      nextHero.unlockedRelics = evaluateRelics(nextHero);

      setState({
        ...current,
        hero: nextHero,
        quests: [...created, ...current.quests],
      });

      playSoftChime(current.nudgeSettings.chimeStyle, xpRes.leveledUp ? 'levelup' : 'quest');
      if (archivistBonus > 0) {
        setActiveNudge({
          id: makeId('archivist'),
          kind: xpRes.leveledUp ? 'levelup' : 'celebration',
          title: `Brain Dump Organized (+${archivistBonus} XP Archivist Perk)`,
          message: `${created.length} clear ${created.length === 1 ? 'quest' : 'quests'} added to your board.`,
          createdAt: Date.now(),
        });
      }
      setActiveTab('today');
    },
    [touchActivity]
  );

  const handleCreateQuest = useCallback(
    (
      title: string,
      notes: string,
      requestedTier: QuestTier,
      stepLabels: string[],
      meta?: { dueLabel?: string; recurrence?: RecurrenceRule; energyLevel?: EnergyLevel }
    ) => {
      touchActivity();
      const nowIso = new Date().toISOString();

      setState((prev) => {
        const cap = prev.hero.bareMinimumMode ? 1 : 3;
        const currentDailyCount = prev.quests.filter(
          (q) => q.status === 'active' && q.tier === 'daily'
        ).length;
        const tier: QuestTier =
          requestedTier === 'daily' && currentDailyCount >= cap ? 'side' : requestedTier;

        const steps = stepLabels.map((label) => ({
          id: makeId('step'),
          label,
          done: false,
          minutes: 5,
        }));

        const newQuest: Quest = {
          id: makeId('quest'),
          title,
          notes,
          tier,
          status: 'active',
          estimatedMinutes: steps.length * 5,
          xpReward: tier === 'boss' ? 250 : tier === 'daily' ? 100 : 60,
          bossMaxHp: 100,
          bossCurrentHp: 100,
          energyLevel: meta?.energyLevel ?? 'steady',
          recurrence: meta?.recurrence ?? 'none',
          dueLabel: meta?.dueLabel,
          timeBlock: 'anytime',
          createdAt: nowIso,
          lastTouchedAt: nowIso,
          microSteps: steps,
        };

        return {
          ...prev,
          quests: [newQuest, ...prev.quests],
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
      const cap = current.hero.bareMinimumMode ? 1 : 3;
      const currentDailyCount = current.quests.filter(
        (q) => q.status === 'active' && q.tier === 'daily'
      ).length;
      const assignedTier: QuestTier =
        tpl.tier === 'daily' && currentDailyCount >= cap ? 'side' : tpl.tier;

      const steps = tpl.steps.map((s) => ({
        id: makeId('step'),
        label: s.label,
        minutes: s.minutes,
        done: false,
      }));

      const newQuest: Quest = {
        id: makeId('quest'),
        title: tpl.name,
        notes: tpl.notes,
        tier: assignedTier,
        status: 'active',
        estimatedMinutes: steps.reduce((acc, s) => acc + s.minutes, 0),
        xpReward: assignedTier === 'boss' ? 250 : assignedTier === 'daily' ? 100 : 65,
        bossMaxHp: 100,
        bossCurrentHp: 100,
        energyLevel: tpl.energyLevel,
        recurrence: tpl.recurrence,
        timeBlock: tpl.timeBlock,
        createdAt: nowIso,
        lastTouchedAt: nowIso,
        microSteps: steps,
      };

      setState((prev) => ({ ...prev, quests: [newQuest, ...prev.quests] }));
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

  const handleChangeTier = useCallback(
    (questId: string, newTier: QuestTier) => {
      touchActivity();
      setState((prev) => {
        const cap = prev.hero.bareMinimumMode ? 1 : 3;
        const currentDaily = prev.quests.filter(
          (q) => q.status === 'active' && q.tier === 'daily' && q.id !== questId
        ).length;
        if (newTier === 'daily' && currentDaily >= cap) {
          return prev;
        }
        return {
          ...prev,
          quests: prev.quests.map((q) => {
            if (q.id !== questId) return q;
            const updated: Quest = {
              ...q,
              tier: newTier,
              xpReward:
                newTier === 'boss'
                  ? Math.max(q.xpReward, 250)
                  : newTier === 'daily'
                  ? Math.max(q.xpReward, 100)
                  : q.xpReward,
              lastTouchedAt: new Date().toISOString(),
            };
            updated.bossCurrentHp = calculateBossHp(updated).currentHp;
            return updated;
          }),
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
        quests: prev.quests.map((q) => {
          if (q.id === promoteId) {
            return {
              ...q,
              tier: 'daily',
              xpReward: Math.max(q.xpReward, 100),
              lastTouchedAt: nowIso,
            };
          }
          if (q.id === demoteDailyId) {
            return { ...q, tier: 'side', lastTouchedAt: nowIso };
          }
          return q;
        }),
      }));
      playSoftChime(stateRef.current.nudgeSettings.chimeStyle, 'step');
    },
    [touchActivity]
  );

  const handleDeleteQuest = useCallback((questId: string) => {
    const target = stateRef.current.quests.find((q) => q.id === questId);
    setState((prev) => ({
      ...prev,
      quests: prev.quests.filter((q) => q.id !== questId),
    }));
    if (target) {
      setActiveNudge({
        id: makeId('del'),
        kind: 'info',
        title: 'Quest removed',
        message: `"${target.title}" was deleted.`,
        createdAt: Date.now(),
        undoAction: {
          label: 'Undo Delete',
          kind: 'restore-quest',
          questSnapshot: target,
        },
      });
    }
  }, []);

  const handleUndo = useCallback((action: UndoAction) => {
    if (action.kind === 'restore-quest' && action.questSnapshot) {
      const restored = action.questSnapshot;
      setState((prev) => ({
        ...prev,
        quests: prev.quests.some((q) => q.id === restored.id)
          ? prev.quests
          : [restored, ...prev.quests],
      }));
    } else if (action.kind === 'uncomplete-step' && action.questId && action.stepId) {
      handleToggleStep(action.questId, action.stepId);
    }
  }, [handleToggleStep]);

  const handleReopenQuest = useCallback((questId: string) => {
    setState((prev) => ({
      ...prev,
      quests: prev.quests.map((q) => {
        if (q.id !== questId) return q;
        const resetSteps = q.microSteps.map((s) => ({ ...s, done: false }));
        return {
          ...q,
          status: 'active',
          completedAt: undefined,
          completionRewardClaimed: false,
          bossCurrentHp: q.bossMaxHp || 100,
          microSteps: resetSteps,
          lastTouchedAt: new Date().toISOString(),
        };
      }),
    }));
  }, []);

  const handleClearSamples = useCallback(() => {
    setState((prev) => ({
      ...prev,
      quests: prev.quests.filter((q) => !q.isStarterSample),
    }));
  }, []);

  const handleUpdateHero = useCallback((patch: Partial<HeroProfile>) => {
    setState((prev) => ({
      ...prev,
      hero: { ...prev.hero, ...patch },
    }));
  }, []);

  const handleUpdateNudgeSettings = useCallback((patch: Partial<NudgeSettings>) => {
    setState((prev) => ({
      ...prev,
      nudgeSettings: { ...prev.nudgeSettings, ...patch },
    }));
  }, []);

  const handleCompleteWindDown = useCallback(() => {
    const current = stateRef.current;
    const streaked = markDailyActionForStreak(current.hero);
    const { updatedHero } = applyXpGain(streaked, 15);
    const nextHero: HeroProfile = {
      ...updatedHero,
      windDownsCompleted: updatedHero.windDownsCompleted + 1,
    };
    nextHero.unlockedRelics = evaluateRelics(nextHero);
    setState({ ...current, hero: nextHero });
    playSoftChime(current.nudgeSettings.chimeStyle, 'quest');
  }, []);

  const handleSnoozeNudge = useCallback(() => {
    if (activeNudge?.questId) {
      const key = activeNudge.stepId
        ? `${activeNudge.questId}:${activeNudge.stepId}`
        : activeNudge.questId;
      snoozeCountsRef.current[key] = (snoozeCountsRef.current[key] ?? 0) + 1;
    }
    snoozeUntilRef.current = Date.now() + 15 * 60 * 1000;
    setActiveNudge(null);
  }, [activeNudge]);

  const hideChromeForZen = activeTab === 'focus' && focus.isZenMode;

  return (
    <div className="min-h-screen flex bg-cream text-ink">
      {/* Workspace Sidebar + Mobile Bottom Nav */}
      {!hideChromeForZen && (
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          hero={state.hero}
          dailyActiveCount={Math.min(dailyQuests.length, dailyCap)}
          dailyCap={dailyCap}
          bossActiveCount={activeBosses.length}
          totalActiveCount={activeQuests.length}
          focus={focus}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        {!hideChromeForZen && (
          <header className="sticky top-0 z-30 h-16 px-5 sm:px-8 bg-cream/95 backdrop-blur-xs border-b border-stone-border flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-umber whitespace-nowrap">Hearthquest</span>
                <span className="hidden sm:inline text-stone-strong" aria-hidden="true">/</span>
                <span className="font-semibold text-ink truncate">{VIEW_LABELS[activeTab]}</span>
              </div>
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
              hero={state.hero}
              dailyQuests={dailyQuests}
              dailyCap={dailyCap}
              activeBoss={activeBosses[0] ?? null}
              activeQuests={activeQuests}
              sideQuestsCount={sideQuestsCount}
              hasStarterSamples={hasStarterSamples}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onQuickCatch={handleQuickCatch}
              onOpenBrainDump={(autoVoice = false) => {
                setBrainDumpAutoVoice(autoVoice);
                setBrainDumpOpen(true);
              }}
              onOpenWindDown={() => setWindDownOpen(true)}
              onSetEnergy={(energy: EnergyLevel) =>
                handleUpdateHero({
                  currentEnergy: energy,
                  bareMinimumMode: energy === 'low' ? state.hero.bareMinimumMode : false,
                })
              }
              onToggleBareMinimum={() =>
                handleUpdateHero({ bareMinimumMode: !state.hero.bareMinimumMode })
              }
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onQuickSprint={handleQuickSprint}
              onAddStep={handleAddStep}
              onUpdateQuest={handleUpdateQuest}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onMoveStepToTop={handleMoveStepToTop}
              onStartFocus={(qId, sId) => handleStartFocus(qId, sId, undefined, true)}
              onChangeTier={handleChangeTier}
              onSwapIntoDaily={handleSwapIntoDaily}
              onDeleteQuest={handleDeleteQuest}
              onClearSamples={handleClearSamples}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'bosses' && (
            <BossBattlesView
              activeBosses={activeBosses}
              defeatedBosses={defeatedBosses}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onQuickSprint={handleQuickSprint}
              onAddStep={handleAddStep}
              onUpdateQuest={handleUpdateQuest}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onMoveStepToTop={handleMoveStepToTop}
              onChangeTier={handleChangeTier}
              onDeleteQuest={handleDeleteQuest}
              onStartFocus={(qId, sId) => handleStartFocus(qId, sId, undefined, true)}
              onCreateBoss={(title, notes, steps, meta) =>
                handleCreateQuest(title, notes, 'boss', steps, meta)
              }
            />
          )}

          {activeTab === 'quests' && (
            <QuestLogView
              quests={state.quests}
              dailyQuests={dailyQuests.slice(0, dailyCap)}
              dailyCap={dailyCap}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onQuickSprint={handleQuickSprint}
              onAddStep={handleAddStep}
              onUpdateQuest={handleUpdateQuest}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onMoveStepToTop={handleMoveStepToTop}
              onStartFocus={(qId, sId) => handleStartFocus(qId, sId, undefined, true)}
              onChangeTier={handleChangeTier}
              onSwapIntoDaily={handleSwapIntoDaily}
              onDeleteQuest={handleDeleteQuest}
              onReopenQuest={handleReopenQuest}
              onCreateQuest={handleCreateQuest}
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
              activeQuests={activeQuests}
              dopamineMenu={state.hero.dopamineMenu}
              sprintXpBonus={sprintXpBonus}
              chimeStyle={state.nudgeSettings.chimeStyle}
              halfwayChime={state.nudgeSettings.halfwayChime}
              ambientSound={state.nudgeSettings.ambientSound}
              ambientVolume={state.nudgeSettings.ambientVolume}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleRun={() =>
                setFocus((prev) => {
                  if (prev.isRunning) {
                    const rem = prev.endsAt
                      ? Math.max(0, Math.ceil((prev.endsAt - Date.now()) / 1000))
                      : prev.remainingSeconds;
                    return { ...prev, remainingSeconds: rem, endsAt: null, isRunning: false };
                  }
                  const nextRem = prev.remainingSeconds === 0 ? prev.durationSeconds : prev.remainingSeconds;
                  return {
                    ...prev,
                    remainingSeconds: nextRem,
                    endsAt: Date.now() + nextRem * 1000,
                    isRunning: true,
                    halfwayChimePlayed: prev.remainingSeconds === 0 ? false : prev.halfwayChimePlayed,
                  };
                })
              }
              onReset={() =>
                setFocus((prev) => ({
                  ...prev,
                  remainingSeconds: prev.durationSeconds,
                  endsAt: null,
                  elapsedFocusSeconds: 0,
                  isRunning: false,
                  halfwayChimePlayed: false,
                }))
              }
              onSetDurationMinutes={(minutes) =>
                setFocus((prev) => ({
                  ...prev,
                  mode: 'focus',
                  durationSeconds: minutes * 60,
                  remainingSeconds: minutes * 60,
                  endsAt: null,
                  elapsedFocusSeconds: 0,
                  isRunning: false,
                  halfwayChimePlayed: false,
                }))
              }
              onExtendMinutes={(minutes) =>
                setFocus((prev) => {
                  const addSecs = minutes * 60;
                  const nextRem = prev.remainingSeconds + addSecs;
                  return {
                    ...prev,
                    mode: 'focus',
                    durationSeconds: prev.durationSeconds + addSecs,
                    remainingSeconds: nextRem,
                    endsAt: Date.now() + nextRem * 1000,
                    isRunning: true,
                  };
                })
              }
              onStartBreak={(minutes, activity) =>
                setFocus((prev) => {
                  const secs = minutes * 60;
                  return {
                    ...prev,
                    mode: 'break',
                    activeBreakActivity: activity,
                    durationSeconds: secs,
                    remainingSeconds: secs,
                    endsAt: Date.now() + secs * 1000,
                    isRunning: true,
                    halfwayChimePlayed: true,
                  };
                })
              }
              onEndBreak={() =>
                setFocus((prev) => ({
                  ...prev,
                  mode: 'focus',
                  activeBreakActivity: undefined,
                  durationSeconds: 15 * 60,
                  remainingSeconds: 15 * 60,
                  endsAt: null,
                  isRunning: false,
                  halfwayChimePlayed: false,
                }))
              }
              onToggleZenMode={() =>
                setFocus((prev) => ({ ...prev, isZenMode: !prev.isZenMode }))
              }
              onSelectQuestStep={(qId, sId) =>
                setFocus((prev) => ({
                  ...prev,
                  activeQuestId: qId,
                  activeStepId: sId ?? null,
                }))
              }
              onCompleteCurrentStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onStuckRescue={handleStuckRescue}
              onQuickSprint={handleQuickSprint}
              onParkDistraction={handleParkDistraction}
              onToggleHalfwayChime={() =>
                handleUpdateNudgeSettings({ halfwayChime: !state.nudgeSettings.halfwayChime })
              }
              onChangeChimeStyle={(style) => handleUpdateNudgeSettings({ chimeStyle: style })}
              onChangeAmbientSound={(sound: AmbientSound) =>
                handleUpdateNudgeSettings({ ambientSound: sound })
              }
              onChangeAmbientVolume={(vol: number) => {
                setAmbientVolume(vol);
                handleUpdateNudgeSettings({ ambientVolume: vol });
              }}
            />
          )}

          {activeTab === 'hero' && (
            <HeroAndNudgesView
              hero={state.hero}
              nudgeSettings={state.nudgeSettings}
              fullState={state}
              onUpdateHero={handleUpdateHero}
              onUpdateNudgeSettings={handleUpdateNudgeSettings}
              onTriggerTestNudge={() => triggerGentleNudge('checkin', true)}
              onImportState={(imported) => setState(normalizeAppState(imported))}
              onResetAll={() => setState(createInitialState())}
            />
          )}
        </main>
      </div>

      {/* AI Brain Dump Modal */}
      <BrainDumpModal
        isOpen={brainDumpOpen}
        autoStartVoice={brainDumpAutoVoice}
        activeDailyCount={Math.min(dailyQuests.length, dailyCap)}
        dailyCap={dailyCap}
        onClose={() => {
          setBrainDumpOpen(false);
          setBrainDumpAutoVoice(false);
        }}
        onCommitQuests={handleCommitBrainDump}
      />

      {/* End-of-Day Campfire Wind-Down Modal */}
      <CampfireWindDownModal
        isOpen={windDownOpen}
        hero={state.hero}
        unfinishedDailyQuests={dailyQuests}
        onClose={() => setWindDownOpen(false)}
        onParkToSide={(questId) => handleChangeTier(questId, 'side')}
        onCompleteWindDown={handleCompleteWindDown}
      />

      {/* Gentle Nudge, Undo & Level-Up Toast */}
      <NudgeToast
        nudge={activeNudge}
        onDismiss={() => setActiveNudge(null)}
        onSnooze={handleSnoozeNudge}
        onFocusNow={(qId, sId) => handleStartFocus(qId, sId, 5, true)}
        onShrinkStep={handleShrinkStep}
        onSwapToSide={(qId) => handleChangeTier(qId, 'side')}
        onUndo={handleUndo}
      />
    </div>
  );
}
