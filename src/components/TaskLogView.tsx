import { useMemo, useState } from 'react';
import { Clock, Plus, Repeat, Search, Sparkles } from 'lucide-react';
import type {
  EnergyLevel,
  RecurrenceRule,
  RoutineTemplate,
  ShrinkErrorState,
  StuckReason,
  Task,
  TaskCategory,
  TimeBlock,
} from '../types';
import { ROUTINE_TEMPLATES, isStaleLaterTask } from '../lib/store';
import {
  fromDateTimeLocalInput,
  getDeadlineUrgencyScore,
  getQuickDeadlineIso,
  toDateTimeLocalInput,
} from '../lib/dates';
import { useMinuteNow } from '../lib/useMinuteNow';
import { TaskCard } from './TaskCard';

interface TaskLogViewProps {
  tasks: Task[];
  dailyTasks: Task[];
  dailyCap: number;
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
  onRefreshStaleTask: (taskId: string) => void;
  onReopenTask: (taskId: string) => void;
  onCreateTask: (
    title: string,
    notes: string,
    category: TaskCategory,
    steps: string[],
    meta?: { dueLabel?: string; dueAt?: string; recurrence?: RecurrenceRule; energyLevel?: EnergyLevel; timeBlock?: TimeBlock }
  ) => void;
  onAddRoutineTemplate: (template: RoutineTemplate) => void;
  onOpenBrainDump: () => void;
}

type LogFilter = 'all' | 'daily' | 'project' | 'later' | 'completed';
type EnergyFilter = 'all' | EnergyLevel;
type SortMode = 'recent' | 'due' | 'shortest';

