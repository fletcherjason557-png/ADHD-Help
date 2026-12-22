import { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  FlaskConical,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { ScienceFact, ScienceRewardState, UndoAction } from '../types';
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../lib/siri';

interface ScienceFactsRewardModalProps {
  reward: ScienceRewardState | null;
  loadingMore: boolean;
  refreshNotice: string | null;
  savedSparkIds: Set<string>;
  onToggleSaveSpark: (spark: ScienceFact) => void;
  onClose: () => void;
  onRefreshFacts: () => void;
  onUndo?: (action: UndoAction) => void;
}

export function ScienceFactsRewardModal({
  reward,
  loadingMore,
  refreshNotice,
  savedSparkIds,
  onToggleSaveSpark,
  onClose,
  onRefreshFacts,
  onUndo,
}: ScienceFactsRewardModalProps) {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const speechAvailable = isSpeechSynthesisSupported();

  useEffect(() => {
    if (!reward) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopSpeaking();
        setSpeakingId(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [reward, onClose]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  if (!reward) return null;

  const handleClose = () => {
    stopSpeaking();
    setSpeakingId(null);
    onClose();
  };

  const handleReadAll = () => {
    if (speakingId === 'all') {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const script = reward.facts
      .map((f, idx) => `Fact ${idx + 1}. ${f.year}, ${f.field}. ${f.title}. ${f.fact}`)
      .join(' ');
    const started = speakText(script, () => setSpeakingId(null));
    if (started) setSpeakingId('all');
  };

  const handleReadOne = (factId: string, text: string) => {
    if (speakingId === factId) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const started = speakText(text, () => setSpeakingId(null));
    if (started) setSpeakingId(factId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="science-reward-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-paper border border-stone-strong rounded-2xl shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-stone-border bg-ochre-soft/45 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sage-soft border border-sage/20 flex items-center justify-center shrink-0 mt-0.5">
              <FlaskConical className="w-5 h-5 text-sage" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage-soft text-[11px] font-semibold text-sage-dark">
                  <CheckCircle2 className="w-3 h-3" />
                  {reward.completedWholeTask ? 'Task Complete · 3 Sharp Sparks' : 'Mini-Task Complete · 3 Sharp Sparks'}
                </span>
                {reward.stepLabel && (
                  <span className="text-xs text-umber truncate max-w-[260px]">
                    “{reward.stepLabel}”
                  </span>
                )}
              </div>
              <h2
                id="science-reward-title"
                className="font-display text-xl sm:text-2xl font-semibold text-ink leading-tight"
              >
                Your Reward: 3 Sharp Sparks
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {speechAvailable && (
              <button
                type="button"
                onClick={handleReadAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen transition-colors whitespace-nowrap"
              >
                {speakingId === 'all' ? (
                  <>
                    <Square className="w-3 h-3 fill-current text-clay" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-sage" />
                    <span className="hidden sm:inline">Read Aloud</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close reward sparks"
              className="p-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 3 Sharp Spark Cards */}
        <div className="p-6 overflow-y-auto space-y-3.5 flex-1">
          {reward.facts.map((item, index) => {
            const cat = item.category ?? 'Science';
            const isSaved = savedSparkIds.has(item.id);
            const catBadgeClass =
              cat === 'History'
                ? 'bg-ochre-soft text-ochre border border-ochre/25'
                : cat === 'Philosophy'
                ? 'bg-clay-soft text-clay-dark border border-clay/25'
                : 'bg-sage-soft text-sage-dark border border-sage/25';
            return (
              <article
                key={item.id}
                className="p-4 rounded-xl bg-cream border border-stone-border flex items-start gap-3.5"
              >
                <span className="w-7 h-7 rounded-lg bg-paper border border-stone-strong font-mono text-xs font-semibold text-sage-dark flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {index + 1}
                </span>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${catBadgeClass}`}>
                      {cat}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-paper border border-stone-border font-mono text-[11px] font-medium text-ink tabular-nums">
                      {item.year}
                    </span>
                    <span className="text-[11px] font-medium text-umber">
                      {item.field}
                    </span>
                    {item.source === 'ai' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sage-soft text-[11px] font-medium text-sage-dark">
                        <Sparkles className="w-3 h-3" />
                        AI Fresh
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-base font-semibold text-ink leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm text-umber leading-relaxed">{item.fact}</p>
                </div>

                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleSaveSpark(item)}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? 'Remove from Saved Sparks' : `Save spark ${index + 1}`}
                    title={isSaved ? 'Saved — click to remove' : 'Save to favourites'}
                    className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border transition-colors ${
                      isSaved
                        ? 'text-ochre bg-ochre-soft border-ochre/35'
                        : 'text-umber border-transparent hover:text-ink hover:bg-linen'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                  </button>

                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        handleReadOne(item.id, `${cat}. ${item.year}, ${item.field}. ${item.title}. ${item.fact}`)
                      }
                      aria-label={speakingId === item.id ? 'Stop reading spark' : `Read spark ${index + 1} aloud`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors"
                    >
                      {speakingId === item.id ? (
                        <Square className="w-3.5 h-3.5 fill-current text-clay" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}

          {refreshNotice && (
            <p className="text-xs text-umber italic pt-1" role="status">
              {refreshNotice}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-border bg-cream/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {reward.undoAction && onUndo && (
              <button
                type="button"
                onClick={() => {
                  onUndo(reward.undoAction!);
                  handleClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-stone-strong text-ink hover:bg-linen transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{reward.undoAction.label}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setSpeakingId(null);
                onRefreshFacts();
              }}
              disabled={loadingMore}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-stone-strong bg-paper text-ink hover:bg-linen disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {loadingMore ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sage" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-sage" />
              )}
              <span>3 More Sparks</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="px-5 py-2 rounded-lg text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors whitespace-nowrap"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
}
