import { useState } from 'react';
import { CheckCircle2, FolderKanban, Plus } from 'lucide-react';
import type {
  EnergyLevel,
  RecurrenceRule,
  ShrinkErrorState,
  StuckReason,
  Task,
  TaskCategory,
} from '../types';
import {
  fromDateTimeLocalInput,
  getQuickDeadlineIso,
  toDateTimeLocalInput,
} from '../lib/dates';
import { ProjectPanel } from './ProjectPanel';

interface ProjectsViewProps {
  activeProjects: Task[];
  completedProjects: Task[];
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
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
  onChangeCategory: (taskId: string, newCategory: TaskCategory) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocus: (taskId: string, stepId?: string) => void;
  onCreateProject: (
    title: string,
    notes: string,
    steps: string[],
    meta?: { dueLabel?: string; dueAt?: string; recurrence?: RecurrenceRule; energyLevel?: EnergyLevel }
  ) => void;
}

export function ProjectsView({
  activeProjects,
  completedProjects,
  shrinkingStepId,
  shrinkError,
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
  onChangeCategory,
  onDeleteTask,
  onStartFocus,
  onCreateProject,
}: ProjectsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueAtInput, setDueAtInput] = useState('');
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

    onCreateProject(
      cleanedTitle,
      notes.trim(),
      steps.length > 0
        ? steps
        : ['Spend 2 minutes opening the files or gathering what you need', 'Complete the first small section'],
      {
        dueAt: fromDateTimeLocalInput(dueAtInput),
        recurrence,
        energyLevel: 'high',
      }
    );

    setTitle('');
    setNotes('');
    setDueAtInput('');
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
            Big Projects
          </h1>
          <p className="text-sm text-umber mt-1 max-w-xl">
            Big, dreaded, or avoided multi-step tasks live here so you can chip through them one 5-minute step at a time.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap self-start sm:self-end shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close Form' : 'New Big Project'}</span>
        </button>
      </div>

      {/* Create Project Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-ink">
            Break Down a Big Project
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="project-title" className="block text-xs font-medium text-umber mb-1.5">
                What big or avoided task are you facing?
              </label>
              <input
                id="project-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Prepare quarterly tax receipts"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="project-notes" className="block text-xs font-medium text-umber mb-1.5">
                Gentle reminder (optional)
              </label>
              <input
                id="project-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Messy progress still moves this forward"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="project-due" className="block text-xs font-medium text-umber">
                Complete by (date &amp; time, optional)
              </label>
              <input
                id="project-due"
                type="datetime-local"
                value={dueAtInput}
                onChange={(e) => setDueAtInput(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-cream border border-stone-border rounded-lg text-ink"
              />
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDueAtInput(toDateTimeLocalInput(getQuickDeadlineIso('today-5pm')))}
                  className="px-2 py-0.5 rounded bg-linen text-ink hover:bg-sage-soft hover:text-sage-dark font-medium"
                >
                  Today 17:00
                </button>
                <button
                  type="button"
                  onClick={() => setDueAtInput(toDateTimeLocalInput(getQuickDeadlineIso('tomorrow-noon')))}
                  className="px-2 py-0.5 rounded bg-linen text-ink hover:bg-sage-soft hover:text-sage-dark font-medium"
                >
                  Tomorrow 12:00
                </button>
                <button
                  type="button"
                  onClick={() => setDueAtInput(toDateTimeLocalInput(getQuickDeadlineIso('in-3-days')))}
                  className="px-2 py-0.5 rounded bg-linen text-ink hover:bg-sage-soft hover:text-sage-dark font-medium"
                >
                  +3 days
                </button>
                {dueAtInput && (
                  <button
                    type="button"
                    onClick={() => setDueAtInput('')}
                    className="px-1.5 py-0.5 text-umber hover:text-clay"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="project-recurrence" className="block text-xs font-medium text-umber mb-1.5">
                Recurrence
              </label>
              <select
                id="project-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="none">One-time project</option>
                <option value="weekly">Weekly (auto-resets)</option>
                <option value="daily">Daily</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="project-steps" className="block text-xs font-medium text-umber mb-1.5">
              Micro-steps (one per line)
            </label>
            <textarea
              id="project-steps"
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
              Save Project
            </button>
          </div>
        </form>
      )}

      {/* Active Projects */}
      {activeProjects.length === 0 ? (
        <div className="bg-paper border border-stone-border rounded-xl p-10 text-center">
          <FolderKanban className="w-8 h-8 text-clay/70 mx-auto mb-3" strokeWidth={1.7} />
          <h2 className="font-display text-xl font-semibold text-ink">No Active Big Projects</h2>
          <p className="text-sm text-umber mt-1 max-w-md mx-auto">
            Whenever a big intimidating task shows up, add it here (or run an AI Brain Dump) to break it into 5-minute steps.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {activeProjects.map((project) => (
            <ProjectPanel
              key={project.id}
              project={project}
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
          ))}
        </div>
      )}

      {/* Completed Projects Archive */}
      {completedProjects.length > 0 && (
        <section className="space-y-3 pt-4 border-t border-stone-border">
          <h2 className="font-display text-xl font-semibold text-ink">
            Completed Projects ({completedProjects.length})
          </h2>
          <div className="bg-paper border border-stone-border rounded-xl divide-y divide-stone-border/70">
            {completedProjects.map((project) => (
              <div key={project.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-sage shrink-0" />
                  <span className="text-sm font-medium text-ink truncate">{project.title}</span>
                </div>
                <span className="text-xs font-mono tabular-nums text-umber shrink-0">
                  {project.microSteps.length} steps finished
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
