import { useState } from 'react';
import {
  ArrowDown,
  ArrowUpToLine,
  CalendarClock,
  Check,
  FolderKanban,
  Pencil,
  Plus,
  Repeat,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EnergyLevel,
  RecurrenceRule,
  ShrinkErrorState,
  StuckReason,
  Task,
  TaskCategory,
} from '../types';
import { calculateTaskProgress } from '../lib/store';
import { StuckRescuePopover } from './StuckRescuePopover';

interface ProjectPanelProps {
  project: Task;
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
  onToggleStep: (taskId: string, stepId: string) => void;
  onShrinkStep: (taskId: string, stepId: string) => void;
  onStuckRescue: (taskId: string, stepId: string, reason: StuckReason) => void;
  onQuickSprint: (taskId: string, stepId: string, minutes: number, modeLabel?: string) => void;
  onAddStep: (taskId: string, label: string, minutes: number) => void;
  onUpdateTask: (
    taskId: string,
    patch: Partial<Pick<Task, 'title' | 'notes' | 'dueLabel' | 'recurrence' | 'energyLevel'>>
  ) => void;
  onUpdateStep: (taskId: string, stepId: string, label: string, minutes: number) => void;
  onDeleteStep: (taskId: string, stepId: string) => void;
  onMoveStepToTop: (taskId: string, stepId: string) => void;
  onChangeCategory: (taskId: string, newCategory: TaskCategory) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocus: (taskId: string, stepId?: string) => void;
}

