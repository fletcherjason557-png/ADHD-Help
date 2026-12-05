import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BatteryLow,
  Check,
  Compass,
  Eye,
  Flame,
  Mic,
  Plus,
  Shield,
  SkipForward,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';
import type {
  EnergyLevel,
  HeroProfile,
  Quest,
  QuestTier,
  ShrinkErrorState,
  StuckReason,
  ViewTab,
} from '../types';
import { BossEncounterPanel } from './BossEncounterPanel';
import { QuestCard } from './QuestCard';
import { StuckRescuePopover } from './StuckRescuePopover';

interface TodayViewProps {
  hero: HeroProfile;
  dailyQuests: Quest[];
  dailyCap: number;
  activeBoss: Quest | null;
  activeQuests: Quest[];
  sideQuestsCount: number;
  hasStarterSamples: boolean;
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
  onQuickCatch: (title: string) => QuestTier;
  onOpenBrainDump: (autoVoice?: boolean) => void;
  onOpenWindDown: () => void;
  onSetEnergy: (energy: EnergyLevel) => void;
  onToggleBareMinimum: () => void;
  onToggleStep: (questId: string, stepId: string) => void;
  onShrinkStep: (questId: string, stepId: string) => void;
  onStuckRescue: (questId: string, stepId: string, reason: StuckReason) => void;
  onQuickSprint: (questId: string, stepId: string, minutes: number, modeLabel?: string) => void;
  onAddStep: (questId: string, label: string, minutes: number) => void;
  onUpdateQuest: (
    questId: string,
    patch: Partial<Pick<Quest, 'title' | 'notes' | 'dueLabel' | 'recurrence' | 'energyLevel'>>
  ) => void;
  onUpdateStep: (questId: string, stepId: string, label: string, minutes: number) => void;
  onDeleteStep: (questId: string, stepId: string) => void;
  onMoveStepToTop: (questId: string, stepId: string) => void;
  onStartFocus: (questId: string, stepId?: string) => void;
  onChangeTier: (questId: string, newTier: QuestTier) => void;
  onSwapIntoDaily: (promoteId: string, demoteDailyId: string) => void;
  onDeleteQuest: (questId: string) => void;
  onClearSamples: () => void;
  onNavigate: (tab: ViewTab) => void;
}

const ENERGY_OPTIONS: { id: EnergyLevel; label: string; hint: string; icon: typeof Sun }[] = [
  { id: 'low', label: 'Low Fog', hint: 'Tiny 2–5m wins', icon: BatteryLow },
  { id: 'steady', label: 'Steady', hint: 'Balanced pace', icon: Sun },
  { id: 'high', label: 'High Focus', hint: 'Bosses & deep blocks', icon: Flame },
];

