import { Check, Loader2, Scissors, Shield, Timer } from 'lucide-react';
import type { Quest } from '../types';
import { ASSET_PATHS, calculateBossHp } from '../lib/rpg';
import { ResilientImage } from './ResilientImage';

interface BossEncounterPanelProps {
  boss: Quest;
  shrinkingStepId: string | null;
  shrinkError: string | null;
  onToggleStep: (questId: string, stepId: string) => void;
  onShrinkStep: (questId: string, stepId: string) => void;
  onStartFocus: (questId: string, stepId?: string) => void;
}

export function BossEncounterPanel({
  boss,
  shrinkingStepId,
  shrinkError,
  onToggleStep,
  onShrinkStep,
  onStartFocus,
}: BossEncounterPanelProps) {
  const { maxHp, currentHp } = calculateBossHp(boss);
  const hpPct = Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100)));
  const damagePerStep = Math.round(maxHp / Math.max(1, boss.microSteps.length));
  const nextStep = boss.microSteps.find((s) => !s.done);

  return (
    <section
      aria-label="Active Boss Battle"
      className="bg-paper border border-stone-border rounded-xl overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Handcrafted Boss Illustration */}
        <div className="md:col-span-4 bg-linen/70 border-b md:border-b-0 md:border-r border-stone-border relative min-h-[200px]">
          <ResilientImage
            src={ASSET_PATHS.bossCrest}
            alt="Mossy stone book guardian representing your active Boss task"
            className="w-full h-full object-cover"
            fallbackIcon="shield"
            fallbackLabel="Active Boss Encounter"
          />
        </div>

        {/* Boss Details & Strike List */}
        <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-umber tabular-nums">
                <Shield className="w-3.5 h-3.5 text-clay" />
                <span className="font-semibold text-clay">Active Boss Battle</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-ochre font-medium">+{boss.xpReward} XP</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">-{damagePerStep} HP per step</span>
              </div>

              <button
                type="button"
                onClick={() => onStartFocus(boss.id, nextStep?.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-clay text-white hover:bg-clay-dark transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Focus Next Strike</span>
              </button>
            </div>

            <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink mt-2 leading-tight">
              {boss.title}
            </h2>
            {boss.notes && (
              <p className="text-sm text-umber mt-1 leading-relaxed">{boss.notes}</p>
            )}

            {/* Boss HP Bar */}
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-xs mb-1.5">
                <span className="font-medium text-umber">Boss Health</span>
                <span className="font-mono tabular-nums font-semibold text-clay">
                  {currentHp} / {maxHp} HP
                </span>
              </div>
              <div
                className="w-full h-3 rounded-full bg-clay-soft overflow-hidden border border-clay/15"
                role="progressbar"
                aria-valuenow={currentHp}
                aria-valuemin={0}
                aria-valuemax={maxHp}
                aria-label="Boss health remaining"
              >
                <div
                  className="h-full bg-clay rounded-full transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${hpPct / 100})` }}
                />
              </div>
            </div>

            {/* Boss Micro-Steps */}
            <div className="mt-4 pt-3 border-t border-stone-border/80 divide-y divide-stone-border/50">
              {boss.microSteps.map((step) => {
                const isNext = nextStep?.id === step.id;
                const isShrinking = shrinkingStepId === step.id;
                return (
                  <div
                    key={step.id}
                    className="py-2.5 first:pt-1 last:pb-0 flex items-start justify-between gap-3 group"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleStep(boss.id, step.id)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          step.done
                            ? 'bg-clay border-clay text-white'
                            : isNext
                            ? 'border-clay bg-clay-soft text-transparent'
                            : 'border-stone-strong bg-paper text-transparent group-hover:border-clay'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm leading-snug ${
                            step.done ? 'line-through text-umber/75' : 'text-ink font-medium'
                          }`}
                        >
                          {step.label}
                        </span>
                        <span className="block text-xs text-umber font-mono tabular-nums mt-0.5">
                          {step.minutes} min · Deals {damagePerStep} HP
                          {isNext ? ' · Recommended first strike' : ''}
                        </span>
                      </span>
                    </button>

                    {!step.done && (
                      <button
                        type="button"
                        onClick={() => onShrinkStep(boss.id, step.id)}
                        disabled={shrinkingStepId !== null}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-umber hover:text-ink hover:bg-linen disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        {isShrinking ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-clay" />
                            <span>Shrinking...</span>
                          </>
                        ) : (
                          <>
                            <Scissors className="w-3.5 h-3.5" />
                            <span>Shrink</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {shrinkError && (
              <p className="mt-2 text-xs text-clay font-medium" role="alert">
                {shrinkError}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
