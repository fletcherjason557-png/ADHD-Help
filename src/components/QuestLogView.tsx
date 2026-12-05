import { useMemo, useState } from 'react';
import { Plus, Repeat, Search, Sparkles } from 'lucide-react';
import type {
  EnergyLevel,
  Quest,
  QuestTier,
  RecurrenceRule,
  RoutineTemplate,
  ShrinkErrorState,
  StuckReason,
} from '../types';
import { ROUTINE_TEMPLATES } from '../lib/rpg';
import { QuestCard } from './QuestCard';

interface QuestLogViewProps {
  quests: Quest[];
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
  onReopenQuest: (questId: string) => void;
  onCreateQuest: (
    title: string,
    notes: string,
    tier: QuestTier,
    steps: string[],
    meta?: { dueLabel?: string; recurrence?: RecurrenceRule; energyLevel?: EnergyLevel }
  ) => void;
  onAddRoutineTemplate: (template: RoutineTemplate) => void;
  onOpenBrainDump: () => void;
}

type LogFilter = 'all' | 'daily' | 'boss' | 'side' | 'completed';
type EnergyFilter = 'all' | EnergyLevel;

export function QuestLogView({
  quests,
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
  onCreateQuest,
  onAddRoutineTemplate,
  onOpenBrainDump,
}: QuestLogViewProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [energyFilter, setEnergyFilter] = useState<EnergyFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [showRoutines, setShowRoutines] = useState(false);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [tier, setTier] = useState<QuestTier>(dailyQuests.length < dailyCap ? 'daily' : 'side');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('steady');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');
  const [dueLabel, setDueLabel] = useState('');
  const [stepsText, setStepsText] = useState('');

  const filteredQuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quests.filter((quest) => {
      if (filter === 'completed' && quest.status !== 'completed') return false;
      if (filter !== 'completed' && filter !== 'all' && (quest.status !== 'active' || quest.tier !== filter)) {
        return false;
      }
      if (filter === 'all' && quest.status !== 'active') return false;

      if (energyFilter !== 'all' && (quest.energyLevel ?? 'steady') !== energyFilter) {
        return false;
      }

      if (!q) return true;
      const inTitle = quest.title.toLowerCase().includes(q);
      const inNotes = quest.notes.toLowerCase().includes(q);
      const inSteps = quest.microSteps.some((s) => s.label.toLowerCase().includes(q));
      return inTitle || inNotes || inSteps;
    });
  }, [quests, filter, energyFilter, searchQuery]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;
    const parsedSteps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    onCreateQuest(
      cleaned,
      notes.trim(),
      tier,
      parsedSteps.length > 0 ? parsedSteps : ['Spend 2 minutes starting this quest'],
      {
        energyLevel,
        recurrence,
        dueLabel: dueLabel.trim() || undefined,
      }
    );
    setTitle('');
    setNotes('');
    setDueLabel('');
    setRecurrence('none');
    setEnergyLevel('steady');
    setStepsText('');
    setShowManualForm(false);
  };

  const tabs: { id: LogFilter; label: string }[] = [
    { id: 'all', label: 'All Active' },
    { id: 'daily', label: 'Daily' },
    { id: 'boss', label: 'Bosses' },
    { id: 'side', label: 'Side Quests' },
    { id: 'completed', label: 'Completed' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            Quest Log
          </h1>
          <p className="text-sm text-umber mt-1">
            Every active side quest, recurring anchor, priority, and completed win in one searchable archive.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-end shrink-0">
          <button
            type="button"
            onClick={() => setShowRoutines((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen transition-colors whitespace-nowrap"
          >
            <Repeat className="w-3.5 h-3.5 text-sage" />
            <span>Routine Packs</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showManualForm ? 'Close Form' : 'New Quest'}</span>
          </button>
        </div>
      </div>

      {/* Routine Starter Packs */}
      {showRoutines && (
        <section className="bg-paper border border-stone-border rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                ADHD Routine Starter Packs
              </h2>
              <p className="text-xs text-umber">
                Auto-resetting anchors you can add in one tap and customize anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRoutines(false)}
              className="text-xs font-medium text-umber hover:text-ink"
            >
              Hide
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ROUTINE_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-xl bg-cream/70 border border-stone-border flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] font-medium text-sage-dark mb-1">
                    <span className="capitalize">{tpl.recurrence}</span>
                    <span>{tpl.steps.length} steps</span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-ink">{tpl.name}</h3>
                  <p className="text-xs text-umber mt-0.5">{tpl.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddRoutineTemplate(tpl)}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-sage-soft text-sage-dark hover:bg-sage hover:text-white transition-colors"
                >
                  Add Routine
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Manual Quest Form */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-ink">Add Quest Manually</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="manual-quest-title" className="block text-xs font-medium text-umber mb-1.5">
                Quest Title
              </label>
              <input
                id="manual-quest-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Return library books"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="manual-quest-tier" className="block text-xs font-medium text-umber mb-1.5">
                Quest Tier
              </label>
              <select
                id="manual-quest-tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as QuestTier)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="side">Side Quest (+60 XP)</option>
                <option value="daily">
                  Daily Priority (+100 XP){dailyQuests.length >= dailyCap ? ' — Today full' : ''}
                </option>
                <option value="boss">Boss Battle (+250 XP)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="manual-quest-energy" className="block text-xs font-medium text-umber mb-1.5">
                Energy Needed
              </label>
              <select
                id="manual-quest-energy"
                value={energyLevel}
                onChange={(e) => setEnergyLevel(e.target.value as EnergyLevel)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="low">Low Fog (easy start)</option>
                <option value="steady">Steady</option>
                <option value="high">High Focus</option>
              </select>
            </div>

            <div>
              <label htmlFor="manual-quest-recurrence" className="block text-xs font-medium text-umber mb-1.5">
                Recurrence
              </label>
              <select
                id="manual-quest-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays (Mon–Fri)</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div>
              <label htmlFor="manual-quest-due" className="block text-xs font-medium text-umber mb-1.5">
                Gentle due note (optional)
              </label>
              <input
                id="manual-quest-due"
                type="text"
                value={dueLabel}
                onChange={(e) => setDueLabel(e.target.value)}
                placeholder="e.g., Today 4pm"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor="manual-quest-notes" className="block text-xs font-medium text-umber mb-1.5">
              Notes (optional)
            </label>
            <input
              id="manual-quest-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any helpful context so Future You remembers why this matters"
              className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
            />
          </div>

          <div>
            <label htmlFor="manual-quest-steps" className="block text-xs font-medium text-umber mb-1.5">
              Micro-steps (one per line)
            </label>
            <textarea
              id="manual-quest-steps"
              rows={3}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              placeholder={"Put books in bag by the front door\nDrop off on the way to errands"}
              className="w-full p-3.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium text-umber hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors"
            >
              Save Quest
            </button>
          </div>
        </form>
      )}

      {/* Search & Segmented Filter Controls */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-linen rounded-lg overflow-x-auto">
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-paper text-ink shadow-xs' : 'text-umber hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-umber absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search quests or steps..."
              aria-label="Search quests"
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-paper border border-stone-border rounded-lg text-ink placeholder:text-umber/70"
            />
          </div>
        </div>

        {/* Energy Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-umber mr-1">Energy:</span>
          {(['all', 'low', 'steady', 'high'] as EnergyFilter[]).map((ef) => {
            const active = energyFilter === ef;
            const label =
              ef === 'all' ? 'All' : ef === 'low' ? 'Low Fog' : ef === 'steady' ? 'Steady' : 'High Focus';
            return (
              <button
                key={ef}
                type="button"
                onClick={() => setEnergyFilter(ef)}
                className={`px-2.5 py-1 rounded-md border transition-colors ${
                  active
                    ? 'bg-sage-soft border-sage/40 text-sage-dark font-semibold'
                    : 'bg-paper border-stone-border text-umber hover:text-ink'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results List */}
      {filteredQuests.length === 0 ? (
        <div className="bg-paper border border-stone-border rounded-xl p-10 text-center">
          <h2 className="font-display text-xl font-semibold text-ink">
            No quests match this view
          </h2>
          <p className="text-sm text-umber mt-1 max-w-md mx-auto">
            {searchQuery || energyFilter !== 'all'
              ? 'Try clearing your filters, or add a new quest.'
              : filter === 'completed'
              ? 'Completed quests will appear here as a record of everything you finished.'
              : 'Use AI Brain Dump to quickly break down what is on your mind.'}
          </p>
          <div className="flex items-center justify-center gap-3 mt-5">
            {searchQuery || energyFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setEnergyFilter('all');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen"
              >
                Clear Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenBrainDump}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Brain Dump</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuests.map((quest) => (
            <QuestCard
              key={quest.id}
              quest={quest}
              dailyQuests={dailyQuests}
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
              onReopenQuest={onReopenQuest}
            />
          ))}
        </div>
      )}
    </div>
  );
}
