import { useMemo, useState } from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
import type { Quest, QuestTier } from '../types';
import { QuestCard } from './QuestCard';

interface QuestLogViewProps {
  quests: Quest[];
  dailyCount: number;
  shrinkingStepId: string | null;
  shrinkError: string | null;
  onToggleStep: (questId: string, stepId: string) => void;
  onShrinkStep: (questId: string, stepId: string) => void;
  onAddStep: (questId: string, label: string, minutes: number) => void;
  onStartFocus: (questId: string, stepId?: string) => void;
  onChangeTier: (questId: string, newTier: QuestTier) => void;
  onDeleteQuest: (questId: string) => void;
  onReopenQuest: (questId: string) => void;
  onCreateQuest: (title: string, notes: string, tier: QuestTier, steps: string[]) => void;
  onOpenBrainDump: () => void;
}

type LogFilter = 'all' | 'daily' | 'boss' | 'side' | 'completed';

export function QuestLogView({
  quests,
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
  onCreateQuest,
  onOpenBrainDump,
}: QuestLogViewProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [tier, setTier] = useState<QuestTier>(dailyCount < 3 ? 'daily' : 'side');
  const [stepsText, setStepsText] = useState('');

  const filteredQuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quests.filter((quest) => {
      if (filter === 'completed' && quest.status !== 'completed') return false;
      if (filter !== 'completed' && filter !== 'all' && (quest.status !== 'active' || quest.tier !== filter)) {
        return false;
      }
      if (filter === 'all' && quest.status !== 'active') return false;

      if (!q) return true;
      const inTitle = quest.title.toLowerCase().includes(q);
      const inNotes = quest.notes.toLowerCase().includes(q);
      const inSteps = quest.microSteps.some((s) => s.label.toLowerCase().includes(q));
      return inTitle || inNotes || inSteps;
    });
  }, [quests, filter, searchQuery]);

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
      parsedSteps.length > 0 ? parsedSteps : ['Spend 2 minutes starting this quest']
    );
    setTitle('');
    setNotes('');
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
            Every active side quest, priority, and completed win in one searchable archive.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowManualForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 transition-colors whitespace-nowrap self-start sm:self-end shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showManualForm ? 'Close Form' : 'New Quest'}</span>
        </button>
      </div>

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
                  Daily Priority (+100 XP){dailyCount >= 3 ? ' — Top 3 full' : ''}
                </option>
                <option value="boss">Boss Battle (+240 XP)</option>
              </select>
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
                  active
                    ? 'bg-paper text-ink shadow-xs'
                    : 'text-umber hover:text-ink'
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

      {/* Results List */}
      {filteredQuests.length === 0 ? (
        <div className="bg-paper border border-stone-border rounded-xl p-10 text-center">
          <h2 className="font-display text-xl font-semibold text-ink">
            No quests match this view
          </h2>
          <p className="text-sm text-umber mt-1 max-w-md mx-auto">
            {searchQuery
              ? 'Try clearing your search filter, or add a new quest.'
              : filter === 'completed'
              ? 'Completed quests will appear here as a record of everything you finished.'
              : 'Use AI Brain Dump to quickly break down what is on your mind.'}
          </p>
          <div className="flex items-center justify-center gap-3 mt-5">
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen"
              >
                Clear Search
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
              dailyCount={dailyCount}
              shrinkingStepId={shrinkingStepId}
              shrinkError={shrinkError}
              onToggleStep={onToggleStep}
              onShrinkStep={onShrinkStep}
              onAddStep={onAddStep}
              onStartFocus={onStartFocus}
              onChangeTier={onChangeTier}
              onDeleteQuest={onDeleteQuest}
              onReopenQuest={onReopenQuest}
            />
          ))}
        </div>
      )}
    </div>
  );
}
