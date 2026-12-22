import { useEffect, useState } from 'react';
import {
  BellOff,
  Bookmark,
  Check,
  Coffee,
  Gift,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import type {
  AmbientSound,
  ChimeStyle,
  FocusState,
  ShrinkErrorState,
  StuckReason,
  Task,
} from '../types';
import { playSoftChime } from '../lib/audio';
import { StuckRescuePopover } from './StuckRescuePopover';

interface FocusSanctuaryViewProps {
  focus: FocusState;
  activeTasks: Task[];
  breakMenu: string[];
  chimeStyle: ChimeStyle;
  halfwayChime: boolean;
  ambientSound: AmbientSound;
  ambientVolume: number;
  isAmbientPlaying: boolean;
  stayOnTaskEnabled: boolean;
  stayOnTaskIntervalMinutes: number;
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
  onToggleRun: () => void;
  onReset: () => void;
  onSetDurationMinutes: (minutes: number) => void;
  onExtendMinutes: (minutes: number) => void;
  onStartBreak: (minutes: number, activity: string) => void;
  onEndBreakAndResume: (autoRun: boolean) => void;
  onDismissCheckIn: () => void;
  onSetIntention: (intention: string) => void;
  onSetAfterReward: (reward: string) => void;
  onSaveResumeNote: (taskId: string, note: string) => void;
  onToggleZenMode: () => void;
  onToggleQuietSprint: () => void;
  onSelectTaskStep: (taskId: string, stepId?: string) => void;
  onCompleteCurrentStep: (taskId: string, stepId: string, actualMinutes?: number) => void;
  onShrinkStep: (taskId: string, stepId: string) => void;
  onStuckRescue: (taskId: string, stepId: string, reason: StuckReason) => void;
  onApplyLocalShrink: (taskId: string, stepId: string, reason?: StuckReason) => void;
  onQuickSprint: (taskId: string, stepId: string, minutes: number, modeLabel?: string) => void;
  onParkDistraction: (thought: string) => void;
  onToggleHalfwayChime: () => void;
  onChangeChimeStyle: (style: ChimeStyle) => void;
  onChangeAmbientSound: (sound: AmbientSound) => void;
  onChangeAmbientVolume: (volume: number) => void;
  onChangeStayOnTask: (enabled: boolean, intervalMinutes?: number) => void;
}

const PRESETS = [
  { minutes: 2, label: '2m', hint: 'Tiny' },
  { minutes: 5, label: '5m', hint: 'Just Start' },
  { minutes: 15, label: '15m', hint: 'Short' },
  { minutes: 25, label: '25m', hint: 'Focus' },
  { minutes: 45, label: '45m', hint: 'Deep' },
];

const AMBIENT_OPTIONS: { id: AmbientSound; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'pink', label: 'Pink Noise' },
  { id: 'rain', label: 'Soft Rain' },
  { id: 'campfire', label: 'Fireplace' },
];