export function TaskLogView({
  tasks,
  dailyTasks,
  dailyCap,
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
  onRefreshStaleTask,
  onReopenTask,
  onCreateTask,
  onAddRoutineTemplate,
  onOpenBrainDump,
}: TaskLogViewProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [energyFilter, setEnergyFilter] = useState<EnergyFilter>('all');
  const [sortBy, setSortBy] = useState<'default' | 'due' | 'shortest'>('default');
  const [searchQuery, setSearchQuery] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [showRoutines, setShowRoutines] = useState(false);
  const [showStaleReview, setShowStaleReview] = useState(false);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState<TaskCategory>(dailyTasks.length < dailyCap ? 'daily' : 'later');
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>('steady');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');
  const [timeBlock, setTimeBlock] = useState<TimeBlock>('anytime');
  const [dueAtInput, setDueAtInput] = useState('');
  const [stepsText, setStepsText] = useState('');

  const nowMs = useMinuteNow();
  const staleLaterTasks = useMemo(
    () => tasks.filter((t) => isStaleLaterTask(t, nowMs)),
    [tasks, nowMs]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tasks.filter((task) => {
      if (filter === 'completed' && task.status !== 'completed') return false;
      if (filter !== 'completed' && filter !== 'all' && (task.status !== 'active' || task.category !== filter)) {
        return false;
      }
      if (filter === 'all' && task.status !== 'active') return false;

      if (energyFilter !== 'all' && (task.energyLevel ?? 'steady') !== energyFilter) {
        return false;
      }

      if (!q) return true;
      const inTitle = task.title.toLowerCase().includes(q);
      const inNotes = task.notes.toLowerCase().includes(q);
      const inSteps = task.microSteps.some((s) => s.label.toLowerCase().includes(q));
      return inTitle || inNotes || inSteps;
    });

    if (sortBy === 'due') {
      return [...list].sort((a, b) => {
        const sa = getDeadlineUrgencyScore(a, nowMs);
        const sb = getDeadlineUrgencyScore(b, nowMs);
        if (sa !== sb) return sa - sb;
        const ta = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
        const tb = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;
        return ta - tb;
      });
    }
    if (sortBy === 'shortest') {
      return [...list].sort((a, b) => a.estimatedMinutes - b.estimatedMinutes);
    }
    return list;
  }, [tasks, filter, energyFilter, searchQuery, sortBy, nowMs]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) return;
    const parsedSteps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    onCreateTask(
      cleaned,
      notes.trim(),
      category,
      parsedSteps.length > 0 ? parsedSteps : ['Spend 2 minutes starting this task'],
      {
        energyLevel,
        recurrence,
        timeBlock,
        dueAt: fromDateTimeLocalInput(dueAtInput),
      }
    );
    setTitle('');
    setNotes('');
    setDueAtInput('');
    setRecurrence('none');
    setTimeBlock('anytime');
    setEnergyLevel('steady');
    setStepsText('');
    setShowManualForm(false);
  };

  const tabs: { id: LogFilter; label: string }[] = [
    { id: 'all', label: 'All Active' },
    { id: 'daily', label: 'Daily' },
    { id: 'project', label: 'Big Projects' },
    { id: 'later', label: 'Later' },
    { id: 'completed', label: 'Completed' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            All Tasks
          </h1>
          <p className="text-sm text-umber mt-1">
            Every active task, recurring routine, big project, and completed item in one searchable view.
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
            <span>{showManualForm ? 'Close Form' : 'New Task'}</span>
          </button>
        </div>
      </div>

      {/* Gentle 14-Day Stale Backlog Pruning Banner */}
      {staleLaterTasks.length > 0 && (
        <section className="bg-ochre-soft/70 border border-ochre/30 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-ink">
              <Clock className="w-4 h-4 text-ochre shrink-0" />
              <span>
                <strong>{staleLaterTasks.length}</strong>{' '}
                {staleLaterTasks.length === 1 ? 'task has' : 'tasks have'} sat untouched in Later for 14+ days. Keep what still matters, or release the rest guilt-free.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowStaleReview((v) => !v)}
              className="text-xs font-semibold text-ink underline underline-offset-2 self-start sm:self-center whitespace-nowrap"
            >
              {showStaleReview ? 'Hide review' : 'Review stale items'}
            </button>
          </div>

          {showStaleReview && (
            <div className="space-y-2 pt-2 border-t border-ochre/20">
              {staleLaterTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-paper border border-stone-border text-xs"
                >
                  <span className="font-medium text-ink truncate flex-1 min-w-0">{t.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRefreshStaleTask(t.id)}
                      className="px-2.5 py-1 rounded-md border border-stone-strong text-ink hover:bg-linen font-medium"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(t.id)}
                      className="px-2.5 py-1 rounded-md text-clay hover:bg-clay-soft/60 font-semibold"
                    >
                      Release
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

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

      {/* Manual Task Form */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-ink">Add Task Manually</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="manual-task-title" className="block text-xs font-medium text-umber mb-1.5">
                Task Title
              </label>
              <input
                id="manual-task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Return library books"
                className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              />
            </div>

            <div>
              <label htmlFor="manual-task-category" className="block text-xs font-medium text-umber mb-1.5">
                Category
              </label>
              <select
                id="manual-task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="later">Later</option>
                <option value="daily">
                  Daily Priority{dailyTasks.length >= dailyCap ? ' — Today full' : ''}
                </option>
                <option value="project">Big Project</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label htmlFor="manual-task-timeblock" className="block text-xs font-medium text-umber mb-1.5">
                Time of Day
              </label>
              <select
                id="manual-task-timeblock"
                value={timeBlock}
                onChange={(e) => setTimeBlock(e.target.value as TimeBlock)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="anytime">Anytime</option>
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </select>
            </div>

            <div>
              <label htmlFor="manual-task-energy" className="block text-xs font-medium text-umber mb-1.5">
                Energy Needed
              </label>
              <select
                id="manual-task-energy"
                value={energyLevel}
                onChange={(e) => setEnergyLevel(e.target.value as EnergyLevel)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="low">Low Fog</option>
                <option value="steady">Steady</option>
                <option value="high">High Focus</option>
              </select>
            </div>

            <div>
              <label htmlFor="manual-task-recurrence" className="block text-xs font-medium text-umber mb-1.5">
                Recurrence
              </label>
              <select
                id="manual-task-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
                className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 space-y-1.5">
              <label htmlFor="manual-task-due" className="block text-xs font-medium text-umber">
                Complete by (date &amp; time, optional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="manual-task-due"
                  type="datetime-local"
                  value={dueAtInput}
                  onChange={(e) => setDueAtInput(e.target.value)}
                  className="flex-1 min-w-[200px] px-3.5 py-2 text-sm font-mono bg-cream border border-stone-border rounded-lg text-ink"
                />
                <button
                  type="button"
                  onClick={() => setDueAtInput(toDateTimeLocalInput(getQuickDeadlineIso('today-5pm')))}
                  className="px-2.5 py-2 rounded-lg bg-linen text-xs font-medium text-ink hover:bg-sage-soft hover:text-sage-dark whitespace-nowrap"
                >
                  Today 17:00
                </button>
                <button
                  type="button"
                  onClick={() => setDueAtInput(toDateTimeLocalInput(getQuickDeadlineIso('tomorrow-noon')))}
                  className="px-2.5 py-2 rounded-lg bg-linen text-xs font-medium text-ink hover:bg-sage-soft hover:text-sage-dark whitespace-nowrap"
                >
                  Tomorrow 12:00
                </button>
                <button
                  type="button"
                  onClick={() => setDueAtInput(toDateTimeLocalInput(getQuickDeadlineIso('in-3-days')))}
                  className="px-2.5 py-2 rounded-lg bg-linen text-xs font-medium text-ink hover:bg-sage-soft hover:text-sage-dark whitespace-nowrap"
                >
                  +3 days
                </button>
                {dueAtInput && (
                  <button
                    type="button"
                    onClick={() => setDueAtInput('')}
                    className="px-2 py-2 text-xs text-umber hover:text-clay whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="manual-task-notes" className="block text-xs font-medium text-umber mb-1.5">
              Notes (optional)
            </label>
            <input
              id="manual-task-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any helpful context so Future You remembers why this matters"
              className="w-full px-3.5 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
            />
          </div>

          <div>
            <label htmlFor="manual-task-steps" className="block text-xs font-medium text-umber mb-1.5">
              Micro-steps (one per line)
            </label>
            <textarea
              id="manual-task-steps"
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
              Save Task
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
              placeholder="Search tasks or steps..."
              aria-label="Search tasks"
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-paper border border-stone-border rounded-lg text-ink placeholder:text-umber/70"
            />
          </div>
        </div>

        {/* Energy & Sort Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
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

          <div className="flex items-center gap-1.5">
            <span className="text-umber">Sort:</span>
            <button
              type="button"
              onClick={() => setSortBy('default')}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                sortBy === 'default'
                  ? 'bg-sage-soft border-sage/40 text-sage-dark font-semibold'
                  : 'bg-paper border-stone-border text-umber hover:text-ink'
              }`}
            >
              Default
            </button>
            <button
              type="button"
              onClick={() => setSortBy('due')}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                sortBy === 'due'
                  ? 'bg-clay-soft border-clay/40 text-clay-dark font-semibold'
                  : 'bg-paper border-stone-border text-umber hover:text-ink'
              }`}
            >
              Soonest Due
            </button>
            <button
              type="button"
              onClick={() => setSortBy('shortest')}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                sortBy === 'shortest'
                  ? 'bg-ochre-soft border-ochre/40 text-ochre font-semibold'
                  : 'bg-paper border-stone-border text-umber hover:text-ink'
              }`}
            >
              Shortest First
            </button>
          </div>
        </div>
      </div>

      {/* Results List */}
      {filteredTasks.length === 0 ? (
        <div className="bg-paper border border-stone-border rounded-xl p-10 text-center">
          <h2 className="font-display text-xl font-semibold text-ink">
            No tasks match this view
          </h2>
          <p className="text-sm text-umber mt-1 max-w-md mx-auto">
            {searchQuery || energyFilter !== 'all'
              ? 'Try clearing your filters, or add a new task.'
              : filter === 'completed'
              ? 'Completed tasks will appear here as a record of everything you finished.'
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
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              dailyTasks={dailyTasks}
              dailyCap={dailyCap}
              defaultCollapsed={false}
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
              onStartFocus={onStartFocus}
              onChangeCategory={onChangeCategory}
              onSwapIntoDaily={onSwapIntoDaily}
              onDeleteTask={onDeleteTask}
              onReopenTask={onReopenTask}
            />
          ))}
        </div>
      )}
    </div>
  );
}
