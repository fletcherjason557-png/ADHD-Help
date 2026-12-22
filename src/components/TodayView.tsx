import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BatteryLow,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  Flame,
  FolderKanban,
  Mic,
  Moon,
  Plus,
  SkipForward,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';
import type {
  EnergyLevel,
  ShrinkErrorState,
  StuckReason,
  Task,
  TaskCategory,
  TimeBlock,
  UserProfile,
  ViewTab,
} from '../types';
import {
  getCurrentTimeBlock,
  getRemainingMinutesForTask,
  getTimeBlockRank,
  getTodayDateString,
} from '../lib/store';
import { formatDueBadge, getDeadlineUrgencyScore } from '../lib/dates';
import { useMinuteNow } from '../lib/useMinuteNow';
import { ProjectPanel } from './ProjectPanel';
import { TaskCard } from './TaskCard';
import { StuckRescuePopover } from './StuckRescuePopover';

interface TodayViewProps {
  profile: UserProfile;
  dailyTasks: Task[];
  dailyCap: number;
  activeProject: Task | null;
  totalActiveProjects: number;
  activeTasks: Task[];
  laterTasksCount: number;
  hasStarterSamples: boolean;
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
  onQuickCatch: (title: string) => TaskCategory;
  onLoadSampleTasks: () => void;
  onOpenBrainDump: (autoVoice?: boolean) => void;
  onOpenWindDown: () => void;
  onSetEnergy: (energy: EnergyLevel) => void;
  onToggleBareMinimum: () => void;
  onToggleOneThingMode: () => void;
  onToggleStep: (taskId: string, stepId: string) => void;
  onShrinkStep: (taskId: string, stepId: string) => void;
  onStuckRescue: (taskId: string, stepId: string, reason: StuckReason) => void;
  onApplyLocalShrink: (taskId: string, stepId: string, reason?: StuckReason) => void;
  onQuickSprint: (taskId: string, stepId: string, minutes: number, modeLabel?: string) => void;
  onAddStep: (taskId: string, label: string, minutes: number) => void;
  onUpdateTask: (
    taskId: string,
    patch: Partial<Pick<Task, 'title' | 'notes' | 'dueLabel' | 'dueAt' | 'recurrence' | 'energyLevel' | 'timeBlock'>>
  ) => void;
  onUpdateStep: (taskId: string, stepId: string, label: string, minutes: number) => void;
  onDeleteStep: (taskId: string, stepId: string) => void;
  onMoveStep: (taskId: string, stepId: string, direction: 'up' | 'down' | 'top') => void;
  onStartFocus: (taskId: string, stepId?: string) => void;
  onChangeCategory: (taskId: string, newCategory: TaskCategory) => void;
  onSwapIntoDaily: (promoteId: string, demoteDailyId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onClearSamples: () => void;
  onNavigate: (tab: ViewTab) => void;
}

const ENERGY_OPTIONS: { id: EnergyLevel; label: string; hint: string; icon: typeof Sun }[] = [
  { id: 'low', label: 'Low Fog', hint: 'Tiny 2–5m steps', icon: BatteryLow },
  { id: 'steady', label: 'Steady', hint: 'Balanced pace', icon: Sun },
  { id: 'high', label: 'High Focus', hint: 'Projects & deep work', icon: Flame },
];

export function TodayView({
  profile,
  dailyTasks,
  dailyCap,
  activeProject,
  totalActiveProjects,
  activeTasks,
  laterTasksCount,
  hasStarterSamples,
  shrinkingStepId,
  shrinkError,
  onQuickCatch,
  onLoadSampleTasks,
  onOpenBrainDump,
  onOpenWindDown,
  onSetEnergy,
  onToggleBareMinimum,
  onToggleOneThingMode,
  onToggleStep,
  onShrinkStep,
  onStuckRescue,
  onApplyLocalShrink,
  onQuickSprint,
  onAddStep,
  onUpdateTask,
  onUpdateStep,
  onDeleteStep,
  onMoveStep,
  onStartFocus,
  onChangeCategory,
  onSwapIntoDaily,
  onDeleteTask,
  onClearSamples,
  onNavigate,
}: TodayViewProps) {
  const [quickThought, setQuickThought] = useState('');
  const [welcomeThought, setWelcomeThought] = useState('');
  const [quickSavedNotice, setQuickSavedNotice] = useState<{ title: string; category: TaskCategory } | null>(null);
  const [oneThingSkipIndex, setOneThingSkipIndex] = useState(0);
  const [doneTodayExpanded, setDoneTodayExpanded] = useState(false);
  const [windDownBannerDismissed, setWindDownBannerDismissed] = useState(false);

  const nowMs = useMinuteNow();
  const oneThingMode = profile.oneThingMode;
  const currentTimeBlock = getCurrentTimeBlock();
  const todayStr = getTodayDateString();
  const isEveningHour = new Date(nowMs).getHours() >= 18;
  const showEveningBanner =
    isEveningHour &&
    !windDownBannerDismissed &&
    profile.lastWindDownDate !== todayStr &&
    (profile.todayLog.length > 0 || dailyTasks.length > 0);

  const showFirstRunWelcome =
    !profile.hasSeenWelcome && activeTasks.length === 0 && profile.todayLog.length === 0;

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickThought.trim();
    if (!cleaned) return;
    const assignedCategory = onQuickCatch(cleaned);
    setQuickThought('');
    setQuickSavedNotice({ title: cleaned, category: assignedCategory });
  };

