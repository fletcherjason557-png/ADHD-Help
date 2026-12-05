import { useState } from 'react';
import {
  Check,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type {
  AmbientSound,
  ChimeStyle,
  FocusState,
  Quest,
  ShrinkErrorState,
  StuckReason,
} from '../types';
import { playSoftChime } from '../lib/audio';
import { StuckRescuePopover } from './StuckRescuePopover';

interface FocusSanctuaryViewProps {
  focus: FocusState;
  activeQuests: Quest[];
  dopamineMenu: string[];
  sprintXpBonus: number;
  chimeStyle: ChimeStyle;
  halfwayChime: boolean;
  ambientSound: AmbientSound;
  ambientVolume: number;
  shrinkingStepId: string | null;
  shrinkError: ShrinkErrorState | null;
  onToggleRun: () => void;
  onReset: () => void;
  onSetDurationMinutes: (minutes: number) => void;
  onExtendMinutes: (minutes: number) => void;
  onStartBreak: (minutes: number, activity: string) => void;
  onEndBreak: () => void;
  onToggleZenMode: () => void;
  onSelectQuestStep: (questId: string, stepId?: string) => void;
  onCompleteCurrentStep: (questId: string, stepId: string, actualMinutes?: number) => void;
  onShrinkStep: (questId: string, stepId: string) => void;
  onStuckRescue: (questId: string, stepId: string, reason: StuckReason) => void;
  onQuickSprint: (questId: string, stepId: string, minutes: number, modeLabel?: string) => void;
  onParkDistraction: (thought: string) => void;
  onToggleHalfwayChime: () => void;
  onChangeChimeStyle: (style: ChimeStyle) => void;
  onChangeAmbientSound: (sound: AmbientSound) => void;
  onChangeAmbientVolume: (volume: number) => void;
}

const PRESETS = [
  { minutes: 2, label: '2m', hint: 'Tiny' },
  { minutes: 5, label: '5m', hint: 'Just Start' },
  { minutes: 15, label: '15m', hint: 'Sprint' },
  { minutes: 25, label: '25m', hint: 'Focus' },
  { minutes: 45, label: '45m', hint: 'Deep' },
];

const AMBIENT_OPTIONS: { id: AmbientSound; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'pink', label: 'Pink Noise' },
  { id: 'rain', label: 'Soft Rain' },
  { id: 'campfire', label: 'Campfire' },
];

