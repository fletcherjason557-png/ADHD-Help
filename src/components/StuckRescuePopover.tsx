import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Loader2, Scissors, Sparkles, Timer, Zap } from 'lucide-react';
import type { StuckReason } from '../types';

interface StuckRescuePopoverProps {
  taskId: string;
  stepId: string;
  isBusy: boolean;
  accent?: 'sage' | 'clay';
  compact?: boolean;
  onShrinkStep: (taskId: string, stepId: string) => void;
  onStuckRescue: (taskId: string, stepId: string, reason: StuckReason) => void;
  onQuickSprint: (taskId: string, stepId: string, minutes: number, modeLabel?: string) => void;
}

export function StuckRescuePopover({
  taskId,
  stepId,
  isBusy,
  accent = 'sage',
  compact = false,
  onShrinkStep,
  onStuckRescue,
  onQuickSprint,
}: StuckRescuePopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => onShrinkStep(taskId, stepId)}
        disabled={isBusy}
        title="Split this step into 3 tinier actions with AI"
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-umber hover:text-ink hover:bg-linen disabled:opacity-50 transition-colors whitespace-nowrap"
      >
        {isBusy ? (
          <>
            <Loader2 className={`w-3.5 h-3.5 animate-spin ${accent === 'clay' ? 'text-clay' : 'text-sage'}`} />
            <span>Working...</span>
          </>
        ) : (
          <>
            <Scissors className="w-3.5 h-3.5" />
            {!compact && <span>Shrink</span>}
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={isBusy}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Feeling stuck on this step? Get a tailored ADHD rescue"
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-umber hover:text-ink hover:bg-linen disabled:opacity-50 transition-colors whitespace-nowrap"
      >
        <HelpCircle className="w-3.5 h-3.5" />
        <span>Stuck?</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1.5 z-30 w-64 max-w-[calc(100vw-2rem)] bg-paper border border-stone-strong rounded-xl shadow-lg p-2 space-y-1 text-left"
        >
          <p className="px-2 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-umber">
            Why does this feel hard right now?
          </p>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onShrinkStep(taskId, stepId);
            }}
            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-linen transition-colors flex items-start gap-2.5"
          >
            <Scissors className="w-3.5 h-3.5 text-sage mt-0.5 shrink-0" />
            <div>
              <span className="block text-xs font-semibold text-ink">Too big / overwhelming</span>
              <span className="block text-[11px] text-umber">Split into 3 tiny physical steps</span>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onStuckRescue(taskId, stepId, 'unclear');
            }}
            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-linen transition-colors flex items-start gap-2.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-ochre mt-0.5 shrink-0" />
            <div>
              <span className="block text-xs font-semibold text-ink">Unclear where to start</span>
              <span className="block text-[11px] text-umber">AI writes an ugly first draft / checklist</span>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onQuickSprint(taskId, stepId, 2, 'Permission to do it badly · 2 min');
            }}
            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-linen transition-colors flex items-start gap-2.5"
          >
            <Timer className="w-3.5 h-3.5 text-clay mt-0.5 shrink-0" />
            <div>
              <span className="block text-xs font-semibold text-ink">Dreading it / perfectionism</span>
              <span className="block text-[11px] text-umber">2-min “permission to do it badly” timer</span>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onQuickSprint(taskId, stepId, 5, 'Short 5-Minute Start');
            }}
            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-linen transition-colors flex items-start gap-2.5"
          >
            <Zap className="w-3.5 h-3.5 text-sage mt-0.5 shrink-0" />
            <div>
              <span className="block text-xs font-semibold text-ink">Tedious / hard to engage</span>
              <span className="block text-[11px] text-umber">Start a bounded 5-minute focus timer</span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