export function FocusSanctuaryView({
  focus,
  activeTasks,
  breakMenu,
  chimeStyle,
  halfwayChime,
  ambientSound,
  ambientVolume,
  isAmbientPlaying,
  stayOnTaskEnabled,
  stayOnTaskIntervalMinutes,
  shrinkingStepId,
  shrinkError,
  onToggleRun,
  onReset,
  onSetDurationMinutes,
  onExtendMinutes,
  onStartBreak,
  onEndBreakAndResume,
  onDismissCheckIn,
  onSetIntention,
  onSetAfterReward,
  onSaveResumeNote,
  onToggleZenMode,
  onToggleQuietSprint,
  onSelectTaskStep,
  onCompleteCurrentStep,
  onShrinkStep,
  onStuckRescue,
  onApplyLocalShrink,
  onQuickSprint,
  onParkDistraction,
  onToggleHalfwayChime,
  onChangeChimeStyle,
  onChangeAmbientSound,
  onChangeAmbientVolume,
  onChangeStayOnTask,
}: FocusSanctuaryViewProps) {
  const [customMins, setCustomMins] = useState('');
  const [distractionText, setDistractionText] = useState('');
  const [parkedConfirm, setParkedConfirm] = useState<string | null>(null);
  const [selectedBreakActivity, setSelectedBreakActivity] = useState(
    breakMenu[0] ?? 'Drink a glass of water & stretch'
  );
  const [checkInProgressNote, setCheckInProgressNote] = useState('');
  const [breadcrumbInput, setBreadcrumbInput] = useState('');
  const [breadcrumbSaved, setBreadcrumbSaved] = useState(false);

  const selectedTask =
    activeTasks.find((t) => t.id === focus.activeTaskId) ?? activeTasks[0] ?? null;

  const selectedStep =
    selectedTask?.microSteps.find((s) => s.id === focus.activeStepId && !s.done) ??
    selectedTask?.microSteps.find((s) => !s.done) ??
    null;

  // Keep selectedBreakActivity synced if breakMenu is edited in Settings
  useEffect(() => {
    if (breakMenu.length > 0 && !breakMenu.includes(selectedBreakActivity)) {
      setSelectedBreakActivity(breakMenu[0]);
    }
  }, [breakMenu, selectedBreakActivity]);

  // Sync breadcrumb input when selectedTask changes
  useEffect(() => {
    setBreadcrumbInput(selectedTask?.resumeNote ?? '');
    setBreadcrumbSaved(false);
  }, [selectedTask?.id, selectedTask?.resumeNote]);

  const mins = Math.floor(focus.remainingSeconds / 60);
  const secs = focus.remainingSeconds % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const progressRatio =
    focus.durationSeconds > 0
      ? Math.max(0, Math.min(1, focus.remainingSeconds / focus.durationSeconds))
      : 0;
  const isFinalStretch = focus.remainingSeconds > 0 && progressRatio <= 0.2;
  const isBreak = focus.mode === 'break';

  // Accurate wall-clock elapsed minutes (never double-counted)
  const liveSessionSec =
    focus.isRunning && focus.mode === 'focus' && focus.sessionStartedAt
      ? Math.max(0, Math.floor((Date.now() - focus.sessionStartedAt) / 1000))
      : 0;
  const totalElapsedSeconds = focus.accumulatedFocusSeconds + liveSessionSec;
  const elapsedMins = Math.floor(totalElapsedSeconds / 60);

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.floor(Number(customMins));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 120) return;
    onSetDurationMinutes(parsed);
    setCustomMins('');
  };

  const handleParkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = distractionText.trim();
    if (!cleaned) return;
    onParkDistraction(cleaned);
    setDistractionText('');
    setParkedConfirm(cleaned);
    window.setTimeout(() => setParkedConfirm(null), 4000);
  };

  const handleSaveBreadcrumb = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    onSaveResumeNote(selectedTask.id, breadcrumbInput.trim());
    setBreadcrumbSaved(true);
    window.setTimeout(() => setBreadcrumbSaved(false), 2500);
  };

  const anchorShrinkError =
    selectedTask && shrinkError && shrinkError.taskId === selectedTask.id
      ? shrinkError
      : null;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            {isBreak ? 'Guided Break' : 'Visual Focus Timer'}
          </h1>
          <p className="text-sm text-umber mt-1 max-w-xl">
            {isBreak
              ? 'Step away cleanly—a soft chime will bring you back right to where you paused.'
              : 'Make passing time visible with a drift-free radial timer, interruption breadcrumbs, and gentle audio cues.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleZenMode}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen transition-colors whitespace-nowrap self-start sm:self-end"
        >
          {focus.isZenMode ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit Zen Mode</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Zen Mode</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Radial Countdown Clock */}
        <section
          aria-label="Focus countdown timer"
          className="lg:col-span-7 bg-paper border border-stone-border rounded-xl p-6 sm:p-8 flex flex-col items-center text-center"
        >
          {/* Duration Presets + Custom input (hidden during active break) */}
          {!isBreak ? (
            <div className="flex flex-wrap items-center justify-center gap-2 mb-7">
              <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-linen rounded-lg">
                {PRESETS.map((preset) => {
                  const active = focus.durationSeconds === preset.minutes * 60;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() => onSetDurationMinutes(preset.minutes)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active ? 'bg-paper text-ink shadow-xs' : 'text-umber hover:text-ink'
                      }`}
                    >
                      {preset.label} · {preset.hint}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleApplyCustom} className="inline-flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={customMins}
                  onChange={(e) => setCustomMins(e.target.value)}
                  placeholder="Min"
                  aria-label="Custom focus minutes"
                  className="w-16 px-2.5 py-1.5 text-xs font-mono bg-cream border border-stone-border rounded-lg text-ink"
                />
                <button
                  type="submit"
                  disabled={!customMins}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen disabled:opacity-40"
                >
                  Set
                </button>
              </form>
            </div>
          ) : (
            <div className="mb-6 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-ochre-soft text-ochre text-xs font-semibold">
              <Coffee className="w-3.5 h-3.5" />
              <span>Break Reset · {focus.activeBreakActivity || selectedBreakActivity}</span>
            </div>
          )}

          {/* Tactile SVG Radial Time-Blindness Ring */}
          <div className="relative w-64 h-64 flex items-center justify-center">
            <svg
              className="w-full h-full -rotate-90"
              viewBox="0 0 260 260"
              aria-hidden="true"
            >
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke="var(--color-linen)"
                strokeWidth="12"
              />
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke={
                  isBreak
                    ? 'var(--color-ochre)'
                    : isFinalStretch
                    ? 'var(--color-clay)'
                    : 'var(--color-sage)'
                }
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="font-mono tabular-nums text-5xl font-semibold text-ink tracking-tight"
                aria-live="off"
              >
                {formattedClock}
              </span>
              <span
                className={`text-xs font-medium mt-2 ${
                  isBreak ? 'text-ochre' : isFinalStretch ? 'text-clay' : 'text-umber'
                }`}
              >
                {focus.remainingSeconds === 0
                  ? isBreak
                    ? 'Break complete'
                    : 'Session complete'
                  : focus.isRunning
                  ? isBreak
                    ? 'Recharging calmly'
                    : isFinalStretch
                    ? 'Final stretch'
                    : elapsedMins > 0
                    ? `Focusing · ${elapsedMins}m elapsed`
                    : 'Focusing steadily'
                  : 'Ready when you are'}
              </span>
            </div>
          </div>

          {/* Primary Timer Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-7">
            <button
              type="button"
              onClick={onToggleRun}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors duration-150 whitespace-nowrap"
            >
              {focus.isRunning ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>
                    {focus.remainingSeconds < focus.durationSeconds && focus.remainingSeconds > 0
                      ? 'Resume'
                      : isBreak
                      ? 'Start Break'
                      : 'Start Focus'}
                  </span>
                </>
              )}
            </button>

            {!isBreak && (focus.isRunning || focus.remainingSeconds === 0) && (
              <button
                type="button"
                onClick={() => onExtendMinutes(5)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold bg-sage-soft text-sage-dark hover:bg-sage/20 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>+5 min</span>
              </button>
            )}

            {isBreak ? (
              <button
                type="button"
                onClick={() => onEndBreakAndResume(true)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold bg-ink text-paper hover:bg-ink/90 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>Resume Task Now</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onReset}
                aria-label="Reset countdown timer"
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Inline Stay-On-Task Pulse Quick Selector + Quiet Sprint Toggle */}
          {!isBreak && (
            <div className="mt-5 pt-4 border-t border-stone-border/70 w-full space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-umber font-medium mr-1">
                  <Zap className="w-3.5 h-3.5 text-sage" />
                  <span>Stay-on-task pulse:</span>
                </span>
                {[
                  { label: 'Off', enabled: false, mins: stayOnTaskIntervalMinutes },
                  { label: '2m', enabled: true, mins: 2 },
                  { label: '5m', enabled: true, mins: 5 },
                  { label: '10m', enabled: true, mins: 10 },
                  { label: '15m', enabled: true, mins: 15 },
                ].map((opt) => {
                  const active = opt.enabled
                    ? stayOnTaskEnabled && stayOnTaskIntervalMinutes === opt.mins
                    : !stayOnTaskEnabled;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onChangeStayOnTask(opt.enabled, opt.enabled ? opt.mins : undefined)}
                      className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-sage text-white border-sage'
                          : 'bg-cream border-stone-border text-umber hover:text-ink'
                      } ${focus.quietSprint ? 'opacity-55' : ''}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}

                <span className="hidden sm:inline text-stone-strong px-0.5" aria-hidden="true">|</span>

                <button
                  type="button"
                  onClick={onToggleQuietSprint}
                  aria-pressed={Boolean(focus.quietSprint)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    focus.quietSprint
                      ? 'bg-ochre-soft text-ochre border-ochre/40'
                      : 'bg-cream border-stone-border text-umber hover:text-ink'
                  }`}
                >
                  <BellOff className="w-3 h-3" />
                  <span>{focus.quietSprint ? 'Quiet Sprint On' : 'Quiet Sprint'}</span>
                </button>
              </div>

              {focus.quietSprint && (
                <p className="text-[11px] text-ochre font-medium" role="status">
                  Stay-on-task pings are muted for this sprint only (your global setting stays unchanged).
                </p>
              )}
            </div>
          )}

          {/* Pre-Session Intention & After-Block Reward Pairing */}
          {!isBreak && focus.remainingSeconds > 0 && (
            <div className="w-full mt-5 pt-5 border-t border-stone-border/80 text-left space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="focus-intention"
                    className="flex items-center gap-1.5 text-xs font-medium text-umber mb-1"
                  >
                    <Target className="w-3.5 h-3.5 text-sage" />
                    <span>One-line intention (optional)</span>
                  </label>
                  <input
                    id="focus-intention"
                    type="text"
                    value={focus.intention ?? ''}
                    onChange={(e) => onSetIntention(e.target.value)}
                    placeholder="In this block I only need to..."
                    className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/65"
                  />
                </div>

                <div>
                  <label
                    htmlFor="focus-after-reward"
                    className="flex items-center gap-1.5 text-xs font-medium text-umber mb-1"
                  >
                    <Gift className="w-3.5 h-3.5 text-ochre" />
                    <span>After this block (reward pairing)</span>
                  </label>
                  <input
                    id="focus-after-reward"
                    type="text"
                    value={focus.afterReward ?? ''}
                    onChange={(e) => onSetAfterReward(e.target.value)}
                    placeholder="e.g., Fresh tea, stretch, 1 song..."
                    className="w-full px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/65"
                  />
                </div>
              </div>

              {breakMenu.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-umber mr-0.5">Quick pick:</span>
                  {breakMenu.slice(0, 3).map((item) => {
                    const active = focus.afterReward === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => onSetAfterReward(active ? '' : item)}
                        className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                          active
                            ? 'bg-ochre-soft border-ochre/40 text-ink font-semibold'
                            : 'bg-cream border-stone-border text-umber hover:text-ink'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 1-Click Context Re-Entry Card when Guided Break Ends */}
          {isBreak && focus.remainingSeconds === 0 && selectedTask && (
            <div className="w-full mt-7 pt-6 border-t border-stone-border text-left space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-sage">
                Ready to jump right back in?
              </p>
              <div className="p-3.5 rounded-xl bg-cream border border-stone-border space-y-1">
                <p className="text-sm font-semibold text-ink">{selectedTask.title}</p>
                {selectedStep && (
                  <p className="text-xs text-umber">Next step: {selectedStep.label}</p>
                )}
                {selectedTask.resumeNote && (
                  <p className="text-xs text-sage-dark font-medium pt-0.5">
                    Where you left off: “{selectedTask.resumeNote}”
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onEndBreakAndResume(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume Where I Left Off</span>
              </button>
            </div>
          )}

          {/* Real Post-Session Body-Double Check-In + Guided Break Picker */}
          {!isBreak && focus.remainingSeconds === 0 && (
            <div className="w-full mt-7 pt-6 border-t border-stone-border text-left space-y-5">
              {focus.afterReward && (
                <div className="px-4 py-3 rounded-xl bg-ochre-soft/75 border border-ochre/30 flex items-center gap-2.5 text-xs text-ink">
                  <Gift className="w-4 h-4 text-ochre shrink-0" />
                  <span>
                    <strong>Time for your after-block reset:</strong> {focus.afterReward}
                  </span>
                </div>
              )}

              {focus.awaitingCheckIn && selectedTask && selectedStep && (
                <div className="p-4 rounded-xl bg-sage-soft/60 border border-sage/25 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sage" />
                    <h2 className="font-display text-base font-semibold text-ink">
                      Quick Check-In: How did that {focus.lastCompletedMinutes ?? Math.max(1, Math.round(focus.durationSeconds / 60))}-min block go?
                    </h2>
                  </div>
                  <p className="text-xs text-umber">
                    Step: <strong className="text-ink">{selectedStep.label}</strong>
                  </p>
                  {focus.intention && (
                    <p className="text-xs text-sage-dark">
                      Intention: “{focus.intention}”
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onCompleteCurrentStep(
                          selectedTask.id,
                          selectedStep.id,
                          Math.max(1, Math.round(totalElapsedSeconds / 60) || focus.lastCompletedMinutes || 5)
                        );
                        onDismissCheckIn();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Finished this step</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onShrinkStep(selectedTask.id, selectedStep.id);
                        onDismissCheckIn();
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen"
                    >
                      Hit a snag — shrink step
                    </button>
                  </div>

                  {/* Save "where I left off" breadcrumb if still in progress */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (checkInProgressNote.trim()) {
                        onSaveResumeNote(selectedTask.id, checkInProgressNote.trim());
                      }
                      setCheckInProgressNote('');
                      onDismissCheckIn();
                    }}
                    className="flex items-center gap-2 pt-1"
                  >
                    <input
                      type="text"
                      value={checkInProgressNote}
                      onChange={(e) => setCheckInProgressNote(e.target.value)}
                      placeholder="Made partial progress? Jot where you left off..."
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-paper border border-stone-border rounded-lg text-ink"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 whitespace-nowrap"
                    >
                      Save Note
                    </button>
                  </form>
                </div>
              )}

              {/* Guided Break Menu */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Coffee className="w-4 h-4 text-ochre" />
                  <h2 className="font-display text-base font-semibold text-ink">
                    Take a bounded break?
                  </h2>
                </div>
                <p className="text-xs text-umber">
                  Pick one quick reset so your break feels restorative and brings you back right where you paused:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {breakMenu.map((item) => {
                    const chosen = selectedBreakActivity === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setSelectedBreakActivity(item)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                          chosen
                            ? 'bg-ochre-soft border-ochre/40 text-ink font-semibold'
                            : 'bg-cream border-stone-border text-umber hover:text-ink'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onStartBreak(3, selectedBreakActivity)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-ochre text-white hover:opacity-90"
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    <span>3-Min Guided Break</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartBreak(5, selectedBreakActivity)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen"
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    <span>5-Min Guided Break</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Current Anchor + Breadcrumb, Parking Lot & Soundscapes */}
        <div className="lg:col-span-5 space-y-5">
          {/* Active Task, Single Step Anchor & Interruption Breadcrumb */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">Current Anchor</h2>
              <span className="text-xs text-umber">Single-step view</span>
            </div>

            {activeTasks.length === 0 ? (
              <p className="text-sm text-umber">
                No active tasks right now. You can still run an open focus timer, or add a task from Today.
              </p>
            ) : (
              <>
                <div>
                  <label htmlFor="focus-task-select" className="block text-xs font-medium text-umber mb-1.5">
                    Focusing on task
                  </label>
                  <select
                    id="focus-task-select"
                    value={selectedTask?.id ?? ''}
                    onChange={(e) => onSelectTaskStep(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                  >
                    {activeTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedTask && selectedStep ? (
                  <div className="pt-3 border-t border-stone-border space-y-3">
                    <div>
                      <p className="text-xs font-medium text-umber">Only worry about this one step:</p>
                      <p className="text-base font-semibold text-ink mt-1 leading-snug">
                        {selectedStep.label}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-umber mt-1">
                        Estimated {selectedStep.minutes} min
                        {elapsedMins >= 1 ? ` · Elapsed ${elapsedMins}m` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onCompleteCurrentStep(
                            selectedTask.id,
                            selectedStep.id,
                            totalElapsedSeconds >= 45
                              ? Math.max(1, Math.round(totalElapsedSeconds / 60))
                              : undefined
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage-soft text-sage-dark hover:bg-sage hover:text-white transition-colors duration-150 whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        <span>Complete Step</span>
                      </button>

                      <StuckRescuePopover
                        taskId={selectedTask.id}
                        stepId={selectedStep.id}
                        isBusy={shrinkingStepId !== null}
                        accent="sage"
                        onShrinkStep={onShrinkStep}
                        onStuckRescue={onStuckRescue}
                        onQuickSprint={onQuickSprint}
                      />
                    </div>

                    {/* Interruption Recovery Breadcrumb */}
                    <form onSubmit={handleSaveBreadcrumb} className="pt-3 border-t border-stone-border/70 space-y-1.5">
                      <label htmlFor="focus-breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-umber">
                        <Bookmark className="w-3.5 h-3.5 text-sage" />
                        <span>Where I left off (for interruptions)</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="focus-breadcrumb"
                          type="text"
                          value={breadcrumbInput}
                          onChange={(e) => setBreadcrumbInput(e.target.value)}
                          placeholder="e.g., Finished paragraph 2, open Q3 sheet next..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/65"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen whitespace-nowrap"
                        >
                          Save
                        </button>
                      </div>
                      {breadcrumbSaved && (
                        <p className="text-[11px] text-sage-dark font-medium" role="status">
                          Breadcrumb saved—you’ll see it right here when you return.
                        </p>
                      )}
                    </form>

                    {anchorShrinkError && (
                      <div
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-clay-soft/50 border border-clay/25 text-xs"
                        role="alert"
                      >
                        <span className="text-clay-dark font-medium">{anchorShrinkError.message}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onApplyLocalShrink(
                              selectedTask.id,
                              anchorShrinkError.stepId,
                              anchorShrinkError.reason
                            )
                          }
                          className="px-2.5 py-1 rounded-md bg-paper border border-stone-strong text-ink font-semibold hover:bg-linen whitespace-nowrap"
                        >
                          Use local breakdown
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-sage-dark font-medium pt-2">
                    Every micro-step on this task is complete. Pick another task above when ready.
                  </p>
                )}
              </>
            )}
          </section>

          {/* Distraction Parking Lot */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 space-y-2.5">
            <h2 className="font-display text-base font-semibold text-ink">
              Distraction Parking Lot
            </h2>
            <p className="text-xs text-umber">
              Pop-up thought mid-session? Drop it here so it saves to Later without breaking your flow.
            </p>
            <form onSubmit={handleParkSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={distractionText}
                onChange={(e) => setDistractionText(e.target.value)}
                placeholder="Park a thought for later..."
                aria-label="Park a distracting thought"
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-cream border border-stone-border rounded-lg text-ink placeholder:text-umber/70"
              />
              <button
                type="submit"
                disabled={!distractionText.trim()}
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-ink text-paper hover:bg-ink/90 disabled:opacity-40 whitespace-nowrap"
              >
                Park
              </button>
            </form>
            {parkedConfirm && (
              <p className="text-xs text-sage-dark font-medium" role="status">
                Parked “{parkedConfirm}” safely in Later.
              </p>
            )}
          </section>

          {/* Ambient Soundscapes + Soft Chime Controls */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">Soundscapes & Audio Cues</h2>
              {chimeStyle === 'mute' && !isAmbientPlaying ? (
                <VolumeX className="w-4 h-4 text-umber" />
              ) : (
                <Volume2 className="w-4 h-4 text-sage" />
              )}
            </div>

            {/* Ambient Noise Selector (explicit session playback; never lies after page reload) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-umber">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Waves className="w-3.5 h-3.5 text-sage" />
                  <span>Background soundscape</span>
                </span>
                {isAmbientPlaying && (
                  <span className="font-mono tabular-nums text-sage-dark font-medium">
                    Playing · {Math.round(ambientVolume * 100)}%
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AMBIENT_OPTIONS.map((opt) => {
                  const active = (isAmbientPlaying ? ambientSound : 'off') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeAmbientSound(opt.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-sage-soft border-sage/40 text-sage-dark font-semibold'
                          : 'bg-cream border-stone-border text-umber hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {isAmbientPlaying && (
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={ambientVolume}
                  onChange={(e) => onChangeAmbientVolume(Number(e.target.value))}
                  aria-label="Ambient soundscape volume"
                  className="w-full accent-sage cursor-pointer"
                />
              )}
            </div>

            <div className="pt-3 border-t border-stone-border/70">
              <label htmlFor="focus-chime-style" className="block text-xs font-medium text-umber mb-1.5">
                Soft chime tone
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="focus-chime-style"
                  value={chimeStyle}
                  onChange={(e) => onChangeChimeStyle(e.target.value as ChimeStyle)}
                  className="flex-1 px-3 py-2 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                >
                  <option value="marimba">Warm Marimba</option>
                  <option value="bowl">Singing Bowl</option>
                  <option value="harp">Soft Harp Pluck</option>
                  <option value="mute">Muted (Visual only)</option>
                </select>
                <button
                  type="button"
                  onClick={() => playSoftChime(chimeStyle === 'mute' ? 'marimba' : chimeStyle, 'timerDone')}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  Preview
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 pt-2 border-t border-stone-border/70 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-ink">Halfway soft chime</span>
                <span className="block text-xs text-umber">
                  One gentle single note at 50% to ease time blindness.
                </span>
              </div>
              <input
                type="checkbox"
                checked={halfwayChime}
                onChange={onToggleHalfwayChime}
                className="w-4 h-4 accent-sage rounded"
              />
            </label>
          </section>
        </div>
      </div>
    </div>
  );
}
