import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { ChimeStyle, FocusState, Quest } from '../types';
import { playSoftChime } from '../lib/audio';

interface FocusSanctuaryViewProps {
  focus: FocusState;
  activeQuests: Quest[];
  chimeStyle: ChimeStyle;
  halfwayChime: boolean;
  onToggleRun: () => void;
  onReset: () => void;
  onSetDurationMinutes: (minutes: number) => void;
  onSelectQuestStep: (questId: string, stepId?: string) => void;
  onCompleteCurrentStep: (questId: string, stepId: string) => void;
  onToggleHalfwayChime: () => void;
  onChangeChimeStyle: (style: ChimeStyle) => void;
}

const PRESETS = [
  { minutes: 5, label: '5 min', hint: 'Just Start' },
  { minutes: 15, label: '15 min', hint: 'Sprint' },
  { minutes: 25, label: '25 min', hint: 'Focus' },
  { minutes: 45, label: '45 min', hint: 'Deep' },
];

export function FocusSanctuaryView({
  focus,
  activeQuests,
  chimeStyle,
  halfwayChime,
  onToggleRun,
  onReset,
  onSetDurationMinutes,
  onSelectQuestStep,
  onCompleteCurrentStep,
  onToggleHalfwayChime,
  onChangeChimeStyle,
}: FocusSanctuaryViewProps) {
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

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="pb-6 border-b border-stone-border">
        <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
          Visual Focus Countdown
        </h1>
        <p className="text-sm text-umber mt-1 max-w-xl">
          Make passing time visible and gentle. Finish a sprint to earn a{' '}
          <span className="font-mono text-ochre font-medium">+25 XP</span> focus bonus with a soft chime.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Radial Countdown Clock */}
        <section
          aria-label="Focus countdown timer"
          className="lg:col-span-7 bg-paper border border-stone-border rounded-xl p-6 sm:p-8 flex flex-col items-center text-center"
        >
          {/* Duration Presets */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 p-1 bg-linen rounded-lg mb-8">
            {PRESETS.map((preset) => {
              const active = focus.durationSeconds === preset.minutes * 60;
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => onSetDurationMinutes(preset.minutes)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-paper text-ink shadow-xs' : 'text-umber hover:text-ink'
                  }`}
                >
                  {preset.label} · {preset.hint}
                </button>
              );
            })}
          </div>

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
                stroke={isFinalStretch ? '#B95D3B' : '#3F6B54'}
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
                  isFinalStretch ? 'text-clay' : 'text-umber'
                }`}
              >
                {focus.remainingSeconds === 0
                  ? 'Sprint complete'
                  : focus.isRunning
                  ? isFinalStretch
                    ? 'Final stretch'
                    : 'Focusing steadily'
                  : 'Ready when you are'}
              </span>
            </div>
          </div>

          {/* Primary Timer Controls */}
          <div className="flex items-center justify-center gap-3 mt-8">
            <button
              type="button"
              onClick={onToggleRun}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors duration-150 whitespace-nowrap"
            >
              {focus.isRunning ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pause Timer</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>{focus.remainingSeconds < focus.durationSeconds && focus.remainingSeconds > 0 ? 'Resume Focus' : 'Start Focus'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Reset countdown timer"
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-sm font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>
        </section>

        {/* Right Column: Single-Task Anchor & Sound Preferences */}
        <div className="lg:col-span-5 space-y-6">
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
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onCompleteCurrentStep(selectedQuest.id, selectedStep.id)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sage-soft text-sage-dark hover:bg-sage hover:text-white transition-colors duration-150"
                    >
                      <Check className="w-4 h-4" />
                      <span>Complete This Step (+15 XP)</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-sage-dark font-medium pt-2">
                    Every micro-step on this quest is complete. Pick another quest above to keep rolling.
                  </p>
                )}
              </>
            )}
          </section>

          {/* Soft Chime Controls */}
          <section className="bg-paper border border-stone-border rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">Gentle Audio Cues</h2>
              {chimeStyle === 'mute' ? (
                <VolumeX className="w-4 h-4 text-umber" />
              ) : (
                <Volume2 className="w-4 h-4 text-sage" />
              )}
            </div>

            <div>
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