export function FocusSanctuaryView({
  focus,
  activeQuests,
  dopamineMenu,
  sprintXpBonus,
  chimeStyle,
  halfwayChime,
  ambientSound,
  ambientVolume,
  shrinkingStepId,
  shrinkError,
  onToggleRun,
  onReset,
  onSetDurationMinutes,
  onExtendMinutes,
  onStartBreak,
  onEndBreak,
  onToggleZenMode,
  onSelectQuestStep,
  onCompleteCurrentStep,
  onShrinkStep,
  onStuckRescue,
  onQuickSprint,
  onParkDistraction,
  onToggleHalfwayChime,
  onChangeChimeStyle,
  onChangeAmbientSound,
  onChangeAmbientVolume,
}: FocusSanctuaryViewProps) {
  const [customMins, setCustomMins] = useState('');
  const [distractionText, setDistractionText] = useState('');
  const [parkedConfirm, setParkedConfirm] = useState<string | null>(null);
  const [selectedBreakActivity, setSelectedBreakActivity] = useState(
    dopamineMenu[0] ?? 'Drink a glass of water & stretch'
  );

  const selectedQuest =
    activeQuests.find((q) => q.id === focus.activeQuestId) ?? activeQuests[0] ?? null;

  const selectedStep =
    selectedQuest?.microSteps.find((s) => s.id === focus.activeStepId && !s.done) ??
    selectedQuest?.microSteps.find((s) => !s.done) ??
    null;

  const mins = Math.floor(focus.remainingSeconds / 60);
  const secs = focus.remainingSeconds % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const progressRatio =
    focus.durationSeconds > 0
      ? Math.max(0, Math.min(1, focus.remainingSeconds / focus.durationSeconds))
      : 0;
  const isFinalStretch = focus.remainingSeconds > 0 && progressRatio <= 0.2;
  const isBreak = focus.mode === 'break';
  const elapsedMins = Math.floor(focus.elapsedFocusSeconds / 60);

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

  const anchorShrinkError =
    selectedQuest && shrinkError && shrinkError.questId === selectedQuest.id
      ? shrinkError.message
      : null;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-stone-border">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            {isBreak ? 'Guided Break Ritual' : 'Visual Focus Countdown'}
          </h1>
          <p className="text-sm text-umber mt-1 max-w-xl">
            {isBreak
              ? 'Step away cleanly—a soft chime will call you back before doomscrolling can sneak in.'
              : (
                <>
                  Make passing time visible and gentle. Finish a sprint to earn a{' '}
                  <span className="font-mono text-ochre font-medium">+{sprintXpBonus} XP</span> focus bonus.
                </>
              )}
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
              <span>Break Ritual · {focus.activeBreakActivity || selectedBreakActivity}</span>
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
                stroke="#EFE9DD"
                strokeWidth="12"
              />
              <circle
                cx="130"
                cy="130"
                r={radius}
                fill="none"
                stroke={isBreak ? '#B58124' : isFinalStretch ? '#B95D3B' : '#3F6B54'}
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
                    : 'Sprint complete'
                  : focus.isRunning
                  ? isBreak
                    ? 'Recharging calmly'
                    : isFinalStretch
                    ? 'Final stretch'
                    : 'Focusing steadily'
                  : 'Ready when you are'}
              </span>
            </div>
          </div>

          {/* Virtual Body Double Quiet Presence */}
          {focus.isRunning && !isBreak && (
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-sage-soft/70 text-xs text-sage-dark">
              <Users className="w-3.5 h-3.5" />
              <span>
                Body-double active · Working quietly alongside you
                {elapsedMins > 0 ? ` (${elapsedMins}m in)` : ''}
              </span>
            </div>
          )}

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
                onClick={onEndBreak}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
              >
                <span>Back to Focus</span>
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

          {/* Post-Sprint Guided Break & Dopamine Menu Card */}
          {!isBreak && focus.remainingSeconds === 0 && (
            <div className="w-full mt-7 pt-6 border-t border-stone-border text-left space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-ochre" />
                <h2 className="font-display text-base font-semibold text-ink">
                  Sprint finished! Take a bounded Dopamine Break?
                </h2>
              </div>
              <p className="text-xs text-umber">
                Pick one quick reset so your break feels good and brings you back gently:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {dopamineMenu.map((item) => {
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
          )}
        </section>

        {/* Right Column: Single-Task Anchor, Distraction Parking Lot & Audio/Ambient Controls */}
        <div className="lg:col-span-5 space-y-5">
          {/* Active Quest & Single Micro-Step Anchor */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">Current Anchor</h2>
              <span className="text-xs text-umber">Single-step view</span>
            </div>

            {activeQuests.length === 0 ? (
              <p className="text-sm text-umber">
                No active quests right now. You can still run an open focus sprint, or add a quest from Today.
              </p>
            ) : (
              <>
                <div>
                  <label htmlFor="focus-quest-select" className="block text-xs font-medium text-umber mb-1.5">
                    Focusing on quest
                  </label>
                  <select
                    id="focus-quest-select"
                    value={selectedQuest?.id ?? ''}
                    onChange={(e) => onSelectQuestStep(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-cream border border-stone-border rounded-lg text-ink"
                  >
                    {activeQuests.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedQuest && selectedStep ? (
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
                            selectedQuest.id,
                            selectedStep.id,
                            focus.elapsedFocusSeconds >= 45
                              ? Math.max(1, Math.round(focus.elapsedFocusSeconds / 60))
                              : undefined
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage-soft text-sage-dark hover:bg-sage hover:text-white transition-colors duration-150 whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        <span>Complete Step (+15 XP)</span>
                      </button>

                      <StuckRescuePopover
                        questId={selectedQuest.id}
                        stepId={selectedStep.id}
                        isBusy={shrinkingStepId !== null}
                        accent="sage"
                        onShrinkStep={onShrinkStep}
                        onStuckRescue={onStuckRescue}
                        onQuickSprint={onQuickSprint}
                      />
                    </div>

                    {anchorShrinkError && (
                      <p className="text-xs text-clay font-medium" role="alert">
                        {anchorShrinkError}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-sage-dark font-medium pt-2">
                    Every micro-step on this quest is complete. Pick another quest above to keep rolling.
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
              Pop-up thought mid-sprint? Drop it here so it saves to Side Quests without breaking your flow.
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
                Parked “{parkedConfirm}” safely in Side Quests.
              </p>
            )}
          </section>

          {/* Ambient Soundscapes + Soft Chime Controls */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">Focus Soundscapes & Cues</h2>
              {chimeStyle === 'mute' && ambientSound === 'off' ? (
                <VolumeX className="w-4 h-4 text-umber" />
              ) : (
                <Volume2 className="w-4 h-4 text-sage" />
              )}
            </div>

            {/* Ambient Noise Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-umber">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Waves className="w-3.5 h-3.5 text-sage" />
                  <span>Background soundscape</span>
                </span>
                {ambientSound !== 'off' && (
                  <span className="font-mono tabular-nums">{Math.round(ambientVolume * 100)}%</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AMBIENT_OPTIONS.map((opt) => {
                  const active = ambientSound === opt.id;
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
              {ambientSound !== 'off' && (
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