export function ProjectPanel({
  project,
  shrinkingStepId,
  shrinkError,
  onToggleStep,
  onShrinkStep,
  onStuckRescue,
  onQuickSprint,
  onAddStep,
  onUpdateTask,
  onUpdateStep,
  onDeleteStep,
  onMoveStepToTop,
  onChangeCategory,
  onDeleteTask,
  onStartFocus,
}: ProjectPanelProps) {
  const [addingStep, setAddingStep] = useState(false);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepMins, setNewStepMins] = useState(5);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [editingProject, setEditingProject] = useState(false);
  const [editTitle, setEditTitle] = useState(project.title);
  const [editNotes, setEditNotes] = useState(project.notes);
  const [editDueLabel, setEditDueLabel] = useState(project.dueLabel ?? '');
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceRule>(project.recurrence ?? 'none');
  const [editEnergy, setEditEnergy] = useState<EnergyLevel>(project.energyLevel ?? 'high');

  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editStepLabel, setEditStepLabel] = useState('');
  const [editStepMins, setEditStepMins] = useState(5);

  const { completedSteps, totalSteps, percent } = calculateTaskProgress(project);
  const nextStep = project.microSteps.find((s) => !s.done);
  const panelShrinkError =
    shrinkError && shrinkError.taskId === project.id ? shrinkError.message : null;

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStepLabel.trim();
    if (!cleaned) return;
    onAddStep(project.id, cleaned, newStepMins);
    setNewStepLabel('');
    setNewStepMins(5);
    setAddingStep(false);
  };

  const handleSaveProjectEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editTitle.trim();
    if (!cleaned) return;
    onUpdateTask(project.id, {
      title: cleaned,
      notes: editNotes.trim(),
      dueLabel: editDueLabel.trim() || undefined,
      recurrence: editRecurrence,
      energyLevel: editEnergy,
    });
    setEditingProject(false);
  };

  const handleSaveStepEdit = (e: React.FormEvent, stepId: string) => {
    e.preventDefault();
    const cleaned = editStepLabel.trim();
    if (!cleaned) return;
    onUpdateStep(project.id, stepId, cleaned, editStepMins);
    setEditingStepId(null);
  };

  return (
    <section
      aria-label="Active Big Project"
      className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6"
    >
      {editingProject ? (
        <form onSubmit={handleSaveProjectEdit} className="space-y-3 pb-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-clay">Editing Big Project</span>
            <button
              type="button"
              onClick={() => setEditingProject(false)}
              className="p-1 text-umber hover:text-ink rounded"
              aria-label="Cancel editing project"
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
              <option value="none">One-time project</option>
              <option value="daily">Repeats daily</option>
              <option value="weekdays">Repeats weekdays</option>
              <option value="weekly">Repeats weekly</option>
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingProject(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-umber hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark"
            >
              Save Project
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-umber tabular-nums">
              <FolderKanban className="w-3.5 h-3.5 text-clay" />
              <span className="font-semibold text-clay">Big Project</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{project.estimatedMinutes} min total</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {completedSteps}/{totalSteps} steps done
              </span>
              {project.dueLabel && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-ochre-soft text-[11px] font-medium text-ochre">
                  <CalendarClock className="w-3 h-3" />
                  {project.dueLabel}
                </span>
              )}
              {project.recurrence && project.recurrence !== 'none' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sage-soft text-[11px] font-medium text-sage-dark">
                  <Repeat className="w-3 h-3" />
                  {project.recurrence}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => onStartFocus(project.id, nextStep?.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Focus Next Step</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeCategory(project.id, 'later')}
                title="Move project to Later"
                className="p-2 rounded-lg border border-stone-border text-umber hover:text-ink hover:bg-linen transition-colors shrink-0"
                aria-label="Move project to Later"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditTitle(project.title);
                  setEditNotes(project.notes);
                  setEditDueLabel(project.dueLabel ?? '');
                  setEditRecurrence(project.recurrence ?? 'none');
                  setEditEnergy(project.energyLevel ?? 'high');
                  setEditingProject(true);
                }}
                title="Edit project details"
                aria-label={`Edit ${project.title}`}
                className="p-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              {confirmDelete ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onDeleteTask(project.id)}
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
                  title="Delete project"
                  aria-label={`Delete ${project.title}`}
                  className="p-2 rounded-lg text-umber hover:text-clay hover:bg-clay-soft/50 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink mt-2 leading-tight">
            {project.title}
          </h2>
          {project.notes && (
            <p className="text-sm text-umber mt-1 leading-relaxed">{project.notes}</p>
          )}
        </>
      )}

      {/* Calm Progress Bar (0% -> 100%) */}
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-xs mb-1.5">
          <span className="font-medium text-umber">Progress</span>
          <span className="font-mono tabular-nums font-semibold text-sage">
            {percent}% complete
          </span>
        </div>
        <div
          className="w-full h-2.5 rounded-full bg-linen overflow-hidden border border-stone-border/70"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Project completion progress"
        >
          <div
            className="h-full bg-sage rounded-full transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${Math.max(percent > 0 ? 0.02 : 0, percent / 100)})` }}
          />
        </div>
      </div>

      {/* Project Micro-Steps */}
      <div className="mt-4 pt-3 border-t border-stone-border/80 divide-y divide-stone-border/50">
        {project.microSteps.map((step, stepIndex) => {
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
                onClick={() => onToggleStep(project.id, step.id)}
                className="flex items-start gap-3 text-left flex-1 min-w-0"
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                    step.done
                      ? 'bg-sage border-sage text-white'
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
                    {step.minutes} min
                    {step.actualMinutes ? ` · actual ${step.actualMinutes}m` : ''}
                    {isNext ? ' · Recommended first step' : ''}
                  </span>
                </span>
              </button>

              {!step.done && (
                <div className="flex items-center gap-0.5 shrink-0">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => onMoveStepToTop(project.id, step.id)}
                      title="Move step to top"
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
                  {project.microSteps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteStep(project.id, step.id)}
                      title="Remove step"
                      aria-label="Remove step"
                      className="p-1.5 rounded-md text-umber/70 hover:text-clay hover:bg-clay-soft/50 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <StuckRescuePopover
                    taskId={project.id}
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

      {/* Add Step inline */}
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
              placeholder="Add another 2–5 minute step..."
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
            className="inline-flex items-center gap-1.5 text-xs font-medium text-umber hover:text-clay transition-colors py-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add micro-step</span>
          </button>
        )}
      </div>
    </section>
  );
}
