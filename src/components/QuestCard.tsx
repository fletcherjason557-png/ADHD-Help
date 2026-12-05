import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpToLine,
  BatteryLow,
  CalendarClock,
  Check,
  Flame,
  Pencil,
  Plus,
  Repeat,
  Shield,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type { EnergyLevel, Quest, QuestTier, RecurrenceRule, ShrinkErrorState, StuckReason } from '../types';
import { StuckRescuePopover } from './StuckRescuePopover';

interface QuestCardProps {
  quest: Quest;
  dailyQuests: Quest[];
  dailyCap: number;
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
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
  onReopenQuest?: (questId: string) => void;
}

const RECURRENCE_LABELS: Record<RecurrenceRule, string> = {
  none: '',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekly: 'Weekly',
};

const ENERGY_LABELS: Record<EnergyLevel, string> = {
  low: 'Low-Fog friendly',
  steady: 'Steady',
  high: 'High Focus',
};

export function QuestCard({
  quest,
  dailyQuests,
  dailyCap,
  shrinkingStepId,
  shrinkError,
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
  onReopenQuest,
}: QuestCardProps) {
  const [addingStep, setAddingStep] = useState(false);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepMins, setNewStepMins] = useState(5);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showSwapPicker, setShowSwapPicker] = useState(false);

  // Quest inline edit state
  const [editingQuest, setEditingQuest] = useState(false);
  const [editTitle, setEditTitle] = useState(quest.title);
  const [editNotes, setEditNotes] = useState(quest.notes);
  const [editDueLabel, setEditDueLabel] = useState(quest.dueLabel ?? '');
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceRule>(quest.recurrence ?? 'none');
  const [editEnergy, setEditEnergy] = useState<EnergyLevel>(quest.energyLevel ?? 'steady');

  // Micro-step inline edit state
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editStepLabel, setEditStepLabel] = useState('');
  const [editStepMins, setEditStepMins] = useState(5);

  const completedSteps = quest.microSteps.filter((s) => s.done).length;
  const totalSteps = quest.microSteps.length;
  const nextStep = quest.microSteps.find((s) => !s.done);
  const isCompleted = quest.status === 'completed';
  const dailyFull = dailyQuests.length >= dailyCap;

  const tierLabel =
    quest.tier === 'daily'
      ? 'Daily Priority'
      : quest.tier === 'boss'
      ? 'Boss Battle'
      : 'Side Quest';

  const cardShrinkError =
    shrinkError && shrinkError.questId === quest.id ? shrinkError.message : null;

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStepLabel.trim();
    if (!cleaned) return;
    onAddStep(quest.id, cleaned, newStepMins);
    setNewStepLabel('');
    setNewStepMins(5);
    setAddingStep(false);
  };

  const handleSaveQuestEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editTitle.trim();
    if (!cleaned) return;
    onUpdateQuest(quest.id, {
      title: cleaned,
      notes: editNotes.trim(),
      dueLabel: editDueLabel.trim() || undefined,
      recurrence: editRecurrence,
      energyLevel: editEnergy,
    });
    setEditingQuest(false);
  };

  const startEditingQuest = () => {
    setEditTitle(quest.title);
    setEditNotes(quest.notes);
    setEditDueLabel(quest.dueLabel ?? '');
    setEditRecurrence(quest.recurrence ?? 'none');
    setEditEnergy(quest.energyLevel ?? 'steady');
    setEditingQuest(true);
  };

  const handleSaveStepEdit = (e: React.FormEvent, stepId: string) => {
    e.preventDefault();
    const cleaned = editStepLabel.trim();
    if (!cleaned) return;
    onUpdateStep(quest.id, stepId, cleaned, editStepMins);
    setEditingStepId(null);
  };

  return (
    <article
      className={`bg-paper border border-stone-border rounded-xl p-5 transition-colors duration-150 ${
        isCompleted ? 'opacity-80' : ''
      }`}
    >
      {/* Header row or Inline Quest Editor */}
      {editingQuest ? (
        <form onSubmit={handleSaveQuestEdit} className="space-y-3 pb-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sage">Editing Quest</span>
            <button
              type="button"
              onClick={() => setEditingQuest(false)}
              className="p-1 text-umber hover:text-ink rounded"
              aria-label="Cancel editing quest"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            required
            placeholder="Quest title"
            className="w-full px-3 py-2 text-sm font-semibold bg-cream border border-stone-border rounded-lg text-ink"
          />
          <input
            type="text"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            placeholder="Notes or helpful reminder (optional)"
            className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={editDueLabel}
              onChange={(e) => setEditDueLabel(e.target.value)}
              placeholder="Due (e.g., Today 4pm)"
              aria-label="Due label"
              className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
            />
            <select
              value={editEnergy}
              onChange={(e) => setEditEnergy(e.target.value as EnergyLevel)}
              aria-label="Energy level"
              className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
            >
              <option value="low">Energy: Low Fog</option>
              <option value="steady">Energy: Steady</option>
              <option value="high">Energy: High Focus</option>
            </select>
            <select
              value={editRecurrence}
              onChange={(e) => setEditRecurrence(e.target.value as RecurrenceRule)}
              aria-label="Recurrence"
              className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
            >
              <option value="none">One-time quest</option>
              <option value="daily">Repeats daily</option>
              <option value="weekdays">Repeats weekdays</option>
              <option value="weekly">Repeats weekly</option>
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingQuest(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-umber hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark"
            >
              Save Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-umber tabular-nums">
              <span
                className={
                  quest.tier === 'boss'
                    ? 'text-clay font-semibold'
                    : quest.tier === 'daily'
                    ? 'text-sage font-semibold'
                    : 'font-medium'
                }
              >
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

              {quest.energyLevel && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-linen text-[11px] font-medium text-umber">
                  {quest.energyLevel === 'low' ? (
                    <BatteryLow className="w-3 h-3 text-sage" />
                  ) : quest.energyLevel === 'high' ? (
                    <Flame className="w-3 h-3 text-clay" />
                  ) : null}
                  {ENERGY_LABELS[quest.energyLevel]}
                </span>
              )}

              {quest.recurrence && quest.recurrence !== 'none' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sage-soft text-[11px] font-medium text-sage-dark">
                  <Repeat className="w-3 h-3" />
                  {RECURRENCE_LABELS[quest.recurrence]}
                </span>
              )}

              {quest.dueLabel && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-ochre-soft text-[11px] font-medium text-ochre">
                  <CalendarClock className="w-3 h-3" />
                  {quest.dueLabel}
                </span>
              )}
            </div>

            <h3
              className={`font-display text-lg font-semibold mt-1 leading-snug ${
                isCompleted ? 'line-through text-umber' : 'text-ink'
              }`}
            >
              {quest.title}
            </h3>

            {quest.notes && (
              <p className="text-sm text-umber mt-1 leading-relaxed">{quest.notes}</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap relative">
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

            {!isCompleted && quest.tier === 'side' && !dailyFull && (
              <button
                type="button"
                onClick={() => onChangeTier(quest.id, 'daily')}
                title="Promote to Today’s Priorities"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Promote</span>
              </button>
            )}

            {!isCompleted && quest.tier === 'side' && dailyFull && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSwapPicker((v) => !v)}
                  title="Swap this Side Quest into Today’s Priorities"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Swap In</span>
                </button>
                {showSwapPicker && (
                  <div className="absolute right-0 top-full mt-1.5 z-30 w-64 bg-paper border border-stone-strong rounded-xl shadow-lg p-2 space-y-1">
                    <p className="px-2 py-1 text-[11px] font-semibold text-umber">
                      Swap with which Today priority?
                    </p>
                    {dailyQuests.map((dq) => (
                      <button
                        key={dq.id}
                        type="button"
                        onClick={() => {
                          onSwapIntoDaily(quest.id, dq.id);
                          setShowSwapPicker(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen truncate transition-colors"
                      >
                        {dq.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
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

            {!isCompleted && (
              <button
                type="button"
                onClick={startEditingQuest}
                title="Edit quest details"
                aria-label={`Edit ${quest.title}`}
                className="p-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}

            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDeleteQuest(quest.id)}
                  className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink whitespace-nowrap"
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
      )}

      {/* Micro-Steps Checklist */}
      <div className="mt-4 pt-3 border-t border-stone-border/80 divide-y divide-stone-border/50">
        {quest.microSteps.map((step, stepIndex) => {
          const isBusy = shrinkingStepId === step.id;
          const isNextStep = !isCompleted && nextStep?.id === step.id;
          const isEditingThisStep = editingStepId === step.id;

          if (isEditingThisStep) {
            return (
              <form
                key={step.id}
                onSubmit={(e) => handleSaveStepEdit(e, step.id)}
                className="py-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <input
                  type="text"
                  value={editStepLabel}
                  onChange={(e) => setEditStepLabel(e.target.value)}
                  autoFocus
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label="Step minutes"
                    value={editStepMins}
                    onChange={(e) => setEditStepMins(Number(e.target.value))}
                    className="px-2 py-1.5 text-xs font-mono bg-cream border border-stone-border rounded-lg text-ink"
                  >
                    {[1, 2, 3, 5, 8, 10, 15, 20, 25, 30].map((m) => (
                      <option key={m} value={m}>
                        {m}m
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStepId(null)}
                    className="px-2 py-1.5 rounded-lg text-xs text-umber hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            );
          }

          return (
            <div
              key={step.id}
              className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-2 group"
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
                    {step.actualMinutes ? ` · actual ${step.actualMinutes}m` : ''}
                    {isNextStep ? ' · Next tiny step' : ''}
                  </span>
                </span>
              </button>

              {!step.done && !isCompleted && (
                <div className="flex items-center gap-0.5 shrink-0">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => onMoveStepToTop(quest.id, step.id)}
                      title="Move to top (do this easiest step first)"
                      aria-label="Move step to top"
                      className="p-1.5 rounded-md text-umber/70 hover:text-ink hover:bg-linen transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                    >
                      <ArrowUpToLine className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setEditingStepId(step.id);
                      setEditStepLabel(step.label);
                      setEditStepMins(step.minutes);
                    }}
                    title="Edit step"
                    aria-label="Edit step"
                    className="p-1.5 rounded-md text-umber/70 hover:text-ink hover:bg-linen transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  {quest.microSteps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteStep(quest.id, step.id)}
                      title="Remove micro-step"
                      aria-label="Remove micro-step"
                      className="p-1.5 rounded-md text-umber/70 hover:text-clay hover:bg-clay-soft/50 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <StuckRescuePopover
                    questId={quest.id}
                    stepId={step.id}
                    isBusy={isBusy || shrinkingStepId !== null}
                    accent="sage"
                    onShrinkStep={onShrinkStep}
                    onStuckRescue={onStuckRescue}
                    onQuickSprint={onQuickSprint}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Scoped inline AI error notice */}
      {cardShrinkError && (
        <p className="mt-2 text-xs text-clay font-medium" role="alert">
          {cardShrinkError}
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
