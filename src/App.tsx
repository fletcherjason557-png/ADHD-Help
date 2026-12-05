import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Sparkles } from 'lucide-react';
import type {
  ActiveNudge,
  AppState,
  BrainDumpDraftQuest,
  FocusState,
  HeroProfile,
  NudgeSettings,
  Quest,
  QuestTier,
  ViewTab,
} from './types';
import {
  applyXpGain,
  calculateBossHp,
  createInitialState,
  evaluateRelics,
  loadPersistedState,
  makeId,
  savePersistedState,
} from './lib/rpg';
import { playSoftChime, sendBrowserNotification } from './lib/audio';
import { Sidebar } from './components/Sidebar';
import { TodayView } from './components/TodayView';
import { BossBattlesView } from './components/BossBattlesView';
import { QuestLogView } from './components/QuestLogView';
import { FocusSanctuaryView } from './components/FocusSanctuaryView';
import { HeroAndNudgesView } from './components/HeroAndNudgesView';
import { BrainDumpModal } from './components/BrainDumpModal';
import { NudgeToast } from './components/NudgeToast';

const VIEW_LABELS: Record<ViewTab, string> = {
  today: 'Today',
  bosses: 'Boss Battles',
  quests: 'Quest Log',
  focus: 'Focus Timer',
  hero: 'Hero & Nudges',
};

