import { useState } from 'react';
import { CheckCircle2, Plus, Shield } from 'lucide-react';
import type { EnergyLevel, Quest, QuestTier, RecurrenceRule, ShrinkErrorState, StuckReason } from '../types';
import { BossEncounterPanel } from './BossEncounterPanel';

interface BossBattlesViewProps {
  activeBosses: Quest[];
  defeatedBosses: Quest[];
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
  onChangeTier: (questId: string, newTier: QuestTier) => void;
  onDeleteQuest: (questId: string) => void;
  onStartFocus: (questId: string, stepId?: string) => void;
  onCreateBoss: (
    title: string,
    notes: string,
    steps: string[],
    meta?: { dueLabel?: string; recurrence?: RecurrenceRule; energyLevel?: EnergyLevel }
  ) => void;
}

export function BossBattlesView({
  activeBosses,
  defeatedBosses,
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
  onChangeTier,
  onDeleteQuest,
  onStartFocus,
  onCreateBoss,
}: BossBattlesViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueLabel, setDueLabel] = useState('');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');
  const [stepsRaw, setStepsRaw] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;

    const steps = stepsRaw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    onCreateBoss(
      cleanedTitle,
      notes.trim(),
      steps.length > 0
        ? steps
        : ['Spend 2 minutes opening the files or gathering what you need', 'Complete the first small section'],
      {
        dueLabel: dueLabel.trim() || undefined,
        recurrence,
        energyLevel: 'high',
      }
    );

    setTitle('');
    setNotes('');
    setDueLabel('');
    setRecurrence('none');
    setStepsRaw('');
    setShowForm(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            Boss Battles
          </h1>
          <p className="text-sm text-umber mt-1 max-w-xl">
            Big, dreaded, or avoided tasks live here. Every micro-step you check off deals real damage until the Boss falls.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap self-start sm:self-end shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close Form' : 'New Boss Battle'}</span>
        </button>
      </div>

      {/* Create Boss Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-ink">
            Create a Boss Battle
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="boss-title" className="block text-xs font-medium text-umber mb-1.5">
                What dreaded task are you facing?
              </label>
              <input
                id="boss-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Prepare quarterly tax receipts"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="boss-notes" className="block text-xs font-medium text-umber mb-1.5">
                Gentle reminder (optional)
              </label>
              <input
                id="boss-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Messy progress still counts as damage"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="boss-due" className="block text-xs font-medium text-umber mb-1.5">
                Gentle target date (optional)
              </label>
              <input
                id="boss-due"
                type="text"
                value={dueLabel}
                onChange={(e) => setDueLabel(e.target.value)}
                placeholder="e.g., Friday · 5pm"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="boss-recurrence" className="block text-xs font-medium text-umber mb-1.5">
                Recurrence
              </label>
              <select
                id="boss-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="none">One-time Boss</option>
                <option value="weekly">Weekly Boss (auto-resets)</option>
                <option value="daily">Daily Boss</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="boss-steps" className="block text-xs font-medium text-umber mb-1.5">
              Micro-step strikes (one per line)
            </label>
            <textarea
              id="boss-steps"
              rows={4}
              value={stepsRaw}
              onChange={(e) => setStepsRaw(e.target.value)}
              placeholder={"Open email and search for 'invoice'\nDownload the first 3 PDFs into one folder\nLog totals in spreadsheet"}
              className="w-full p-3.5 text-sm bg-cream border border-stone-border rounded-lg text-ink leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors"
            >
              Start Boss Battle (+250 XP)
            </button>
          </div>
        </form>
      )}

      {/* Active Bosses */}
      {activeBosses.length === 0 ? (
        <div className="bg-paper border border-stone-border rounded-xl p-10 text-center">
          <Shield className="w-8 h-8 text-clay/70 mx-auto mb-3" strokeWidth={1.7} />
          <h2 className="font-display text-xl font-semibold text-ink">All Bosses Defeated</h2>
          <p className="text-sm text-umber mt-1 max-w-md mx-auto">
            Whenever a big intimidating task shows up, add it here (or run an AI Brain Dump) to break its armor into 5-minute strikes.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {activeBosses.map((boss) => (
            <BossEncounterPanel
              key={boss.id}
              boss={boss}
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
          ))}
        </div>
      )}

      {/* Trophy Hall of Defeated Bosses */}
      {defeatedBosses.length > 0 && (
        <section className="space-y-3 pt-4 border-t border-stone-border">
          <h2 className="font-display text-xl font-semibold text-ink">
            Defeated Bosses ({defeatedBosses.length})
          </h2>
          <div className="bg-paper border border-stone-border rounded-xl divide-y divide-stone-border/70">
            {defeatedBosses.map((boss) => (
              <div key={boss.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-sage shrink-0" />
                  <span className="text-sm font-medium text-ink truncate">{boss.title}</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-ochre font-medium shrink-0">
                  +{boss.xpReward} XP
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
