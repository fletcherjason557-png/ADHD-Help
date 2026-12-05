import { useState } from 'react';
import { ArrowRight, Plus, Shield, Sparkles } from 'lucide-react';
import type { HeroProfile, Quest, ViewTab } from '../types';
import { BossEncounterPanel } from './BossEncounterPanel';
import { QuestCard } from './QuestCard';

interface TodayViewProps {
  hero: HeroProfile;
  dailyQuests: Quest[];
  activeBoss: Quest | null;
  sideQuestsCount: number;
  hasStarterSamples: boolean;
  shrinkingStepId: string | null;
  shrinkError: string | null;
  onQuickCatch: (title: string) => void;
  onOpenBrainDump: () => void;
  onToggleStep: (questId: string, stepId: string) => void;
  onShrinkStep: (questId: string, stepId: string) => void;
  onAddStep: (questId: string, label: string, minutes: number) => void;
  onStartFocus: (questId: string, stepId?: string) => void;
  onChangeTier: (questId: string, newTier: Quest['tier']) => void;
  onDeleteQuest: (questId: string) => void;
  onClearSamples: () => void;
  onNavigate: (tab: ViewTab) => void;
}

export function TodayView({
  hero,
  dailyQuests,
  activeBoss,
  sideQuestsCount,
  hasStarterSamples,
  shrinkingStepId,
  shrinkError,
  onQuickCatch,
  onOpenBrainDump,
  onToggleStep,
  onShrinkStep,
  onAddStep,
  onStartFocus,
  onChangeTier,
  onDeleteQuest,
  onClearSamples,
  onNavigate,
}: TodayViewProps) {
  const [quickThought, setQuickThought] = useState('');

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickThought.trim();
    if (!cleaned) return;
    onQuickCatch(cleaned);
    setQuickThought('');
  };

  const openDailySlots = Math.max(0, 3 - dailyQuests.length);

  return (
    <div className="space-y-8">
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
              <strong className="font-mono text-ink font-semibold">{dailyQuests.length}/3</strong>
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

        {hasStarterSamples && (
          <button
            type="button"
            onClick={onClearSamples}
            className="self-start sm:self-end text-xs font-medium text-umber hover:text-ink underline underline-offset-2 whitespace-nowrap"
          >
            Clear sample quests
          </button>
        )}
      </div>

      {/* Zero-Friction Thought Catcher */}
      <section aria-label="Quick thought capture" className="bg-paper border border-stone-border rounded-xl p-4 sm:p-5">
        <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 disabled:opacity-45 transition-colors whitespace-nowrap flex-1 sm:flex-initial"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick Save</span>
            </button>
            <button
              type="button"
              onClick={onOpenBrainDump}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage-soft text-sage-dark hover:bg-sage/15 transition-colors whitespace-nowrap flex-1 sm:flex-initial"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Brain Dump</span>
            </button>
          </div>
        </form>
      </section>

      {/* Active Boss Encounter */}
      {activeBoss ? (
        <BossEncounterPanel
          boss={activeBoss}
          shrinkingStepId={shrinkingStepId}
          shrinkError={shrinkError}
          onToggleStep={onToggleStep}
          onShrinkStep={onShrinkStep}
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

      {/* Today's Top 3 Daily Priorities */}
      <section aria-labelledby="daily-priorities-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="daily-priorities-heading" className="font-display text-2xl font-semibold text-ink">
              Today’s Top 3 Priorities
            </h2>
            <p className="text-sm text-umber mt-0.5">
              Capped at three so your list stays readable and calm. Everything else waits safely in your Quest Log.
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

        {dailyQuests.length === 0 ? (
          <div className="bg-paper border border-stone-border rounded-xl p-8 text-center">
            <h3 className="font-display text-xl font-semibold text-ink">
              Your Top 3 board is clear
            </h3>
            <p className="text-sm text-umber mt-1.5 max-w-md mx-auto">
              Unload what is on your mind with an AI Brain Dump, or promote up to three quests from your Quest Log.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
              <button
                type="button"
                onClick={onOpenBrainDump}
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
            {dailyQuests.map((quest) => (
              <QuestCard
                key={quest.id}
                quest={quest}
                dailyCount={dailyQuests.length}
                shrinkingStepId={shrinkingStepId}
                shrinkError={shrinkError}
                onToggleStep={onToggleStep}
                onShrinkStep={onShrinkStep}
                onAddStep={onAddStep}
                onStartFocus={onStartFocus}
                onChangeTier={onChangeTier}
                onDeleteQuest={onDeleteQuest}
              />
            ))}

            {openDailySlots > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-dashed border-stone-strong text-xs text-umber">
                <span>
                  {openDailySlots} open Daily Priority {openDailySlots === 1 ? 'slot' : 'slots'} available today.
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenBrainDump}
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
    </div>
  );
}
