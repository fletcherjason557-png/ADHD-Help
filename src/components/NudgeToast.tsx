import { useEffect, useState } from 'react';
import { ArrowDown, Award, Bell, Clock, RotateCcw, Scissors, Timer, X } from 'lucide-react';
import type { ActiveNudge, UndoAction } from '../types';

interface NudgeToastProps {
  nudge: ActiveNudge | null;
  onDismiss: () => void;
  onSnooze: () => void;
  onFocusNow: (questId?: string, stepId?: string) => void;
  onShrinkStep?: (questId: string, stepId: string) => void;
  onSwapToSide?: (questId: string) => void;
  onUndo?: (action: UndoAction) => void;
}

export function NudgeToast({
  nudge,
  onDismiss,
  onSnooze,
  onFocusNow,
  onShrinkStep,
  onSwapToSide,
  onUndo,
}: NudgeToastProps) {
  const [hovered, setHovered] = useState(false);

  const isTransient = nudge?.kind === 'celebration' || nudge?.kind === 'levelup' || nudge?.kind === 'info';

  useEffect(() => {
    if (!nudge || !isTransient || hovered) return;
    const ms = nudge.undoAction ? 9000 : 6500;
    const timer = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(timer);
  }, [nudge, isTransient, hovered, onDismiss]);

  if (!nudge) return null;

  const isCelebration = nudge.kind === 'levelup' || nudge.kind === 'celebration' || nudge.kind === 'info';

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="fixed bottom-20 lg:bottom-5 right-4 sm:right-5 z-40 w-[370px] max-w-[calc(100vw-2rem)] bg-paper border border-stone-strong rounded-xl shadow-lg p-4 transition-all duration-200"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            nudge.kind === 'levelup'
              ? 'bg-ochre-soft text-ochre'
              : nudge.kind === 'celebration' || nudge.kind === 'info'
              ? 'bg-sage-soft text-sage'
              : 'bg-linen text-sage-dark'
          }`}
        >
          {isCelebration ? <Award className="w-4.5 h-4.5" /> : <Bell className="w-4.5 h-4.5" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-sm font-semibold text-ink leading-snug">
              {nudge.title}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-1 -mr-1 -mt-1 text-umber hover:text-ink rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-umber mt-1 leading-relaxed">
            {nudge.message}
          </p>

          {/* Undo action on celebration / deletion toasts */}
          {nudge.undoAction && onUndo && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => {
                  onUndo(nudge.undoAction!);
                  onDismiss();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-strong text-ink hover:bg-linen transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{nudge.undoAction.label}</span>
              </button>
            </div>
          )}

          {/* Actionable Check-in / Idle Nudge Controls */}
          {!isCelebration && (
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => {
                  onFocusNow(nudge.questId, nudge.stepId);
                  onDismiss();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Focus 5 min</span>
              </button>

              {nudge.questId && nudge.stepId && onShrinkStep && (
                <button
                  type="button"
                  onClick={() => {
                    onShrinkStep(nudge.questId!, nudge.stepId!);
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Shrink Step</span>
                </button>
              )}

              {nudge.offerSwap && nudge.questId && onSwapToSide && (
                <button
                  type="button"
                  onClick={() => {
                    onSwapToSide(nudge.questId!);
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Park in Side</span>
                </button>
              )}

              <button
                type="button"
                onClick={onSnooze}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-umber hover:text-ink transition-colors whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Snooze 15m</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
