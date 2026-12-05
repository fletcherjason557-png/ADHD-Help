import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Plus,
  Scissors,
  Shield,
  Timer,
  Trash2,
} from 'lucide-react';
import type { Quest } from '../types';

interface QuestCardProps {
  quest: Quest;
  dailyCount: number;
  shrinkingStepId: string | null;
  shrinkError: string | null;
  onToggleStep: (questId: string, stepId: string) => void;
  onShrinkStep: (questId: string, stepId: string) => void;
  onAddStep: (questId: string, label: string, minutes: number) => void;
  onStartFocus: (questId: string, stepId?: string) => void;
  onChangeTier: (questId: string, newTier: Quest['tier']) => void;
  onDeleteQuest: (questId: string) => void;
  onReopenQuest?: (questId: string) => void;
}

export function QuestCard({
  quest,
  dailyCount,
  shrinkingStepId,
  shrinkError,
  onToggleStep,
  onShrinkStep,
  onAddStep,
  onStartFocus,
  onChangeTier,
  onDeleteQuest,
  onReopenQuest,
}: QuestCardProps) {
  const [addingStep, setAddingStep] = useState(false);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepMins, setNewStepMins] = useState(5);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const completedSteps = quest.microSteps.filter((s) => s.done).length;
  const totalSteps = quest.microSteps.length;
  const nextStep = quest.microSteps.find((s) => !s.done);
  const isCompleted = quest.status === 'completed';

  const tierLabel =
    quest.tier === 'daily'
      ? 'Daily Priority'
      : quest.tier === 'boss'
      ? 'Boss Battle'
      : 'Side Quest';

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStepLabel.trim();
    if (!cleaned) return;
    onAddStep(quest.id, cleaned, newStepMins);
    setNewStepLabel('');
    setNewStepMins(5);
    setAddingStep(false);
  };

  return (
    <article
      className={`bg-paper border border-stone-border rounded-xl p-5 transition-colors duration-150 ${
        isCompleted ? 'opacity-80' : ''
      }`}
    >
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-umber tabular-nums">
            <span className={quest.tier === 'boss' ? 'text-clay font-semibold' : quest.tier === 'daily' ? 'text-sage font-semibold' : 'font-medium'}>
              {tierLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-ochre font-medium">+{quest.xpReward} XP</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{quest.estimatedMinutes} min</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {completedSteps}/{totalSteps} steps
            </span>
          </div>

          <h3
            className={`font-display text-lg font-semibold mt-1 leading-snug ${
              isCompleted ? 'line-through text-umber' : 'text-ink'
            }`}
          >
            {quest.title}
          </h3>

          {quest.notes && (
            <p className="text-sm text-umber mt-1 leading-relaxed">
              {quest.notes}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {!isCompleted && (
            <button
              type="button"
              onClick={() => onStartFocus(quest.id, nextStep?.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Start Focus</span>
            </button>
          )}

          {isCompleted && onReopenQuest && (
            <button
              type="button"
              onClick={() => onReopenQuest(quest.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap shrink-0"
            >
              <span>Reopen</span>
            </button>
          )}

          {!isCompleted && quest.tier === 'side' && (
            <button
              type="button"
              onClick={() => onChangeTier(quest.id, 'daily')}
              disabled={dailyCount >= 3}
              title={dailyCount >= 3 ? 'Today already has 3 Daily Priorities' : 'Promote to Today’s Top 3'}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Promote</span>
            </button>
          )}

          {!isCompleted && quest.tier === 'daily' && (
            <button
              type="button"
              onClick={() => onChangeTier(quest.id, 'side')}
              title="Move to Side Quests to free a Daily slot"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-stone-border text-umber hover:text-ink hover:bg-linen transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>Side Quest</span>
            </button>
          )}

          {!isCompleted && quest.tier !== 'boss' && (
            <button
              type="button"
              onClick={() => onChangeTier(quest.id, 'boss')}
              title="Mark as a Boss Battle task"
              className="p-2 rounded-lg border border-stone-border text-umber hover:text-clay hover:bg-clay-soft/60 transition-colors shrink-0"
              aria-label="Convert to Boss Battle"
            >
              <Shield className="w-3.5 h-3.5" />
            </button>
          )}

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDeleteQuest(quest.id)}
                className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Delete ${quest.title}`}
              className="p-2 rounded-lg text-umber hover:text-clay hover:bg-clay-soft/50 transition-colors shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Micro-Steps Checklist */}
      <div className="mt-4 pt-3 border-t border-stone-border/80 divide-y divide-stone-border/50">
        {quest.microSteps.map((step) => {
          const isShrinking = shrinkingStepId === step.id;
          const isNextStep = !isCompleted && nextStep?.id === step.id;

          return (
            <div
              key={step.id}
              className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3 group"
            >
              <button
                type="button"
                onClick={() => onToggleStep(quest.id, step.id)}
                className="flex items-start gap-3 text-left flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                    step.done
                      ? 'bg-sage border-sage text-white'
                      : isNextStep
                      ? 'border-sage bg-sage-soft/60 text-transparent'
                      : 'border-stone-strong bg-paper text-transparent group-hover:border-sage'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm leading-snug ${
                      step.done ? 'line-through text-umber/80' : 'text-ink'
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="block text-xs text-umber font-mono tabular-nums mt-0.5">
                    {step.minutes} min
                    {isNextStep ? ' · Next tiny step' : ''}
                  </span>
                </span>
              </button>

              {!step.done && !isCompleted && (
                <button
                  type="button"
                  onClick={() => onShrinkStep(quest.id, step.id)}
                  disabled={shrinkingStepId !== null}
                  title="Feeling stuck? Split this step into 3 tinier actions with AI"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-umber hover:text-ink hover:bg-linen disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {isShrinking ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sage" />
                      <span>Shrinking...</span>
                    </>
                  ) : (
                    <>
                      <Scissors className="w-3.5 h-3.5" />
                      <span>Shrink</span>
                    </>
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Inline AI shrink error notice */}
      {shrinkError && (
        <p className="mt-2 text-xs text-clay font-medium" role="alert">
          {shrinkError}
        </p>
      )}

      {/* Add Micro-step inline */}
      {!isCompleted && (
        <div className="mt-3 pt-2.5 border-t border-stone-border/60">
          {addingStep ? (
            <form onSubmit={handleSubmitStep} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={newStepLabel}
                onChange={(e) => setNewStepLabel(e.target.value)}
                placeholder="Write one tiny 2–5 minute step..."
                autoFocus
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/70"
              />
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Estimated minutes"
                  value={newStepMins}
                  onChange={(e) => setNewStepMins(Number(e.target.value))}
                  className="px-2.5 py-2 text-xs font-mono bg-cream border border-stone-border rounded-lg text-ink"
                >
                  <option value={2}>2m</option>
                  <option value={5}>5m</option>
                  <option value={10}>10m</option>
                  <option value={15}>15m</option>
                </select>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 transition-colors whitespace-nowrap"
                >
                  Add Step
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingStep(false);
                    setNewStepLabel('');
                  }}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingStep(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-umber hover:text-sage transition-colors py-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add micro-step</span>
            </button>
          )}
        </div>
      )}
    </article>
  );
}
