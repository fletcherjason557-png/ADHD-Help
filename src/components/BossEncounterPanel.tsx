import { useState } from 'react';
import {
  ArrowDown,
  ArrowUpToLine,
  CalendarClock,
  Check,
  Pencil,
  Plus,
  Repeat,
  Shield,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type { EnergyLevel, Quest, QuestTier, RecurrenceRule, ShrinkErrorState, StuckReason } from '../types';
import { ASSET_PATHS, calculateBossHp } from '../lib/rpg';
import { ResilientImage } from './ResilientImage';
import { StuckRescuePopover } from './StuckRescuePopover';

interface BossEncounterPanelProps {
  boss: Quest;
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
}

export function BossEncounterPanel({
  boss,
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
}: BossEncounterPanelProps) {
  const [addingStep, setAddingStep] = useState(false);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepMins, setNewStepMins] = useState(5);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [editingBoss, setEditingBoss] = useState(false);
  const [editTitle, setEditTitle] = useState(boss.title);
  const [editNotes, setEditNotes] = useState(boss.notes);
  const [editDueLabel, setEditDueLabel] = useState(boss.dueLabel ?? '');
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceRule>(boss.recurrence ?? 'none');
  const [editEnergy, setEditEnergy] = useState<EnergyLevel>(boss.energyLevel ?? 'high');

  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editStepLabel, setEditStepLabel] = useState('');
  const [editStepMins, setEditStepMins] = useState(5);

  const { maxHp, currentHp } = calculateBossHp(boss);
  const hpPct = Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100)));
  const damagePerStep = Math.round(maxHp / Math.max(1, boss.microSteps.length));
  const nextStep = boss.microSteps.find((s) => !s.done);
  const panelShrinkError =
    shrinkError && shrinkError.questId === boss.id ? shrinkError.message : null;

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStepLabel.trim();
    if (!cleaned) return;
    onAddStep(boss.id, cleaned, newStepMins);
    setNewStepLabel('');
    setNewStepMins(5);
    setAddingStep(false);
  };

  const handleSaveBossEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editTitle.trim();
    if (!cleaned) return;
    onUpdateQuest(boss.id, {
      title: cleaned,
      notes: editNotes.trim(),
      dueLabel: editDueLabel.trim() || undefined,
      recurrence: editRecurrence,
      energyLevel: editEnergy,
    });
    setEditingBoss(false);
  };

  const handleSaveStepEdit = (e: React.FormEvent, stepId: string) => {
    e.preventDefault();
    const cleaned = editStepLabel.trim();
    if (!cleaned) return;
    onUpdateStep(boss.id, stepId, cleaned, editStepMins);
    setEditingStepId(null);
  };

  return (
    <section
      aria-label="Active Boss Battle"
      className="bg-paper border border-stone-border rounded-xl overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Handcrafted Boss Illustration */}
        <div className="md:col-span-4 bg-linen/70 border-b md:border-b-0 md:border-r border-stone-border relative min-h-[200px]">
          <ResilientImage
            src={ASSET_PATHS.bossCrest}
            alt="Mossy stone book guardian representing your active Boss task"
            className="w-full h-full object-cover"
            fallbackIcon="shield"
            fallbackLabel="Active Boss Encounter"
          />
        </div>

        {/* Boss Details & Strike List */}
        <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            {editingBoss ? (
              <form onSubmit={handleSaveBossEdit} className="space-y-3 pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-clay">Editing Boss Battle</span>
                  <button
                    type="button"
                    onClick={() => setEditingBoss(false)}
                    className="p-1 text-umber hover:text-ink rounded"
                    aria-label="Cancel editing boss"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-semibold bg-cream border border-stone-border rounded-lg text-ink"
                />
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Gentle reminder (optional)"
                  className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={editDueLabel}
                    onChange={(e) => setEditDueLabel(e.target.value)}
                    placeholder="Due (e.g., Friday 5pm)"
                    className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
                  />
                  <select
                    value={editEnergy}
                    onChange={(e) => setEditEnergy(e.target.value as EnergyLevel)}
                    className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
                  >
                    <option value="low">Energy: Low Fog</option>
                    <option value="steady">Energy: Steady</option>
                    <option value="high">Energy: High Focus</option>
                  </select>
                  <select
                    value={editRecurrence}
                    onChange={(e) => setEditRecurrence(e.target.value as RecurrenceRule)}
                    className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
                  >
                    <option value="none">One-time boss</option>
                    <option value="daily">Repeats daily</option>
                    <option value="weekdays">Repeats weekdays</option>
                    <option value="weekly">Repeats weekly</option>
                  </select>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingBoss(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-umber hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark"
                  >
                    Save Boss
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-umber tabular-nums">
                    <Shield className="w-3.5 h-3.5 text-clay" />
                    <span className="font-semibold text-clay">Active Boss Battle</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-ochre font-medium">+{boss.xpReward} XP</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">-{damagePerStep} HP per step</span>
                    {boss.dueLabel && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-ochre-soft text-[11px] font-medium text-ochre">
                        <CalendarClock className="w-3 h-3" />
                        {boss.dueLabel}
                      </span>
                    )}
                    {boss.recurrence && boss.recurrence !== 'none' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sage-soft text-[11px] font-medium text-sage-dark">
                        <Repeat className="w-3 h-3" />
                        {boss.recurrence}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onStartFocus(boss.id, nextStep?.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors duration-150 whitespace-nowrap shrink-0"
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>Focus Next Strike</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onChangeTier(boss.id, 'side')}
                      title="Demote Boss to Side Quest"
                      className="p-2 rounded-lg border border-stone-border text-umber hover:text-ink hover:bg-linen transition-colors shrink-0"
                      aria-label="Move Boss to Side Quests"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditTitle(boss.title);
                        setEditNotes(boss.notes);
                        setEditDueLabel(boss.dueLabel ?? '');
                        setEditRecurrence(boss.recurrence ?? 'none');
                        setEditEnergy(boss.energyLevel ?? 'high');
                        setEditingBoss(true);
                      }}
                      title="Edit Boss details"
                      aria-label={`Edit ${boss.title}`}
                      className="p-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {confirmDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onDeleteQuest(boss.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-2 py-1.5 rounded-lg text-xs text-umber hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        title="Delete Boss"
                        aria-label={`Delete ${boss.title}`}
                        className="p-2 rounded-lg text-umber hover:text-clay hover:bg-clay-soft/50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink mt-2 leading-tight">
                  {boss.title}
                </h2>
                {boss.notes && (
                  <p className="text-sm text-umber mt-1 leading-relaxed">{boss.notes}</p>
                )}
              </>
            )}

            {/* Boss HP Bar */}
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-xs mb-1.5">
                <span className="font-medium text-umber">Boss Health</span>
                <span className="font-mono tabular-nums font-semibold text-clay">
                  {currentHp} / {maxHp} HP
                </span>
              </div>
              <div
                className="w-full h-3 rounded-full bg-clay-soft overflow-hidden border border-clay/15"
                role="progressbar"
                aria-valuenow={currentHp}
                aria-valuemin={0}
                aria-valuemax={maxHp}
                aria-label="Boss health remaining"
              >
                <div
                  className="h-full bg-clay rounded-full transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${hpPct / 100})` }}
                />
              </div>
            </div>

            {/* Boss Micro-Steps */}
            <div className="mt-4 pt-3 border-t border-stone-border/80 divide-y divide-stone-border/50">
              {boss.microSteps.map((step, stepIndex) => {
                const isNext = nextStep?.id === step.id;
                const isBusy = shrinkingStepId === step.id;
                const isEditingStep = editingStepId === step.id;

                if (isEditingStep) {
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
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark"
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
                    className="py-2.5 first:pt-1 last:pb-0 flex items-start justify-between gap-2 group"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleStep(boss.id, step.id)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          step.done
                            ? 'bg-clay border-clay text-white'
                            : isNext
                            ? 'border-clay bg-clay-soft text-transparent'
                            : 'border-stone-strong bg-paper text-transparent group-hover:border-clay'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm leading-snug ${
                            step.done ? 'line-through text-umber/75' : 'text-ink font-medium'
                          }`}
                        >
                          {step.label}
                        </span>
                        <span className="block text-xs text-umber font-mono tabular-nums mt-0.5">
                          {step.minutes} min · Deals {damagePerStep} HP
                          {isNext ? ' · Recommended first strike' : ''}
                        </span>
                      </span>
                    </button>

                    {!step.done && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {stepIndex > 0 && (
                          <button
                            type="button"
                            onClick={() => onMoveStepToTop(boss.id, step.id)}
                            title="Move strike to top"
                            aria-label="Move strike to top"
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
                          title="Edit strike"
                          aria-label="Edit strike"
                          className="p-1.5 rounded-md text-umber/70 hover:text-ink hover:bg-linen transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {boss.microSteps.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteStep(boss.id, step.id)}
                            title="Remove strike"
                            aria-label="Remove strike"
                            className="p-1.5 rounded-md text-umber/70 hover:text-clay hover:bg-clay-soft/50 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <StuckRescuePopover
                          questId={boss.id}
                          stepId={step.id}
                          isBusy={isBusy || shrinkingStepId !== null}
                          accent="clay"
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

            {panelShrinkError && (
              <p className="mt-2 text-xs text-clay font-medium" role="alert">
                {panelShrinkError}
              </p>
            )}

            {/* Add Strike inline */}
            <div className="mt-3 pt-2.5 border-t border-stone-border/60">
              {addingStep ? (
                <form
                  onSubmit={handleSubmitStep}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <input
                    type="text"
                    value={newStepLabel}
                    onChange={(e) => setNewStepLabel(e.target.value)}
                    placeholder="Add another 2–5 minute Boss strike..."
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
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap"
                    >
                      Add Strike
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
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-umber hover:text-clay transition-colors py-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Boss strike</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