export default function App() {
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const [activeTab, setActiveTab] = useState<ViewTab>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [activeNudge, setActiveNudge] = useState<ActiveNudge | null>(null);
  const [shrinkingStepId, setShrinkingStepId] = useState<string | null>(null);
  const [shrinkError, setShrinkError] = useState<string | null>(null);

  const [focus, setFocus] = useState<FocusState>({
    activeQuestId: null,
    activeStepId: null,
    durationSeconds: 15 * 60,
    remainingSeconds: 15 * 60,
    isRunning: false,
    halfwayChimePlayed: false,
  });

  const lastInteractionRef = useRef<number>(Date.now());
  const snoozeUntilRef = useRef<number>(0);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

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
      if (isEditing || brainDumpOpen) return;
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setBrainDumpOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [brainDumpOpen]);

  const activeQuests = useMemo(
    () => state.quests.filter((q) => q.status === 'active'),
    [state.quests]
  );

  const dailyQuests = useMemo(
    () => activeQuests.filter((q) => q.tier === 'daily').slice(0, 3),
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

  const touchActivity = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  const triggerGentleNudge = useCallback(
    (forceKind?: 'checkin' | 'idle') => {
      const targetQuest = dailyQuests[0] ?? activeBosses[0] ?? activeQuests[0];
      const nextStep = targetQuest?.microSteps.find((s) => !s.done);

      const title =
        forceKind === 'idle'
          ? 'Gentle check-in on your priority'
          : 'Still with us? One tiny step counts';

      const message = targetQuest
        ? nextStep
          ? `Your next tiny step on "${targetQuest.title}" is: ${nextStep.label} (${nextStep.minutes}m). Want to try a 5-minute start?`
          : `Take a calm glance at "${targetQuest.title}"—or swap it if your energy shifted.`
        : 'Your board is quiet right now. Run a quick Brain Dump whenever a new thought pops up.';

      playSoftChime(state.nudgeSettings.chimeStyle, 'nudge');
      if (state.nudgeSettings.browserNotificationsEnabled) {
        sendBrowserNotification('Hearthquest · Gentle Nudge', message);
      }

      setActiveNudge({
        id: makeId('nudge'),
        kind: forceKind ?? 'checkin',
        title,
        message,
        questId: targetQuest?.id,
        stepId: nextStep?.id,
        createdAt: Date.now(),
      });
    },
    [activeBosses, activeQuests, dailyQuests, state.nudgeSettings]
  );

  // Background Smart Nudge Scheduler (never fires on first arrival; respects snooze & user activity)
  useEffect(() => {
    if (!state.nudgeSettings.enabled) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (focus.isRunning || brainDumpOpen || now < snoozeUntilRef.current) return;

      const checkInMs = state.nudgeSettings.checkInIntervalMinutes * 60 * 1000;
      const idleMs = state.nudgeSettings.idleTaskMinutes * 60 * 1000;
      const sinceInteraction = now - lastInteractionRef.current;

      if (sinceInteraction >= checkInMs) {
        lastInteractionRef.current = now;
        const hasIdlePriority = dailyQuests.some(
          (q) => now - new Date(q.lastTouchedAt).getTime() >= idleMs
        );
        triggerGentleNudge(hasIdlePriority ? 'idle' : 'checkin');
      }
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [
    brainDumpOpen,
    dailyQuests,
    focus.isRunning,
    state.nudgeSettings.checkInIntervalMinutes,
    state.nudgeSettings.enabled,
    state.nudgeSettings.idleTaskMinutes,
    triggerGentleNudge,
  ]);

  // Visual Focus Countdown Ticker
  useEffect(() => {
    if (!focus.isRunning) return;

    const interval = window.setInterval(() => {
      setFocus((prev) => {
        if (!prev.isRunning) return prev;
        if (prev.remainingSeconds <= 1) {
          return {
            ...prev,
            remainingSeconds: 0,
            isRunning: false,
          };
        }

        const nextRemaining = prev.remainingSeconds - 1;
        const halfPoint = Math.floor(prev.durationSeconds / 2);
        const shouldHalfChime =
          state.nudgeSettings.halfwayChime &&
          !prev.halfwayChimePlayed &&
          prev.durationSeconds >= 120 &&
          nextRemaining <= halfPoint;

        if (shouldHalfChime) {
          playSoftChime(state.nudgeSettings.chimeStyle, 'halfway');
        }

        return {
          ...prev,
          remainingSeconds: nextRemaining,
          halfwayChimePlayed: prev.halfwayChimePlayed || shouldHalfChime,
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [focus.isRunning, state.nudgeSettings.chimeStyle, state.nudgeSettings.halfwayChime]);

  // Detect Focus Sprint completion & award +25 XP Focus Bonus
  const prevRemainingRef = useRef<number>(focus.remainingSeconds);
  useEffect(() => {
    if (prevRemainingRef.current > 0 && focus.remainingSeconds === 0) {
      const completedMins = Math.max(1, Math.round(focus.durationSeconds / 60));
      playSoftChime(state.nudgeSettings.chimeStyle, 'timerDone');
      if (state.nudgeSettings.browserNotificationsEnabled) {
        sendBrowserNotification(
          'Hearthquest · Focus Sprint Complete',
          `You focused for ${completedMins} minutes and earned +25 XP.`
        );
      }

      setState((prev) => {
        const { updatedHero, leveledUp, newLevel } = applyXpGain(prev.hero, 25);
        const heroWithStats: HeroProfile = {
          ...updatedHero,
          focusMinutesToday: updatedHero.focusMinutesToday + completedMins,
          focusSprintsCompleted: updatedHero.focusSprintsCompleted + 1,
        };
        heroWithStats.unlockedRelics = evaluateRelics(heroWithStats);

        setActiveNudge({
          id: makeId('celebrate'),
          kind: leveledUp ? 'levelup' : 'celebration',
          title: leveledUp
            ? `Level ${newLevel} Reached!`
            : `Focus Sprint Complete (+25 XP)`,
          message: leveledUp
            ? `Your ${completedMins}-minute sprint pushed you to Level ${newLevel}. Take a breath and enjoy the win.`
            : `Great steady work for ${completedMins} minutes. Check off your step or take a short stretch.`,
          createdAt: Date.now(),
        });

        return { ...prev, hero: heroWithStats };
      });
    }
    prevRemainingRef.current = focus.remainingSeconds;
  }, [
    focus.durationSeconds,
    focus.remainingSeconds,
    state.nudgeSettings.browserNotificationsEnabled,
    state.nudgeSettings.chimeStyle,
  ]);

  const handleToggleStep = useCallback(
    (questId: string, stepId: string) => {
      touchActivity();
      setShrinkError(null);

      setState((prev) => {
        const nowIso = new Date().toISOString();
        let xpDelta = 0;
        let completedQuest: Quest | null = null;
        let stepNowDone = false;

        const updatedQuests = prev.quests.map((q) => {
          if (q.id !== questId) return q;

          const newSteps = q.microSteps.map((s) => {
            if (s.id !== stepId) return s;
            stepNowDone = !s.done;
            return { ...s, done: !s.done };
          });

          const allDone = newSteps.length > 0 && newSteps.every((s) => s.done);
          const wasCompleted = q.status === 'completed';

          const nextStatus: Quest['status'] = allDone ? 'completed' : 'active';
          const updatedQuest: Quest = {
            ...q,
            microSteps: newSteps,
            status: nextStatus,
            lastTouchedAt: nowIso,
            completedAt: allDone ? nowIso : undefined,
          };

          const hp = calculateBossHp(updatedQuest);
          updatedQuest.bossCurrentHp = hp.currentHp;

          if (stepNowDone) {
            xpDelta += 15;
          } else {
            xpDelta -= 15;
          }

          if (allDone && !wasCompleted) {
            xpDelta += q.xpReward;
            completedQuest = updatedQuest;
          }

          return updatedQuest;
        });

        const { updatedHero, leveledUp, newLevel } = applyXpGain(prev.hero, xpDelta);
        const nextHero: HeroProfile = {
          ...updatedHero,
          questsCompleted: updatedHero.questsCompleted + (completedQuest ? 1 : 0),
          bossesDefeated:
            updatedHero.bossesDefeated + (completedQuest && (completedQuest as Quest).tier === 'boss' ? 1 : 0),
        };
        nextHero.unlockedRelics = evaluateRelics(nextHero);

        if (leveledUp) {
          playSoftChime(prev.nudgeSettings.chimeStyle, 'levelup');
          setActiveNudge({
            id: makeId('lvl'),
            kind: 'levelup',
            title: `Level ${newLevel} Reached!`,
            message: `Steady momentum pays off. Check your Campfire to see your updated title and relics.`,
            createdAt: Date.now(),
          });
        } else if (completedQuest) {
          playSoftChime(prev.nudgeSettings.chimeStyle, 'quest');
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
          });
        } else if (stepNowDone) {
          playSoftChime(prev.nudgeSettings.chimeStyle, 'step');
        }

        return {
          ...prev,
          hero: nextHero,
          quests: updatedQuests,
        };
      });
    },
    [touchActivity]
  );

  const handleShrinkStep = useCallback(
    async (questId: string, stepId: string) => {
      touchActivity();
      const targetQuest = state.quests.find((q) => q.id === questId);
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
          setShrinkError(data?.error || 'Could not shrink that step right now.');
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
          setShrinkError('AI did not return smaller steps. Try editing the step manually.');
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
        setShrinkError('Network error while contacting AI step helper.');
      } finally {
        setShrinkingStepId(null);
      }
    },
    [state.quests, touchActivity]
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
            microSteps: [
              ...q.microSteps,
              { id: makeId('step'), label, minutes, done: false },
            ],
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

  const handleStartFocus = useCallback(
    (questId?: string, stepId?: string, presetMinutes?: number) => {
      touchActivity();
      const targetQuest = questId
        ? state.quests.find((q) => q.id === questId)
        : dailyQuests[0] ?? activeBosses[0] ?? activeQuests[0];
      const targetStep =
        targetQuest?.microSteps.find((s) => s.id === stepId && !s.done) ??
        targetQuest?.microSteps.find((s) => !s.done);

      const mins = presetMinutes ?? (targetStep ? Math.max(5, Math.min(25, targetStep.minutes)) : 15);
      const roundedPreset = mins <= 7 ? 5 : mins <= 18 ? 15 : 25;

      setFocus({
        activeQuestId: targetQuest?.id ?? null,
        activeStepId: targetStep?.id ?? null,
        durationSeconds: roundedPreset * 60,
        remainingSeconds: roundedPreset * 60,
        isRunning: presetMinutes !== undefined,
        halfwayChimePlayed: false,
      });
      setActiveTab('focus');
    },
    [activeBosses, activeQuests, dailyQuests, state.quests, touchActivity]
  );

  const handleQuickCatch = useCallback(
    (title: string) => {
      touchActivity();
      const nowIso = new Date().toISOString();
      const tier: QuestTier = dailyQuests.length < 3 ? 'daily' : 'side';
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
      playSoftChime(state.nudgeSettings.chimeStyle, 'step');
    },
    [dailyQuests.length, state.nudgeSettings.chimeStyle, touchActivity]
  );

  const handleCommitBrainDump = useCallback(
    (drafts: BrainDumpDraftQuest[]) => {
      touchActivity();
      const nowIso = new Date().toISOString();

      setState((prev) => {
        let currentDailyCount = prev.quests.filter(
          (q) => q.status === 'active' && q.tier === 'daily'
        ).length;

        const created: Quest[] = drafts.map((d) => {
          let assignedTier: QuestTier = d.tier;
          if (assignedTier === 'daily') {
            if (currentDailyCount >= 3) {
              assignedTier = 'side';
            } else {
              currentDailyCount += 1;
            }
          }

          return {
            id: makeId('quest'),
            title: d.title.trim(),
            notes: d.notes.trim(),
            tier: assignedTier,
            status: 'active',
            estimatedMinutes: d.estimatedMinutes,
            xpReward: d.xpReward,
            bossMaxHp: 100,
            bossCurrentHp: 100,
            createdAt: nowIso,
            lastTouchedAt: nowIso,
            microSteps: d.microSteps.map((s) => ({
              id: makeId('step'),
              label: s.label,
              minutes: s.minutes,
              done: false,
            })),
          };
        });

        const nextHero: HeroProfile = {
          ...prev.hero,
          brainDumpsUsed: prev.hero.brainDumpsUsed + 1,
        };
        nextHero.unlockedRelics = evaluateRelics(nextHero);

        return {
          ...prev,
          hero: nextHero,
          quests: [...created, ...prev.quests],
        };
      });

      playSoftChime(state.nudgeSettings.chimeStyle, 'quest');
      setActiveTab('today');
    },
    [state.nudgeSettings.chimeStyle, touchActivity]
  );

  const handleCreateQuest = useCallback(
    (title: string, notes: string, requestedTier: QuestTier, stepLabels: string[]) => {
      touchActivity();
      const nowIso = new Date().toISOString();

      setState((prev) => {
        const currentDailyCount = prev.quests.filter(
          (q) => q.status === 'active' && q.tier === 'daily'
        ).length;
        const tier: QuestTier =
          requestedTier === 'daily' && currentDailyCount >= 3 ? 'side' : requestedTier;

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

  const handleChangeTier = useCallback(
    (questId: string, newTier: QuestTier) => {
      touchActivity();
      setState((prev) => {
        const currentDaily = prev.quests.filter(
          (q) => q.status === 'active' && q.tier === 'daily' && q.id !== questId
        ).length;
        if (newTier === 'daily' && currentDaily >= 3) {
          return prev;
        }
        return {
          ...prev,
          quests: prev.quests.map((q) => {
            if (q.id !== questId) return q;
            const updated: Quest = {
              ...q,
              tier: newTier,
              xpReward: newTier === 'boss' ? Math.max(q.xpReward, 220) : newTier === 'daily' ? Math.max(q.xpReward, 100) : q.xpReward,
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

  const handleDeleteQuest = useCallback((questId: string) => {
    setState((prev) => ({
      ...prev,
      quests: prev.quests.filter((q) => q.id !== questId),
    }));
  }, []);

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

  const handleSnoozeNudge = useCallback(() => {
    snoozeUntilRef.current = Date.now() + 15 * 60 * 1000;
    setActiveNudge(null);
  }, []);

  return (
    <div className="min-h-screen flex bg-cream text-ink">
      {/* Workspace Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hero={state.hero}
        dailyActiveCount={dailyQuests.length}
        bossActiveCount={activeBosses.length}
        totalActiveCount={activeQuests.length}
        focus={focus}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar (Contextual Breadcrumb + 1 Primary Action) */}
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
            onClick={() => setBrainDumpOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Brain Dump</span>
          </button>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 w-full max-w-[1060px] mx-auto px-5 sm:px-8 py-6 sm:py-8">
          {activeTab === 'today' && (
            <TodayView
              hero={state.hero}
              dailyQuests={dailyQuests}
              activeBoss={activeBosses[0] ?? null}
              sideQuestsCount={sideQuestsCount}
              hasStarterSamples={hasStarterSamples}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onQuickCatch={handleQuickCatch}
              onOpenBrainDump={() => setBrainDumpOpen(true)}
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onAddStep={handleAddStep}
              onStartFocus={(qId, sId) => handleStartFocus(qId, sId)}
              onChangeTier={handleChangeTier}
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
              onStartFocus={(qId, sId) => handleStartFocus(qId, sId)}
              onCreateBoss={(title, notes, steps) =>
                handleCreateQuest(title, notes, 'boss', steps)
              }
            />
          )}

          {activeTab === 'quests' && (
            <QuestLogView
              quests={state.quests}
              dailyCount={dailyQuests.length}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={handleToggleStep}
              onShrinkStep={handleShrinkStep}
              onAddStep={handleAddStep}
              onStartFocus={(qId, sId) => handleStartFocus(qId, sId)}
              onChangeTier={handleChangeTier}
              onDeleteQuest={handleDeleteQuest}
              onReopenQuest={handleReopenQuest}
              onCreateQuest={handleCreateQuest}
              onOpenBrainDump={() => setBrainDumpOpen(true)}
            />
          )}

          {activeTab === 'focus' && (
            <FocusSanctuaryView
              focus={focus}
              activeQuests={activeQuests}
              chimeStyle={state.nudgeSettings.chimeStyle}
              halfwayChime={state.nudgeSettings.halfwayChime}
              onToggleRun={() =>
                setFocus((prev) => ({
                  ...prev,
                  remainingSeconds:
                    prev.remainingSeconds === 0 ? prev.durationSeconds : prev.remainingSeconds,
                  isRunning: !prev.isRunning,
                }))
              }
              onReset={() =>
                setFocus((prev) => ({
                  ...prev,
                  remainingSeconds: prev.durationSeconds,
                  isRunning: false,
                  halfwayChimePlayed: false,
                }))
              }
              onSetDurationMinutes={(minutes) =>
                setFocus((prev) => ({
                  ...prev,
                  durationSeconds: minutes * 60,
                  remainingSeconds: minutes * 60,
                  isRunning: false,
                  halfwayChimePlayed: false,
                }))
              }
              onSelectQuestStep={(qId, sId) =>
                setFocus((prev) => ({
                  ...prev,
                  activeQuestId: qId,
                  activeStepId: sId ?? null,
                }))
              }
              onCompleteCurrentStep={handleToggleStep}
              onToggleHalfwayChime={() =>
                handleUpdateNudgeSettings({ halfwayChime: !state.nudgeSettings.halfwayChime })
              }
              onChangeChimeStyle={(style) => handleUpdateNudgeSettings({ chimeStyle: style })}
            />
          )}

          {activeTab === 'hero' && (
            <HeroAndNudgesView
              hero={state.hero}
              nudgeSettings={state.nudgeSettings}
              fullState={state}
              onUpdateHero={handleUpdateHero}
              onUpdateNudgeSettings={handleUpdateNudgeSettings}
              onTriggerTestNudge={() => triggerGentleNudge('checkin')}
              onImportState={(imported) => setState(imported)}
              onResetAll={() => setState(createInitialState())}
            />
          )}
        </main>
      </div>

      {/* AI Brain Dump Modal */}
      <BrainDumpModal
        isOpen={brainDumpOpen}
        activeDailyCount={dailyQuests.length}
        onClose={() => setBrainDumpOpen(false)}
        onCommitQuests={handleCommitBrainDump}
      />

      {/* Gentle Nudge & Level-Up Toast */}
      <NudgeToast
        nudge={activeNudge}
        onDismiss={() => setActiveNudge(null)}
        onSnooze={handleSnoozeNudge}
        onFocusNow={(qId, sId) => handleStartFocus(qId, sId, 5)}
        onShrinkStep={handleShrinkStep}
      />
    </div>
  );
}
