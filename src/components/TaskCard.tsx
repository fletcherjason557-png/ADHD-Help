import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BatteryLow,
  Bookmark,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  FolderKanban,
  MoreHorizontal,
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
  TimeBlock,
} from '../types';
import {
  downloadTaskIcs,
  formatDueBadge,
  fromDateTimeLocalInput,
  getQuickDeadlineIso,
  toDateTimeLocalInput,
} from '../lib/dates';
import { useMinuteNow } from '../lib/useMinuteNow';
import { StuckRescuePopover } from './StuckRescuePopover';

interface TaskCardProps {
  task: Task;
  dailyTasks: Task[];
  dailyCap: number;
  defaultCollapsed?: boolean;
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
  onStartFocus: (taskId: string, stepId?: string) => void;
  onChangeCategory: (taskId: string, newCategory: TaskCategory) => void;
  onSwapIntoDaily: (promoteId: string, demoteDailyId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onReopenTask?: (taskId: string) => void;
}

const RECURRENCE_LABELS: Record<RecurrenceRule, string> = {
  none: '',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekly: 'Weekly',
};

const ENERGY_LABELS: Record<EnergyLevel, string> = {
  low: 'Low Fog',
  steady: 'Steady',
  high: 'High Focus',
};

const TIME_BLOCK_LABELS: Record<TimeBlock, string> = {
  anytime: '',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
};

export function TaskCard({
  task,
  dailyTasks,
  dailyCap,
  defaultCollapsed = false,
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
  onStartFocus,
  onChangeCategory,
  onSwapIntoDaily,
  onDeleteTask,
  onReopenTask,
}: TaskCardProps) {
  const [expanded, setExpanded] = useState(!defaultCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSwapPicker, setShowSwapPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [addingStep, setAddingStep] = useState(false);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepMins, setNewStepMins] = useState(5);

  const [editingTask, setEditingTask] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editNotes, setEditNotes] = useState(task.notes);
  const [editDueAt, setEditDueAt] = useState(toDateTimeLocalInput(task.dueAt));
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceRule>(task.recurrence ?? 'none');
  const [editEnergy, setEditEnergy] = useState<EnergyLevel>(task.energyLevel ?? 'steady');
  const [editTimeBlock, setEditTimeBlock] = useState<TimeBlock>(task.timeBlock ?? 'anytime');

  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editStepLabel, setEditStepLabel] = useState('');
  const [editStepMins, setEditStepMins] = useState(5);

  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen && !showSwapPicker) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setShowSwapPicker(false);
        setConfirmDelete(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setShowSwapPicker(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, showSwapPicker]);

  const completedSteps = task.microSteps.filter((s) => s.done).length;
  const totalSteps = task.microSteps.length;
  const nextStep = task.microSteps.find((s) => !s.done);
  const isCompleted = task.status === 'completed';
  const dailyFull = dailyTasks.length >= dailyCap;
  const nowMs = useMinuteNow();
  const dueBadge = formatDueBadge(task.dueAt, task.dueLabel, nowMs);

  const categoryLabel =
    task.category === 'daily'
      ? 'Daily Priority'
      : task.category === 'project'
      ? 'Big Project'
      : 'Later';

  const cardShrinkError =
    shrinkError && shrinkError.taskId === task.id ? shrinkError : null;

  // In collapsed mode on Today, show only the single next actionable step
  const visibleSteps =
    !expanded && !isCompleted && nextStep ? [nextStep] : task.microSteps;
  const hiddenStepCount = Math.max(0, totalSteps - visibleSteps.length);

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStepLabel.trim();
    if (!cleaned) return;
    onAddStep(task.id, cleaned, newStepMins);
    setNewStepLabel('');
    setNewStepMins(5);
    setAddingStep(false);
    setExpanded(true);
  };

  const handleSaveTaskEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editTitle.trim();
    if (!cleaned) return;
    onUpdateTask(task.id, {
      title: cleaned,
      notes: editNotes.trim(),
      dueAt: fromDateTimeLocalInput(editDueAt),
      dueLabel: editDueAt ? undefined : task.dueLabel,
      recurrence: editRecurrence,
      energyLevel: editEnergy,
      timeBlock: editTimeBlock,
    });
    setEditingTask(false);
  };

  const startEditingTask = () => {
    setEditTitle(task.title);
    setEditNotes(task.notes);
    setEditDueAt(toDateTimeLocalInput(task.dueAt));
    setEditRecurrence(task.recurrence ?? 'none');
    setEditEnergy(task.energyLevel ?? 'steady');
    setEditTimeBlock(task.timeBlock ?? 'anytime');
    setMenuOpen(false);
    setEditingTask(true);
  };

  const handleSaveStepEdit = (e: React.FormEvent, stepId: string) => {
    e.preventDefault();
    const cleaned = editStepLabel.trim();
    if (!cleaned) return;
    onUpdateStep(task.id, stepId, cleaned, editStepMins);
    setEditingStepId(null);
  };

  return (
    <article
      className={`bg-paper border border-stone-border rounded-xl p-5 transition-colors duration-150 ${
        isCompleted ? 'opacity-80' : ''
      }`}
    >
      {/* Header row or Inline Task Editor */}
      {editingTask ? (
        <form onSubmit={handleSaveTaskEdit} className="space-y-3 pb-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sage">Editing Task</span>
            <button
              type="button"
              onClick={() => setEditingTask(false)}
              className="p-1 text-umber hover:text-ink rounded"
              aria-label="Cancel editing task"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            required
            placeholder="Task title"
            className="w-full px-3 py-2 text-sm font-semibold bg-cream border border-stone-border rounded-lg text-ink"
          />
          <input
            type="text"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            placeholder="Notes or helpful reminder (optional)"
            className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
          />
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-umber">
              Complete by (date &amp; time)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="datetime-local"
                value={editDueAt}
                onChange={(e) => setEditDueAt(e.target.value)}
                aria-label="Complete by date and time"
                className="flex-1 min-w-[190px] px-3 py-2 text-xs font-mono bg-cream border border-stone-border rounded-lg text-ink"
              />
              <button
                type="button"
                onClick={() => setEditDueAt(toDateTimeLocalInput(getQuickDeadlineIso('today-5pm')))}
                className="px-2 py-1.5 rounded-md bg-linen text-[11px] font-medium text-ink hover:bg-sage-soft hover:text-sage-dark"
              >
                Today 17:00
              </button>
              <button
                type="button"
                onClick={() => setEditDueAt(toDateTimeLocalInput(getQuickDeadlineIso('tomorrow-noon')))}
                className="px-2 py-1.5 rounded-md bg-linen text-[11px] font-medium text-ink hover:bg-sage-soft hover:text-sage-dark"
              >
                Tomorrow 12:00
              </button>
              <button
                type="button"
                onClick={() => setEditDueAt(toDateTimeLocalInput(getQuickDeadlineIso('in-3-days')))}
                className="px-2 py-1.5 rounded-md bg-linen text-[11px] font-medium text-ink hover:bg-sage-soft hover:text-sage-dark"
              >
                +3d
              </button>
              {editDueAt && (
                <button
                  type="button"
                  onClick={() => setEditDueAt('')}
                  className="px-2 py-1.5 text-[11px] text-umber hover:text-clay"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={editTimeBlock}
              onChange={(e) => setEditTimeBlock(e.target.value as TimeBlock)}
              aria-label="Time of day"
              className="px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink"
            >
              <option value="anytime">Time: Anytime</option>
              <option value="morning">Time: Morning</option>
              <option value="afternoon">Time: Afternoon</option>
              <option value="evening">Time: Evening</option>
            </select>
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
              <option value="none">One-time task</option>
              <option value="daily">Repeats daily</option>
              <option value="weekdays">Repeats weekdays</option>
              <option value="weekly">Repeats weekly</option>
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingTask(false)}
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
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-umber tabular-nums">
              <span
                className={
                  task.category === 'project'
                    ? 'text-clay font-semibold'
                    : task.category === 'daily'
                    ? 'text-sage font-semibold'
                    : 'font-medium'
                }
              >
                {categoryLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{task.estimatedMinutes} min</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {completedSteps}/{totalSteps} steps
              </span>

              {task.timeBlock && task.timeBlock !== 'anytime' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-linen text-[11px] font-medium text-ink">
                  <Clock className="w-3 h-3 text-sage" />
                  {TIME_BLOCK_LABELS[task.timeBlock]}
                </span>
              )}

              {task.energyLevel && task.energyLevel !== 'steady' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-linen text-[11px] font-medium text-umber">
                  {task.energyLevel === 'low' ? (
                    <BatteryLow className="w-3 h-3 text-sage" />
                  ) : (
                    <Flame className="w-3 h-3 text-clay" />
                  )}
                  {ENERGY_LABELS[task.energyLevel]}
                </span>
              )}

              {task.recurrence && task.recurrence !== 'none' && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sage-soft text-[11px] font-medium text-sage-dark">
                  <Repeat className="w-3 h-3" />
                  {RECURRENCE_LABELS[task.recurrence]}
                </span>
              )}

              {dueBadge && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                    dueBadge.urgency === 'overdue'
                      ? 'bg-clay text-white'
                      : dueBadge.urgency === 'soon'
                      ? 'bg-ochre-soft text-ochre border border-ochre/30'
                      : 'bg-sage-soft text-sage-dark'
                  }`}
                >
                  <CalendarClock className="w-3 h-3" />
                  {dueBadge.text}
                </span>
              )}
            </div>

            <h3
              className={`font-display text-lg font-semibold mt-1 leading-snug ${
                isCompleted ? 'line-through text-umber' : 'text-ink'
              }`}
            >
              {task.title}
            </h3>

            {task.resumeNote && !isCompleted && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sage-soft/60 text-xs text-sage-dark">
                <Bookmark className="w-3 h-3 shrink-0" />
                <span>
                  <strong>Left off:</strong> {task.resumeNote}
                </span>
              </p>
            )}

            {task.notes && expanded && (
              <p className="text-sm text-umber mt-1.5 leading-relaxed">{task.notes}</p>
            )}
          </div>

          {/* Calm 2-Action Header: Primary CTA + Overflow Menu */}
          <div ref={menuRef} className="flex items-center gap-1.5 shrink-0 relative">
            {!isCompleted && (
              <button
                type="button"
                onClick={() => onStartFocus(task.id, nextStep?.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Start Focus</span>
              </button>
            )}

            {isCompleted && onReopenTask && (
              <button
                type="button"
                onClick={() => onReopenTask(task.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap shrink-0"
              >
                <span>Reopen</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMenuOpen((v) => !v);
                setShowSwapPicker(false);
                setConfirmDelete(false);
              }}
              aria-label={`More actions for ${task.title}`}
              aria-expanded={menuOpen}
              className="p-2 rounded-lg border border-stone-border text-umber hover:text-ink hover:bg-linen transition-colors shrink-0"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 z-30 w-56 bg-paper border border-stone-strong rounded-xl shadow-lg p-1.5 space-y-0.5 text-left"
              >
                {!isCompleted && task.category === 'later' && !dailyFull && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onChangeCategory(task.id, 'daily');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-sage" />
                    <span>Move to Today</span>
                  </button>
                )}

                {!isCompleted && task.category === 'later' && dailyFull && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setShowSwapPicker((v) => !v)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-sage" />
                    <span>Swap into Today...</span>
                  </button>
                )}

                {showSwapPicker && (
                  <div className="mx-1 my-1 p-1.5 rounded-lg bg-cream border border-stone-border space-y-1">
                    <p className="px-1.5 text-[11px] font-medium text-umber">
                      Swap with which Today task?
                    </p>
                    {dailyTasks.map((dt) => (
                      <button
                        key={dt.id}
                        type="button"
                        onClick={() => {
                          onSwapIntoDaily(task.id, dt.id);
                          setMenuOpen(false);
                          setShowSwapPicker(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md text-xs text-ink hover:bg-linen truncate"
                      >
                        {dt.title}
                      </button>
                    ))}
                  </div>
                )}

                {!isCompleted && task.category === 'daily' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onChangeCategory(task.id, 'later');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-umber" />
                    <span>Move to Later</span>
                  </button>
                )}

                {!isCompleted && task.category !== 'project' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onChangeCategory(task.id, 'project');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <FolderKanban className="w-3.5 h-3.5 text-clay" />
                    <span>Move to Big Projects</span>
                  </button>
                )}

                {!isCompleted && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={startEditingTask}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <Pencil className="w-3.5 h-3.5 text-umber" />
                    <span>Edit task details</span>
                  </button>
                )}

                {task.dueAt && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      downloadTaskIcs(task);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-sage" />
                    <span>Add to Calendar (.ics)</span>
                  </button>
                )}

                {!isCompleted && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExpanded(true);
                      setAddingStep(true);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-linen"
                  >
                    <Plus className="w-3.5 h-3.5 text-umber" />
                    <span>Add micro-step</span>
                  </button>
                )}

                <div className="my-1 border-t border-stone-border/70" />

                {confirmDelete ? (
                  <div className="flex items-center justify-between gap-1.5 px-2 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTask(task.id);
                        setMenuOpen(false);
                      }}
                      className="flex-1 py-1.5 rounded-md text-xs font-semibold bg-clay text-white hover:bg-clay-dark"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-1.5 rounded-md text-xs text-umber hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-clay hover:bg-clay-soft/60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete task</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Micro-Steps Checklist (single next step when collapsed, full list when expanded) */}
      <div className="mt-4 pt-3 border-t border-stone-border/80 divide-y divide-stone-border/50">
        {visibleSteps.map((step) => {
          const stepIndex = task.microSteps.findIndex((s) => s.id === step.id);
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
              className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => onToggleStep(task.id, step.id)}
                className="flex items-start gap-3 text-left flex-1 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 rounded"
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                    step.done
                      ? 'bg-sage border-sage text-white'
                      : isNextStep
                      ? 'border-sage bg-sage-soft/60 text-transparent'
                      : 'border-stone-strong bg-paper text-transparent hover:border-sage'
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
                    {isNextStep ? ' · Next step' : ''}
                  </span>
                </span>
              </button>

              {!step.done && !isCompleted && (
                <div className="flex items-center gap-0.5 shrink-0">
                  {expanded && stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => onMoveStep(task.id, step.id, 'up')}
                      title="Move step up"
                      aria-label="Move step up"
                      className="p-1.5 rounded-md text-umber hover:text-ink hover:bg-linen transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {expanded && stepIndex < task.microSteps.length - 1 && (
                    <button
                      type="button"
                      onClick={() => onMoveStep(task.id, step.id, 'down')}
                      title="Move step down"
                      aria-label="Move step down"
                      className="p-1.5 rounded-md text-umber hover:text-ink hover:bg-linen transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {expanded && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStepId(step.id);
                        setEditStepLabel(step.label);
                        setEditStepMins(step.minutes);
                      }}
                      title="Edit step"
                      aria-label="Edit step"
                      className="p-1.5 rounded-md text-umber hover:text-ink hover:bg-linen transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {expanded && task.microSteps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteStep(task.id, step.id)}
                      title="Remove micro-step"
                      aria-label="Remove micro-step"
                      className="p-1.5 rounded-md text-umber hover:text-clay hover:bg-clay-soft/50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <StuckRescuePopover
                    taskId={task.id}
                    stepId={step.id}
                    isBusy={isBusy || shrinkingStepId !== null}
                    accent="sage"
                    compact={!expanded}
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

      {/* Scoped inline AI error notice with 1-click offline fallback */}
      {cardShrinkError && (
        <div
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-clay-soft/50 border border-clay/25 text-xs"
          role="alert"
        >
          <span className="text-clay-dark font-medium">{cardShrinkError.message}</span>
          <button
            type="button"
            onClick={() =>
              onApplyLocalShrink(task.id, cardShrinkError.stepId, cardShrinkError.reason)
            }
            className="px-2.5 py-1 rounded-md bg-paper border border-stone-strong text-ink font-semibold hover:bg-linen whitespace-nowrap"
          >
            Use local breakdown
          </button>
        </div>
      )}

      {/* Expand/Collapse Footer + Add Step when expanded */}
      {!isCompleted && (totalSteps > 1 || expanded || addingStep) && (
        <div className="mt-2.5 pt-2.5 border-t border-stone-border/60">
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
            <div className="flex items-center justify-between gap-2">
              {totalSteps > 1 ? (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-umber hover:text-ink transition-colors py-0.5"
                >
                  {expanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Show only next step</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>
                        Show all {totalSteps} steps ({hiddenStepCount} more)
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <span />
              )}

              {expanded && (
                <button
                  type="button"
                  onClick={() => setAddingStep(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-umber hover:text-sage transition-colors py-0.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add step</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