  const handleWelcomeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = welcomeThought.trim();
    if (!cleaned) return;
    onQuickCatch(cleaned);
    setWelcomeThought('');
  };

  // Sort daily priorities by deadline urgency first, then energy / time-of-day relevance
  const visibleDailyTasks = useMemo(() => {
    const capped = dailyTasks.slice(0, dailyCap);
    return [...capped].sort((a, b) => {
      const urgA = getDeadlineUrgencyScore(a, nowMs);
      const urgB = getDeadlineUrgencyScore(b, nowMs);
      if (urgA !== urgB && (urgA <= 1 || urgB <= 1)) {
        return urgA - urgB;
      }
      if (profile.currentEnergy === 'low') {
        const aLow = a.energyLevel === 'low' ? 0 : 1;
        const bLow = b.energyLevel === 'low' ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
      }
      return getTimeBlockRank(a.timeBlock, currentTimeBlock) - getTimeBlockRank(b.timeBlock, currentTimeBlock);
    });
  }, [dailyTasks, dailyCap, profile.currentEnergy, currentTimeBlock, nowMs]);

  // Daily Time Budget (macro-time visibility)
  const plannedMinutesToday = useMemo(() => {
    const dailyMins = visibleDailyTasks.reduce((sum, t) => sum + getRemainingMinutesForTask(t), 0);
    const nextProjectStepMins = activeProject?.microSteps.find((s) => !s.done)?.minutes ?? 0;
    return dailyMins + nextProjectStepMins;
  }, [visibleDailyTasks, activeProject]);

  const formattedBudget =
    plannedMinutesToday >= 60
      ? `~${Math.floor(plannedMinutesToday / 60)}h ${plannedMinutesToday % 60}m`
      : `~${plannedMinutesToday} min`;

  const oneThingCandidates = useMemo(() => {
    const list: { task: Task; step: Task['microSteps'][number] }[] = [];
    const orderedTasks = [
      ...visibleDailyTasks,
      ...(activeProject ? [activeProject] : []),
      ...activeTasks.filter((t) => t.category === 'later'),
    ];
    const seen = new Set<string>();
    for (const t of orderedTasks) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      const next = t.microSteps.find((s) => !s.done);
      if (next) list.push({ task: t, step: next });
    }
    if (profile.currentEnergy === 'low') {
      list.sort((a, b) => {
        const aLow = a.task.energyLevel === 'low' || a.step.minutes <= 4 ? 0 : 1;
        const bLow = b.task.energyLevel === 'low' || b.step.minutes <= 4 ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.step.minutes - b.step.minutes;
      });
    }
    return list;
  }, [activeProject, activeTasks, visibleDailyTasks, profile.currentEnergy]);

  const currentOneThing =
    oneThingCandidates.length > 0
      ? oneThingCandidates[oneThingSkipIndex % oneThingCandidates.length]
      : null;

  const openDailySlots = Math.max(0, dailyCap - visibleDailyTasks.length);
  const lowFogStarter = useMemo(() => {
    if (profile.currentEnergy !== 'low') return null;
    return oneThingCandidates.find((c) => c.step.minutes <= 5) ?? oneThingCandidates[0] ?? null;
  }, [profile.currentEnergy, oneThingCandidates]);

  // Clean First-Run Welcome Screen (zero fake clutter!)
  if (showFirstRunWelcome) {
    return (
      <div className="max-w-xl mx-auto py-8 sm:py-14 space-y-6">
        <div className="space-y-2 text-center">
          <p className="text-xs font-medium text-umber">{dateLabel}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight">
            Welcome to Hearth
          </h1>
          <p className="text-sm text-umber max-w-md mx-auto leading-relaxed">
            A calm space built for ADHD brains—no clutter, no streaks, just one small step at a time.
          </p>
        </div>

        <section className="bg-paper border border-stone-strong rounded-2xl p-6 sm:p-8 space-y-5">
          <form onSubmit={handleWelcomeSubmit} className="space-y-3">
            <label htmlFor="welcome-first-task" className="block font-display text-lg font-semibold text-ink">
              What’s the #1 thing weighing on your mind right now?
            </label>
            <input
              id="welcome-first-task"
              type="text"
              autoFocus
              value={welcomeThought}
              onChange={(e) => setWelcomeThought(e.target.value)}
              placeholder="e.g., Reply to Alex's email, start laundry, finish slides..."
              className="w-full px-4 py-3 text-sm bg-cream border border-stone-border rounded-xl text-ink placeholder:text-umber/65"
            />
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={!welcomeThought.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold bg-sage text-white hover:bg-sage-dark disabled:opacity-45 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add First Priority</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenBrainDump(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-sage-soft text-sage-dark hover:bg-sage/15 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Brain Dump Multiple</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenBrainDump(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-clay-soft text-clay-dark hover:bg-clay hover:text-white transition-colors"
              >
                <Mic className="w-4 h-4" />
                <span>Speak It</span>
              </button>
            </div>
          </form>

          <div className="pt-4 border-t border-stone-border/70 flex flex-wrap items-center justify-between gap-2 text-xs text-umber">
            <span>Prefer to explore with example tasks first?</span>
            <button
              type="button"
              onClick={onLoadSampleTasks}
              className="font-semibold text-ink hover:text-sage underline underline-offset-2"
            >
              Load example tasks
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Calm Header & Inline Today Summary + Daily Time Budget */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-stone-border">
        <div>
          <p className="text-xs font-medium text-umber">{dateLabel}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight mt-1">
            One small step at a time, {profile.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-xs text-umber tabular-nums">
            <span>
              Priorities{' '}
              <strong className="font-mono text-ink font-semibold">
                {visibleDailyTasks.length}/{dailyCap}
              </strong>
            </span>
            {plannedMinutesToday > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-sage" />
                  <strong className="font-mono text-ink font-semibold">{formattedBudget}</strong> planned
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              Focus{' '}
              <strong className="font-mono text-sage font-semibold">{profile.focusMinutesToday}m</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
          <button
            type="button"
            onClick={onToggleOneThingMode}
            aria-pressed={oneThingMode}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
              oneThingMode
                ? 'bg-sage text-white border-sage'
                : 'bg-paper border-stone-strong text-ink hover:bg-linen'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{oneThingMode ? 'Exit One Thing' : 'One Thing Mode'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenWindDown}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-paper border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap"
          >
            <Moon className="w-3.5 h-3.5 text-sage" />
            <span>Wind-Down</span>
          </button>

          {hasStarterSamples && (
            <button
              type="button"
              onClick={onClearSamples}
              className="text-xs font-medium text-umber hover:text-ink underline underline-offset-2 whitespace-nowrap px-1"
            >
              Clear samples
            </button>
          )}
        </div>
      </div>

      {/* Automatic Evening Wind-Down Banner (after 6 PM, removes prospective-memory trap) */}
      {showEveningBanner && (
        <div className="bg-ochre-soft/75 border border-ochre/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-ink">
            <Moon className="w-4 h-4 text-ochre shrink-0" />
            <span>
              <strong>Evening check-in:</strong> Ready for a 60-second Wind-Down to see what you finished and clear tomorrow’s runway?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={onOpenWindDown}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 whitespace-nowrap"
            >
              Start Wind-Down
            </button>
            <button
              type="button"
              onClick={() => setWindDownBannerDismissed(true)}
              className="px-2 py-1.5 text-xs text-umber hover:text-ink"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Energy Check-In Strip */}
      <section
        aria-label="Current brain energy check-in"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-paper border border-stone-border rounded-xl px-4 py-3"
      >
        <div className="flex items-center gap-2 text-xs text-umber">
          <Compass className="w-4 h-4 text-sage shrink-0" />
          <span className="font-medium text-ink">Energy right now</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ENERGY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = profile.currentEnergy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetEnergy(opt.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sage-soft text-sage-dark border border-sage/40 font-semibold'
                    : 'bg-cream text-umber border border-stone-border hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}

          {profile.currentEnergy === 'low' && (
            <button
              type="button"
              onClick={onToggleBareMinimum}
              aria-pressed={profile.bareMinimumMode}
              className={`ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                profile.bareMinimumMode
                  ? 'bg-ochre-soft border-ochre/40 text-ochre font-semibold'
                  : 'border-stone-border text-umber hover:text-ink'
              }`}
            >
              <span>{profile.bareMinimumMode ? '1-Priority Day: On' : 'Switch to 1 Priority'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Low Fog Gentle Recommendation Banner */}
      {profile.currentEnergy === 'low' && !oneThingMode && lowFogStarter && (
        <div className="bg-sage-soft/75 border border-sage/25 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-sage-dark leading-relaxed">
            <strong className="font-semibold">Easiest starting step:</strong>{' '}
            <span>
              “{lowFogStarter.step.label}” ({lowFogStarter.step.minutes}m)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onQuickSprint(lowFogStarter.task.id, lowFogStarter.step.id, 5)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap self-start sm:self-center shrink-0"
          >
            <Timer className="w-3.5 h-3.5" />
            <span>5-Min Start</span>
          </button>
        </div>
      )}

      {/* ONE THING MODE — Minimal Single-Step View (persists across tabs!) */}
      {oneThingMode ? (
        <section
          aria-label="One Thing Mode"
          className="bg-paper border border-stone-strong rounded-2xl p-6 sm:p-10 text-center space-y-6 max-w-2xl mx-auto"
        >
          {currentOneThing ? (
            <>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-sage">
                  Only worry about this one step
                </p>
                <p className="text-xs text-umber">
                  From: <strong className="text-ink font-medium">{currentOneThing.task.title}</strong>
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-snug pt-2">
                  {currentOneThing.step.label}
                </h2>
                {currentOneThing.task.resumeNote && (
                  <p className="text-xs text-sage-dark bg-sage-soft/60 inline-block px-3 py-1 rounded-md">
                    Left off: {currentOneThing.task.resumeNote}
                  </p>
                )}
                <p className="text-sm font-mono tabular-nums text-umber">
                  Estimated {currentOneThing.step.minutes} min
                </p>
                {(() => {
                  const due = formatDueBadge(currentOneThing.task.dueAt, currentOneThing.task.dueLabel, nowMs);
                  if (!due) return null;
                  return (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        due.urgency === 'overdue'
                          ? 'bg-clay text-white'
                          : due.urgency === 'soon'
                          ? 'bg-ochre-soft text-ochre border border-ochre/30'
                          : 'bg-sage-soft text-sage-dark'
                      }`}
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      {due.text}
                    </span>
                  );
                })()}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onQuickSprint(
                      currentOneThing.task.id,
                      currentOneThing.step.id,
                      Math.min(15, Math.max(5, currentOneThing.step.minutes))
                    )
                  }
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors"
                >
                  <Timer className="w-4 h-4" />
                  <span>Start Focus Timer</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleStep(currentOneThing.task.id, currentOneThing.step.id)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-ink text-paper hover:bg-ink/90 transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Mark Done</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-stone-border/70">
                <StuckRescuePopover
                  taskId={currentOneThing.task.id}
                  stepId={currentOneThing.step.id}
                  isBusy={shrinkingStepId !== null}
                  accent="sage"
                  onShrinkStep={onShrinkStep}
                  onStuckRescue={onStuckRescue}
                  onQuickSprint={onQuickSprint}
                />

                {oneThingCandidates.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOneThingSkipIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-umber hover:text-ink hover:bg-linen transition-colors"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Show different step</span>
                  </button>
                )}
              </div>

              {shrinkError && shrinkError.taskId === currentOneThing.task.id && (
                <div
                  className="inline-flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-lg bg-clay-soft/50 border border-clay/25 text-xs"
                  role="alert"
                >
                  <span className="text-clay-dark font-medium">{shrinkError.message}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onApplyLocalShrink(
                        currentOneThing.task.id,
                        shrinkError.stepId,
                        shrinkError.reason
                      )
                    }
                    className="px-2.5 py-1 rounded-md bg-paper border border-stone-strong text-ink font-semibold hover:bg-linen whitespace-nowrap"
                  >
                    Use local breakdown
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4 py-4">
              <h2 className="font-display text-2xl font-semibold text-ink">
                Every active step is clear
              </h2>
              <p className="text-sm text-umber max-w-md mx-auto">
                Take a breath, run Evening Wind-Down, or capture a new thought with Brain Dump.
              </p>
              <button
                type="button"
                onClick={() => onOpenBrainDump(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-sage text-white hover:bg-sage-dark"
              >
                <Sparkles className="w-4 h-4" />
                <span>Open Brain Dump</span>
              </button>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Single-Purpose Quick Thought Catcher (no duplicate Brain Dump CTA) */}
          <section aria-label="Quick thought capture" className="bg-paper border border-stone-border rounded-xl p-3.5 sm:p-4 space-y-2.5">
            <form onSubmit={handleQuickSubmit} className="flex items-center gap-2">
              <label htmlFor="quick-catch-input" className="sr-only">
                Catch a fleeting thought or task
              </label>
              <input
                id="quick-catch-input"
                type="text"
                value={quickThought}
                onChange={(e) => setQuickThought(e.target.value)}
                placeholder="Catch a fleeting thought before it slips... (Enter to save)"
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/70"
              />
              <button
                type="button"
                onClick={() => onOpenBrainDump(true)}
                title="Speak a voice Brain Dump"
                aria-label="Speak a thought"
                className="p-2.5 rounded-lg bg-clay-soft text-clay-dark hover:bg-clay hover:text-white transition-colors shrink-0"
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={!quickThought.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </form>

            {quickSavedNotice && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-sage-dark bg-sage-soft/70 border border-sage/20 rounded-lg px-3 py-2"
              >
                <span>
                  Saved “<strong>{quickSavedNotice.title}</strong>” to{' '}
                  {quickSavedNotice.category === 'daily'
                    ? 'Today’s Priorities'
                    : `Later (Today’s ${dailyCap}/${dailyCap} slots are full)`}.
                </span>
                <div className="flex items-center gap-3">
                  {quickSavedNotice.category === 'later' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('tasks')}
                      className="font-semibold underline underline-offset-2"
                    >
                      View in All Tasks
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setQuickSavedNotice(null)}
                    className="text-umber hover:text-ink"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Today's Top Priorities (Collapsed to 1 Next Step by default for low visual noise) */}
          <section aria-labelledby="daily-priorities-heading" className="space-y-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 id="daily-priorities-heading" className="font-display text-2xl font-semibold text-ink">
                  {profile.bareMinimumMode ? 'Today’s 1 Priority' : 'Today’s Top 3 Priorities'}
                </h2>
                <p className="text-xs text-umber mt-0.5">
                  Showing only the single next step per task. Expand any card whenever you want the full checklist.
                </p>
              </div>

              {laterTasksCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sage hover:text-sage-dark whitespace-nowrap"
                >
                  <span>{laterTasksCount} in Later</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {visibleDailyTasks.length === 0 ? (
              <div className="bg-paper border border-stone-border rounded-xl p-7 text-center">
                <h3 className="font-display text-lg font-semibold text-ink">
                  Your Today list is clear
                </h3>
                <p className="text-xs text-umber mt-1 max-w-md mx-auto">
                  Use the Quick Catch bar above, run Brain Dump, or pull a task from Later when you have capacity.
                </p>
                {laterTasksCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('tasks')}
                    className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen transition-colors"
                  >
                    Pick from Later ({laterTasksCount})
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                {visibleDailyTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    dailyTasks={visibleDailyTasks}
                    dailyCap={dailyCap}
                    defaultCollapsed={true}
                    shrinkingStepId={shrinkingStepId}
                    shrinkError={shrinkError}
                    onToggleStep={onToggleStep}
                    onShrinkStep={onShrinkStep}
                    onStuckRescue={onStuckRescue}
                    onApplyLocalShrink={onApplyLocalShrink}
                    onQuickSprint={onQuickSprint}
                    onAddStep={onAddStep}
                    onUpdateTask={onUpdateTask}
                    onUpdateStep={onUpdateStep}
                    onDeleteStep={onDeleteStep}
                    onMoveStep={onMoveStep}
                    onStartFocus={onStartFocus}
                    onChangeCategory={onChangeCategory}
                    onSwapIntoDaily={onSwapIntoDaily}
                    onDeleteTask={onDeleteTask}
                  />
                ))}

                {dailyTasks.length > dailyCap && (
                  <p className="text-xs text-umber px-1">
                    {dailyTasks.length - dailyCap} additional daily{' '}
                    {dailyTasks.length - dailyCap === 1 ? 'task is' : 'tasks are'} tucked away while 1-Priority Day is on.
                  </p>
                )}

                {openDailySlots > 0 && laterTasksCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-dashed border-stone-strong text-xs text-umber">
                    <span>
                      {openDailySlots} open priority {openDailySlots === 1 ? 'slot' : 'slots'} available.
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('tasks')}
                      className="font-semibold text-sage hover:text-sage-dark"
                    >
                      Promote from Later
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Active Big Project (Collapsed to 1 next step by default) */}
          {activeProject ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Active Big Project
                </h2>
                {totalActiveProjects > 1 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('projects')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-clay hover:underline"
                  >
                    <span>+{totalActiveProjects - 1} more in Big Projects</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <ProjectPanel
                project={activeProject}
                defaultCollapsed={true}
                shrinkingStepId={shrinkingStepId}
                shrinkError={shrinkError}
                onToggleStep={onToggleStep}
                onShrinkStep={onShrinkStep}
                onStuckRescue={onStuckRescue}
                onApplyLocalShrink={onApplyLocalShrink}
                onQuickSprint={onQuickSprint}
                onAddStep={onAddStep}
                onUpdateTask={onUpdateTask}
                onUpdateStep={onUpdateStep}
                onDeleteStep={onDeleteStep}
                onMoveStep={onMoveStep}
                onChangeCategory={onChangeCategory}
                onDeleteTask={onDeleteTask}
                onStartFocus={onStartFocus}
              />
            </section>
          ) : (
            <section className="bg-paper border border-stone-border rounded-xl px-5 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <FolderKanban className="w-4.5 h-4.5 text-clay shrink-0" />
                <p className="text-xs text-umber truncate">
                  Have a dreaded multi-step project? Break it down in Big Projects.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:text-clay whitespace-nowrap shrink-0"
              >
                <span>Open Projects</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}

          {/* Visible "Done Today" Card (non-gamified momentum & closure) */}
          {profile.todayLog.length > 0 && (
            <section className="bg-paper border border-stone-border rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setDoneTodayExpanded((v) => !v)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-linen/50 transition-colors"
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <CheckCircle2 className="w-4 h-4 text-sage shrink-0" />
                  <span>
                    Done Today ({profile.todayLog.length}{' '}
                    {profile.todayLog.length === 1 ? 'item' : 'items'}
                    {profile.focusMinutesToday > 0 ? ` · ${profile.focusMinutesToday}m focused` : ''})
                  </span>
                </span>
                {doneTodayExpanded ? (
                  <ChevronUp className="w-4 h-4 text-umber" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-umber" />
                )}
              </button>

              {doneTodayExpanded && (
                <ul className="border-t border-stone-border/70 divide-y divide-stone-border/50 px-5 py-1">
                  {profile.todayLog.slice(0, 12).map((entry) => (
                    <li key={entry.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <span className="text-ink truncate">{entry.label}</span>
                      {entry.minutes ? (
                        <span className="font-mono text-umber tabular-nums shrink-0">
                          {entry.minutes}m
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
