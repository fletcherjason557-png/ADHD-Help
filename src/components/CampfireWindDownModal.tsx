import { useEffect, useState } from 'react';
import { ArrowDown, CheckCircle2, Flame, Sparkles, Timer, X } from 'lucide-react';
import type { HeroProfile, Quest } from '../types';

interface CampfireWindDownModalProps {
  isOpen: boolean;
  hero: HeroProfile;
  unfinishedDailyQuests: Quest[];
  onClose: () => void;
  onParkToSide: (questId: string) => void;
  onCompleteWindDown: () => void;
}

export function CampfireWindDownModal({
  isOpen,
  hero,
  unfinishedDailyQuests,
  onClose,
  onParkToSide,
  onCompleteWindDown,
}: CampfireWindDownModalProps) {
  const [closedMessage, setClosedMessage] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setClosedMessage(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFinish = () => {
    onCompleteWindDown();
    setClosedMessage(true);
    window.setTimeout(() => {
      onClose();
    }, 1100);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="winddown-title"
        className="w-full max-w-xl max-h-[88vh] flex flex-col bg-paper border border-stone-border rounded-2xl shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-border bg-cream/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-ochre-soft text-ochre flex items-center justify-center shrink-0">
              <Flame className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 id="winddown-title" className="font-display text-xl font-semibold text-ink">
                Campfire Wind-Down
              </h2>
              <p className="text-xs text-umber">
                Celebrate what you touched today and release the rest without guilt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Campfire Wind-Down"
            className="p-2 -mr-2 rounded-lg text-umber hover:text-ink hover:bg-linen transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {closedMessage ? (
            <div className="py-10 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-ochre mx-auto" />
              <h3 className="font-display text-2xl font-semibold text-ink">
                Day closed with kindness
              </h3>
              <p className="text-sm text-umber">
                Your progress is banked. Rest well—tomorrow’s board will be waiting calmly.
              </p>
            </div>
          ) : (
            <>
              {/* Today's Stats Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-cream border border-stone-border rounded-xl p-3.5 text-center">
                  <p className="font-mono text-lg font-semibold text-ochre tabular-nums">
                    +{hero.earnedTodayXp}
                  </p>
                  <p className="text-xs text-umber mt-0.5">XP Earned</p>
                </div>
                <div className="bg-cream border border-stone-border rounded-xl p-3.5 text-center">
                  <p className="font-mono text-lg font-semibold text-sage tabular-nums">
                    {hero.todayLog.length}
                  </p>
                  <p className="text-xs text-umber mt-0.5">Wins Logged</p>
                </div>
                <div className="bg-cream border border-stone-border rounded-xl p-3.5 text-center">
                  <p className="font-mono text-lg font-semibold text-ink tabular-nums">
                    {hero.focusMinutesToday}m
                  </p>
                  <p className="text-xs text-umber mt-0.5">Focus Time</p>
                </div>
              </div>

              {/* Ta-Da List */}
              <section className="space-y-2.5">
                <h3 className="font-display text-base font-semibold text-ink">
                  Today’s Ta-Da List
                </h3>
                {hero.todayLog.length === 0 ? (
                  <p className="text-sm text-umber bg-cream/70 border border-stone-border rounded-xl p-4">
                    Showing up and checking in still counts. Even rough or foggy days deserve a gentle close.
                  </p>
                ) : (
                  <ul className="bg-cream/60 border border-stone-border rounded-xl divide-y divide-stone-border/60 max-h-48 overflow-y-auto">
                    {hero.todayLog.map((entry) => (
                      <li key={entry.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <span className="flex items-center gap-2 text-ink min-w-0">
                          {entry.kind === 'sprint' ? (
                            <Timer className="w-3.5 h-3.5 text-sage shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-sage shrink-0" />
                          )}
                          <span className="truncate">{entry.label}</span>
                        </span>
                        {entry.minutes ? (
                          <span className="font-mono text-umber tabular-nums shrink-0">
                            {entry.minutes}m
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Guilt-Free Rollover */}
              <section className="space-y-2.5">
                <div>
                  <h3 className="font-display text-base font-semibold text-ink">
                    Guilt-Free Rollover ({unfinishedDailyQuests.length} remaining)
                  </h3>
                  <p className="text-xs text-umber mt-0.5">
                    Leave items in Today to carry over cleanly for tomorrow, or park them in Side Quests for breathing room.
                  </p>
                </div>

                {unfinishedDailyQuests.length === 0 ? (
                  <p className="text-xs text-sage-dark bg-sage-soft/70 border border-sage/20 rounded-xl px-4 py-3 font-medium">
                    Your Daily Priorities board is completely clear!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {unfinishedDailyQuests.map((q) => {
                      const doneCount = q.microSteps.filter((s) => s.done).length;
                      return (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-cream/60 border border-stone-border"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">{q.title}</p>
                            <p className="text-xs text-umber font-mono tabular-nums">
                              {doneCount}/{q.microSteps.length} steps touched · stays for tomorrow
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onParkToSide(q.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-stone-strong text-umber hover:text-ink hover:bg-linen transition-colors whitespace-nowrap shrink-0"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                            <span>Park in Side</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        {!closedMessage && (
          <div className="px-6 py-4 border-t border-stone-border bg-cream/60 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-umber hover:text-ink transition-colors"
            >
              Not yet
            </button>
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-sage text-white hover:bg-sage-dark transition-colors"
            >
              <Flame className="w-4 h-4" />
              <span>Close Today (+15 XP)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
