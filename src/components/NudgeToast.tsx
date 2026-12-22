import { useEffect, useState } from 'react';
import {
  ArrowDown,
  Bell,
  CheckCircle2,
  Clock,
  ListChecks,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import type { ActiveNudge, UndoAction } from '../types';

interface NudgeToastProps {
  nudge: ActiveNudge | null;
  onDismiss: () => void;
  onSnooze: () => void;
  onFocusNow: (taskId?: string, stepId?: string, presetMinutes?: number) => void;
  onShrinkStep?: (taskId: string, stepId: string) => void;
  onMoveToLater?: (taskId: string) => void;
  onUndo?: (action: UndoAction) => void;
  onOpenSettings?: () => void;
}

export function NudgeToast({
  nudge,
  onDismiss,
  onSnooze,
  onFocusNow,
  onShrinkStep,
  onMoveToLater,
  onUndo,
  onOpenSettings,
}: NudgeToastProps) {
  const [hovered, setHovered] = useState(false);

  const isTransient = nudge?.kind === 'done' || nudge?.kind === 'info';

  useEffect(() => {
    if (!nudge || !isTransient || hovered) return;
    const ms = nudge.undoAction ? 9000 : 6000;
    const timer = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(timer);
  }, [nudge, isTransient, hovered, onDismiss]);

  if (!nudge) return null;

  const isPassive = nudge.kind === 'done' || nudge.kind === 'info';
  const isListReminder = nudge.kind === 'list-reminder';
  const isStayOnTask = nudge.kind === 'stay-on-task';
  const isRestart = nudge.kind === 'restart';

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-5 right-4 sm:right-5 z-40 w-[370px] max-w-[calc(100vw-2rem)] bg-paper rounded-xl shadow-lg p-4 transition-all duration-200 border ${
        isRestart
          ? 'border-clay'
          : isStayOnTask
          ? 'border-sage'
          : 'border-stone-strong'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            isPassive
              ? 'bg-sage-soft text-sage'
              : isRestart
              ? 'bg-clay text-white'
              : isStayOnTask
              ? 'bg-sage text-white'
              : isListReminder
              ? 'bg-ochre-soft text-ochre'
              : 'bg-linen text-sage-dark'
          }`}
        >
          {isPassive ? (
            <CheckCircle2 className="w-4.5 h-4.5" />
          ) : isRestart ? (
            <RotateCw className="w-4.5 h-4.5" />
          ) : isStayOnTask ? (
            <Zap className="w-4.5 h-4.5" />
          ) : isListReminder ? (
            <ListChecks className="w-4.5 h-4.5" />
          ) : (
            <Bell className="w-4.5 h-4.5" />
          )}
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
          <p className="text-xs text-umber mt-1 leading-relaxed">{nudge.message}</p>

          {/* Undo action on completion / deletion toasts */}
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

          {/* Actionable Check-in / Idle / List Reminder / Stay-on-task / Restart Controls */}
          {!isPassive && (
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {isStayOnTask ? (
                <>
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Still on it</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onFocusNow(nudge.taskId, nudge.stepId, 5);
                      onDismiss();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
                  >
                    <Timer className="w-3.5 h-3.5" />
                    <span>Restart 5m</span>
                  </button>
                </>
              ) : isRestart ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onFocusNow(nudge.taskId, nudge.stepId, 2);
                      onDismiss();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Restart 2m Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onFocusNow(nudge.taskId, nudge.stepId, 5);
                      onDismiss();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
                  >
                    <Timer className="w-3.5 h-3.5" />
                    <span>Focus 5m</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onFocusNow(nudge.taskId, nudge.stepId, 5);
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>Focus 5 min</span>
                </button>
              )}

              {!isStayOnTask && !isRestart && nudge.taskId && nudge.stepId && onShrinkStep && (
                <button
                  type="button"
                  onClick={() => {
                    onShrinkStep(nudge.taskId!, nudge.stepId!);
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Shrink Step</span>
                </button>
              )}

              {nudge.offerPark && nudge.taskId && onMoveToLater && (
                <button
                  type="button"
                  onClick={() => {
                    onMoveToLater(nudge.taskId!);
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-border text-ink hover:bg-linen transition-colors whitespace-nowrap"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Move to Later</span>
                </button>
              )}

              <button
                type="button"
                onClick={onSnooze}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-umber hover:text-ink transition-colors whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{isStayOnTask || isRestart ? 'Snooze' : 'Snooze 15m'}</span>
              </button>

              {(isListReminder || isStayOnTask || isRestart) && onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-sage hover:text-sage-dark transition-colors whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Change frequency</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