export function TodayView({
  hero,
  dailyQuests,
  dailyCap,
  activeBoss,
  activeQuests,
  sideQuestsCount,
  hasStarterSamples,
  shrinkingStepId,
  shrinkError,
  onQuickCatch,
  onOpenBrainDump,
  onOpenWindDown,
  onSetEnergy,
  onToggleBareMinimum,
  onToggleStep,
  onShrinkStep,
  onStuckRescue,
  onQuickSprint,
  onAddStep,
  onUpdateQuest,
  onUpdateStep,
  onDeleteStep,
  onMoveStepToTop,
  onStartFocus,
  onChangeTier,
  onSwapIntoDaily,
  onDeleteQuest,
  onClearSamples,
  onNavigate,
}: TodayViewProps) {
  const [quickThought, setQuickThought] = useState('');
  const [quickSavedNotice, setQuickSavedNotice] = useState<{ title: string; tier: QuestTier } | null>(null);
  const [oneThingMode, setOneThingMode] = useState(false);
  const [oneThingSkipIndex, setOneThingSkipIndex] = useState(0);

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickThought.trim();
    if (!cleaned) return;
    const assignedTier = onQuickCatch(cleaned);
    setQuickThought('');
    setQuickSavedNotice({ title: cleaned, tier: assignedTier });
  };

  // Ordered candidate queue for One Thing Mode & Low Fog highlighting
  const oneThingCandidates = useMemo(() => {
    const list: { quest: Quest; step: Quest['microSteps'][number] }[] = [];
    const orderedQuests = [...dailyQuests, ...(activeBoss ? [activeBoss] : []), ...activeQuests.filter((q) => q.tier === 'side')];
    const seen = new Set<string>();
    for (const q of orderedQuests) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      const next = q.microSteps.find((s) => !s.done);
      if (next) list.push({ quest: q, step: next });
    }
    if (hero.currentEnergy === 'low') {
      list.sort((a, b) => {
        const aLow = a.quest.energyLevel === 'low' || a.step.minutes <= 4 ? 0 : 1;
        const bLow = b.quest.energyLevel === 'low' || b.step.minutes <= 4 ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.step.minutes - b.step.minutes;
      });
    }
    return list;
  }, [activeBoss, activeQuests, dailyQuests, hero.currentEnergy]);

  const currentOneThing =
    oneThingCandidates.length > 0
      ? oneThingCandidates[oneThingSkipIndex % oneThingCandidates.length]
      : null;

  const visibleDailyQuests = useMemo(() => {
    const capped = dailyQuests.slice(0, dailyCap);
    if (hero.currentEnergy === 'low') {
      return [...capped].sort((a, b) => {
        const aScore = a.energyLevel === 'low' ? 0 : 1;
        const bScore = b.energyLevel === 'low' ? 0 : 1;
        return aScore - bScore;
      });
    }
    return capped;
  }, [dailyQuests, dailyCap, hero.currentEnergy]);

  const openDailySlots = Math.max(0, dailyCap - visibleDailyQuests.length);
  const lowFogQuickWin = useMemo(() => {
    if (hero.currentEnergy !== 'low') return null;
    return oneThingCandidates.find((c) => c.step.minutes <= 5) ?? oneThingCandidates[0] ?? null;
  }, [hero.currentEnergy, oneThingCandidates]);

  return (
    <div className="space-y-7">
      {/* Calm Header & Inline Today Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <p className="text-xs font-medium text-umber">{dateLabel}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight mt-1">
            One small step at a time, {hero.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 text-xs text-umber tabular-nums">
            <span>
              Daily Priorities{' '}
              <strong className="font-mono text-ink font-semibold">
                {visibleDailyQuests.length}/{dailyCap}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Earned Today{' '}
              <strong className="font-mono text-ochre font-semibold">+{hero.earnedTodayXp} XP</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Focus Time{' '}
              <strong className="font-mono text-sage font-semibold">{hero.focusMinutesToday} min</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
          <button
            type="button"
            onClick={() => setOneThingMode((v) => !v)}
            aria-pressed={oneThingMode}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
              oneThingMode
                ? 'bg-sage text-white border-sage'
                : 'bg-paper border-stone-strong text-ink hover:bg-linen'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{oneThingMode ? 'Exit One Thing Mode' : 'One Thing Mode'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenWindDown}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-paper border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap"
          >
            <Flame className="w-3.5 h-3.5 text-ochre" />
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

      {/* Energy / Capacity Check-In Strip */}
      <section
        aria-label="Current brain energy check-in"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-paper border border-stone-border rounded-xl px-4 py-3"
      >
        <div className="flex items-center gap-2 text-xs text-umber">
          <Compass className="w-4 h-4 text-sage shrink-0" />
          <span className="font-medium text-ink">How’s your brain feeling?</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ENERGY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = hero.currentEnergy === opt.id;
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
                <span className="hidden md:inline text-[11px] opacity-75">· {opt.hint}</span>
              </button>
            );
          })}

          {hero.currentEnergy === 'low' && (
            <button
              type="button"
              onClick={onToggleBareMinimum}
              aria-pressed={hero.bareMinimumMode}
              className={`ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                hero.bareMinimumMode
                  ? 'bg-ochre-soft border-ochre/40 text-ochre font-semibold'
                  : 'border-stone-border text-umber hover:text-ink'
              }`}
            >
              <span>{hero.bareMinimumMode ? 'Bare Minimum: 1 Priority' : 'Switch to 1 Priority'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Low Fog Gentle Recommendation Banner */}
      {hero.currentEnergy === 'low' && !oneThingMode && lowFogQuickWin && (
        <div className="bg-sage-soft/75 border border-sage/25 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-sage-dark leading-relaxed">
            <strong className="font-semibold">Low-Fog friendly first win:</strong>{' '}
            <span>
              “{lowFogQuickWin.step.label}” ({lowFogQuickWin.step.minutes}m) from{' '}
              <em>{lowFogQuickWin.quest.title}</em>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onQuickSprint(lowFogQuickWin.quest.id, lowFogQuickWin.step.id, 5)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap self-start sm:self-center shrink-0"
          >
            <Timer className="w-3.5 h-3.5" />
            <span>Try 5-Min Start</span>
          </button>
        </div>
      )}

      {/* ONE THING MODE — Minimal Single-Step View */}
      {oneThingMode ? (
        <section
          aria-label="One Thing Mode"
          className="bg-paper border border-stone-strong rounded-2xl p-6 sm:p-10 text-center space-y-6 max-w-2xl mx-auto"
        >
          {currentOneThing ? (
            <>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-sage">
                  Only worry about this one tiny step
                </p>
                <p className="text-xs text-umber">
                  From: <strong className="text-ink font-medium">{currentOneThing.quest.title}</strong>
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-snug pt-2">
                  {currentOneThing.step.label}
                </h2>
                <p className="text-sm font-mono tabular-nums text-umber">
                  Estimated {currentOneThing.step.minutes} min · +15 XP
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onQuickSprint(
                      currentOneThing.quest.id,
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
                  onClick={() => onToggleStep(currentOneThing.quest.id, currentOneThing.step.id)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-ink text-paper hover:bg-ink/90 transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Mark Done (+15 XP)</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-stone-border/70">
                <StuckRescuePopover
                  questId={currentOneThing.quest.id}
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

              {shrinkError && shrinkError.questId === currentOneThing.quest.id && (
                <p className="text-xs text-clay font-medium" role="alert">
                  {shrinkError.message}
                </p>
              )}
            </>
          ) : (
            <div className="space-y-4 py-4">
              <h2 className="font-display text-2xl font-semibold text-ink">
                Every active step is clear!
              </h2>
              <p className="text-sm text-umber max-w-md mx-auto">
                Take a breath, run a Campfire Wind-Down, or capture a new thought with AI Brain Dump.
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
          {/* Zero-Friction Thought Catcher */}
          <section aria-label="Quick thought capture" className="bg-paper border border-stone-border rounded-xl p-4 sm:p-5 space-y-2.5">
            <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="flex-1 min-w-0">
                <label htmlFor="quick-catch-input" className="sr-only">
                  Catch a fleeting thought or task
                </label>
                <input
                  id="quick-catch-input"
                  type="text"
                  value={quickThought}
                  onChange={(e) => setQuickThought(e.target.value)}
                  placeholder="Catch a fleeting thought before it slips... (press Enter to save)"
                  className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/70"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={!quickThought.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 disabled:opacity-45 transition-colors whitespace-nowrap flex-1 sm:flex-initial"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Quick Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBrainDump(true)}
                  title="Speak a voice Brain Dump"
                  aria-label="Voice Brain Dump"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold bg-clay-soft text-clay-dark hover:bg-clay hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Speak</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBrainDump(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-sage-soft text-sage-dark hover:bg-sage/15 transition-colors whitespace-nowrap flex-1 sm:flex-initial"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Brain Dump</span>
                </button>
              </div>
            </form>

            {quickSavedNotice && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-sage-dark bg-sage-soft/70 border border-sage/20 rounded-lg px-3 py-2"
              >
                <span>
                  Saved “<strong>{quickSavedNotice.title}</strong>” to{' '}
                  {quickSavedNotice.tier === 'daily'
                    ? 'Today’s Priorities'
                    : `Side Quests (Today’s ${dailyCap}/${dailyCap} slots are full)`}.
                </span>
                <div className="flex items-center gap-3">
                  {quickSavedNotice.tier === 'side' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('quests')}
                      className="font-semibold underline underline-offset-2"
                    >
                      View in Quest Log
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

          {/* Active Boss Encounter */}
          {activeBoss ? (
            <BossEncounterPanel
              boss={activeBoss}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={onToggleStep}
              onShrinkStep={onShrinkStep}
              onStuckRescue={onStuckRescue}
              onQuickSprint={onQuickSprint}
              onAddStep={onAddStep}
              onUpdateQuest={onUpdateQuest}
              onUpdateStep={onUpdateStep}
              onDeleteStep={onDeleteStep}
              onMoveStepToTop={onMoveStepToTop}
              onChangeTier={onChangeTier}
              onDeleteQuest={onDeleteQuest}
              onStartFocus={onStartFocus}
            />
          ) : (
            <section className="bg-paper border border-stone-border rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-clay-soft text-clay flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-ink">No Active Boss Battle</h2>
                  <p className="text-sm text-umber mt-0.5">
                    Turn one dreaded, multi-step project into a Boss Battle to chip down its HP one tiny step at a time.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bosses')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap self-start sm:self-center shrink-0"
              >
                <span>Add a Boss</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}

          {/* Today's Top Priorities */}
          <section aria-labelledby="daily-priorities-heading" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 id="daily-priorities-heading" className="font-display text-2xl font-semibold text-ink">
                  {hero.bareMinimumMode ? 'Bare Minimum Priority (1/1)' : 'Today’s Top 3 Priorities'}
                </h2>
                <p className="text-sm text-umber mt-0.5">
                  {hero.bareMinimumMode
                    ? 'Low-Fog mode active—just focus on one gentle anchor today.'
                    : 'Capped at three so your list stays readable and calm. Everything else waits safely in your Quest Log.'}
                </p>
              </div>

              {sideQuestsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('quests')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sage hover:text-sage-dark whitespace-nowrap"
                >
                  <span>Browse {sideQuestsCount} Side {sideQuestsCount === 1 ? 'Quest' : 'Quests'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {visibleDailyQuests.length === 0 ? (
              <div className="bg-paper border border-stone-border rounded-xl p-8 text-center">
                <h3 className="font-display text-xl font-semibold text-ink">
                  Your Today board is clear
                </h3>
                <p className="text-sm text-umber mt-1.5 max-w-md mx-auto">
                  Unload what is on your mind with an AI Brain Dump, or promote quests from your Quest Log.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
                  <button
                    type="button"
                    onClick={() => onOpenBrainDump(false)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Open Brain Dump</span>
                  </button>
                  {sideQuestsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigate('quests')}
                      className="px-4 py-2.5 rounded-lg text-sm font-medium border border-stone-strong text-ink hover:bg-linen transition-colors"
                    >
                      Pick from Side Quests
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleDailyQuests.map((quest) => (
                  <QuestCard
                    key={quest.id}
                    quest={quest}
                    dailyQuests={visibleDailyQuests}
                    dailyCap={dailyCap}
                    shrinkingStepId={shrinkingStepId}
                    shrinkError={shrinkError}
                    onToggleStep={onToggleStep}
                    onShrinkStep={onShrinkStep}
                    onStuckRescue={onStuckRescue}
                    onQuickSprint={onQuickSprint}
                    onAddStep={onAddStep}
                    onUpdateQuest={onUpdateQuest}
                    onUpdateStep={onUpdateStep}
                    onDeleteStep={onDeleteStep}
                    onMoveStepToTop={onMoveStepToTop}
                    onStartFocus={onStartFocus}
                    onChangeTier={onChangeTier}
                    onSwapIntoDaily={onSwapIntoDaily}
                    onDeleteQuest={onDeleteQuest}
                  />
                ))}

                {dailyQuests.length > dailyCap && (
                  <p className="text-xs text-umber px-1">
                    {dailyQuests.length - dailyCap} additional daily{' '}
                    {dailyQuests.length - dailyCap === 1 ? 'quest is' : 'quests are'} tucked away while Bare Minimum Mode is on.
                  </p>
                )}

                {openDailySlots > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-dashed border-stone-strong text-xs text-umber">
                    <span>
                      {openDailySlots} open Daily Priority {openDailySlots === 1 ? 'slot' : 'slots'} available today.
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenBrainDump(false)}
                        className="font-semibold text-sage hover:text-sage-dark"
                      >
                        Fill via Brain Dump
                      </button>
                      {sideQuestsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onNavigate('quests')}
                          className="font-medium text-ink hover:underline"
                        >
                          Promote a Side Quest
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
