import './tailwind-scoped.css';
import { useState, useRef, useEffect, useCallback, type MutableRefObject, type ReactNode } from 'react';
import type { VisualizerConfig, Step, WatchVar } from '../lib/types/visualizer';
import { CodePanel } from './CodePanel';
import { EditorialStageBar } from './EditorialStageBar';
import {
  resolveVisualizerDisplayOptions,
  type VisualizerDisplayOptions,
  type VisualizerPlaybackController,
  type VisualizerStepEvent,
} from './displayOptions';
import {
  formatVerificationBadge,
  TEMPLATE_BADGE_CLASS,
  TEMPLATE_COLOR_TEXT,
} from './templateStyles';

const SPEED_OPTIONS = [
  { label: '0.5x', ms: 1300 },
  { label: '1x', ms: 750 },
  { label: '2x', ms: 350 },
];

interface TemplateShellProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
  renderStage: (args: {
    nums: number[];
    steps: Step[];
    currentStep: Step;
    currentStepIndex: number;
  }) => ReactNode;
}

export function TemplateShell({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
  renderStage,
}: TemplateShellProps) {
  const opts = resolveVisualizerDisplayOptions(displayOptions);
  const preset = config.presets?.[presetIndex];
  const nums = preset?.array ?? config.inputArray ?? [];
  const steps = preset?.steps ?? config.steps ?? [];

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(opts.defaultSpeedMs);
  const playTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPlaybackSpeed(opts.defaultSpeedMs);
  }, [opts.defaultSpeedMs]);

  const safeIdx = Math.min(currentStepIndex, Math.max(0, steps.length - 1));
  const currentStep: Step | undefined = steps[safeIdx];

  useEffect(() => {
    if (currentStep) {
      onStepChange?.({
        stepIndex: safeIdx,
        totalSteps: steps.length,
        step: currentStep,
        isPlaying,
        playbackSpeed,
      });
    }
  }, [currentStep, safeIdx, steps.length, isPlaying, playbackSpeed, onStepChange]);

  useEffect(() => {
    if (!isPlaying) return;
    playTimerRef.current = window.setInterval(() => {
      setCurrentStepIndex((i) => {
        if (i >= steps.length - 1) {
          window.setTimeout(() => setIsPlaying(false), 0);
          return i;
        }
        return i + 1;
      });
    }, playbackSpeed);
    return () => {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    };
  }, [isPlaying, playbackSpeed, steps.length]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (safeIdx >= steps.length - 1) {
      setCurrentStepIndex(0);
    }
    setIsPlaying(true);
  }, [isPlaying, safeIdx, steps.length]);

  const stepForward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex((i) => Math.min(i + 1, steps.length - 1));
  }, [steps.length]);

  const stepBackward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex((i) => Math.max(i - 1, 0));
  }, []);

  const reset = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex(0);
  }, []);

  const jumpTo = useCallback(
    (idx: number) => {
      setIsPlaying(false);
      setCurrentStepIndex(Math.max(0, Math.min(idx, steps.length - 1)));
    },
    [steps.length]
  );

  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = {
      prev: stepBackward,
      next: stepForward,
      togglePlay,
      reset,
      jumpTo,
      setSpeed: setPlaybackSpeed,
    };
    return () => {
      controlRef.current = null;
    };
  }, [controlRef, stepBackward, stepForward, togglePlay, reset, jumpTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (typeof HTMLInputElement !== 'undefined' && e.target instanceof HTMLInputElement) ||
        (typeof HTMLTextAreaElement !== 'undefined' && e.target instanceof HTMLTextAreaElement) ||
        (typeof HTMLSelectElement !== 'undefined' && e.target instanceof HTMLSelectElement) ||
        (typeof HTMLElement !== 'undefined' &&
          e.target instanceof HTMLElement &&
          e.target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        stepForward();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepBackward();
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        reset();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stepForward, stepBackward, togglePlay, reset]);

  if (!currentStep) {
    return <div className="p-8 text-slate-400">No steps found in config.</div>;
  }

  const showCodeColumn =
    !opts.editorialCompact &&
    opts.layout !== 'visualizer-only' &&
    (opts.layout === 'code-only' || opts.showCodePanel);
  const showStageColumn = opts.layout !== 'code-only';

  const outerGridPad =
    opts.density === 'compact'
      ? 'p-2.5 sm:p-3 gap-2.5 sm:gap-3'
      : opts.density === 'comfortable'
      ? 'p-4 sm:p-7 gap-4 sm:gap-6'
      : 'p-3 sm:p-5 gap-3.5 sm:gap-5';

  const colGap =
    opts.density === 'compact'
      ? 'gap-2.5'
      : opts.density === 'comfortable'
      ? 'gap-4 sm:gap-5'
      : 'gap-3 sm:gap-4';

  const playbackCard = (
    <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col gap-3.5 min-w-0">
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[11px] font-medium text-[#9BA3AE]">
          <span>Execution Timeline</span>
          <span>
            {steps.length > 1 ? Math.round((safeIdx / (steps.length - 1)) * 100) : 100}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={steps.length - 1}
          value={safeIdx}
          onChange={(e) => jumpTo(Number(e.target.value))}
          className="w-full h-1.5 bg-[#171B1E] rounded-lg appearance-none cursor-pointer accent-[#5B82FF]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={reset}
            title="Reset (R)"
            className="editorial-circle-btn text-xs"
          >
            ⟲
          </button>
          <button
            type="button"
            onClick={stepBackward}
            disabled={safeIdx === 0}
            className="px-3 py-1.5 rounded-full bg-[#171B1E] hover:bg-white/10 disabled:opacity-40 text-[#F3F5F7] border border-white/10 text-xs font-semibold transition"
          >
            ◀ Back
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className="px-4 py-1.5 rounded-full bg-[#5B82FF] hover:bg-[#6D90FF] text-[#080A0F] text-xs font-semibold shadow-lg transition"
          >
            {isPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
          <button
            type="button"
            onClick={stepForward}
            disabled={safeIdx === steps.length - 1}
            className="px-3 py-1.5 rounded-full bg-[#171B1E] hover:bg-white/10 disabled:opacity-40 text-[#F3F5F7] border border-white/10 text-xs font-semibold transition"
          >
            Next ▶
          </button>
        </div>

        <div className="flex items-center gap-1 bg-[#171B1E] p-1 rounded-full border border-white/10">
          {SPEED_OPTIONS.map((opt) => (
            <button
              type="button"
              key={opt.ms}
              onClick={() => setPlaybackSpeed(opt.ms)}
              className={`px-2.5 py-0.5 text-[11px] font-mono rounded-full transition ${
                playbackSpeed === opt.ms
                  ? 'bg-[#5B82FF]/20 text-[#F3F5F7] font-semibold'
                  : 'text-[#9BA3AE] hover:text-[#F3F5F7]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="text-[11px] text-[#9BA3AE] flex items-center justify-between pt-1 border-t border-white/10">
        <span>
          Shortcuts:{' '}
          <kbd className="px-1.5 py-0.5 bg-[#171B1E] rounded text-[#F3F5F7] font-mono">←</kbd>{' '}
          <kbd className="px-1.5 py-0.5 bg-[#171B1E] rounded text-[#F3F5F7] font-mono">→</kbd> step ·{' '}
          <kbd className="px-1.5 py-0.5 bg-[#171B1E] rounded text-[#F3F5F7] font-mono">Space</kbd> play
        </span>
      </div>
    </div>
  );

  return (
    <div
      className={
        embedded
          ? 'w-full max-w-full overflow-x-hidden bg-[#0A0C0D] text-[#F3F5F7] font-sans antialiased rounded-2xl border border-white/10 shadow-2xl'
          : 'min-h-screen w-full max-w-full overflow-x-hidden bg-[#0A0C0D] text-[#F3F5F7] font-sans antialiased'
      }
    >
      {!opts.editorialCompact && (
        <div
          className={
            embedded
              ? 'border-b border-white/10 bg-[#121517]/90 px-4 sm:px-5 py-3'
              : 'border-b border-white/10 bg-[#121517]/90 backdrop-blur-md sticky top-0 z-30'
          }
        >
          <div
            className={
              embedded
                ? 'flex flex-wrap items-center justify-between gap-3'
                : 'max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3'
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#5B82FF]/15 border border-[#5B82FF]/35 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-[#5B82FF]" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
              </div>
              <div className="min-w-0">
                <h2 className="font-serif-editorial text-lg sm:text-xl font-medium tracking-tight text-[#F3F5F7] flex flex-wrap items-center gap-2 m-0">
                  {config.meta.title}
                  <span className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-[#5B82FF]/15 text-[#93B0FF] border border-[#5B82FF]/30">
                    {config.meta.timeComplexity} Time · {config.meta.spaceComplexity} Space
                  </span>
                  {(() => {
                    const badge = formatVerificationBadge(config.meta.verification);
                    return badge ? (
                      <span
                        title={config.meta.verification?.note ?? 'Trace passed invariant checks'}
                        className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-[#2DD4A7]/15 text-[#2DD4A7] border border-[#2DD4A7]/30"
                      >
                        {badge}
                      </span>
                    ) : null;
                  })()}
                </h2>
                <p className="text-xs text-[#9BA3AE] m-0">
                  Interactive line-by-line execution trace for{' '}
                  <code className="bg-[#171B1E] text-[#F3F5F7] px-1.5 py-0.5 rounded text-xs">
                    {config.meta.functionName}
                  </code>
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-[#171B1E] text-[#5B82FF] border border-white/10 shrink-0">
              Step {safeIdx + 1} / {steps.length}
            </span>
          </div>
        </div>
      )}

      <div
        className={
          embedded
            ? `w-full ${outerGridPad} grid grid-cols-1 lg:grid-cols-12 min-w-0`
            : `max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 ${outerGridPad} grid grid-cols-1 lg:grid-cols-12 min-w-0`
        }
      >
        {showCodeColumn && (
          <section
            className={`${
              showStageColumn ? 'lg:col-span-5' : 'lg:col-span-12'
            } min-w-0 w-full flex flex-col ${colGap}`}
          >
            <CodePanel
              code={config.code}
              activeLine={currentStep.line}
              eventType={currentStep.eventType}
              language={config.meta.language}
              currentStepIndex={safeIdx}
              totalSteps={steps.length}
            />

            {!opts.hideInlinePlayback && playbackCard}
          </section>
        )}

        {showStageColumn && (
          <section
            className={`${
              showCodeColumn ? 'lg:col-span-7' : 'lg:col-span-12'
            } min-w-0 w-full flex flex-col ${colGap}`}
          >
            {!showCodeColumn && !opts.editorialCompact && !opts.hideInlinePlayback && playbackCard}

            {opts.showExecutionState &&
              renderStage({ nums, steps, currentStep, currentStepIndex: safeIdx })}

            {!opts.hideInlinePlayback && (
              <EditorialStageBar
                step={currentStep}
                stepIndex={safeIdx}
                totalSteps={steps.length}
                isPlaying={isPlaying}
                playbackSpeed={playbackSpeed}
                onPrev={stepBackward}
                onTogglePlay={togglePlay}
                onNext={stepForward}
                onSpeedChange={setPlaybackSpeed}
              />
            )}

            {opts.showExplanation && !opts.editorialCompact && (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 shadow-lg min-w-0 overflow-hidden">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#5B82FF]/15 border border-[#5B82FF]/35 flex items-center justify-center text-[#5B82FF] shrink-0 mt-0.5">
                    ℹ
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1 min-w-0">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#5B82FF] break-words">
                        {currentStep.title}
                      </span>
                      {currentStep.badge && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                            TEMPLATE_BADGE_CLASS[currentStep.badge.color]
                          }`}
                        >
                          {currentStep.badge.text}
                        </span>
                      )}
                    </div>
                    <p
                      className="m-0 text-sm text-[#F3F5F7] leading-relaxed break-words [&_code]:m-0 [&_code]:bg-[#171B1E] [&_code]:text-[#2DD4A7] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs"
                      dangerouslySetInnerHTML={{ __html: currentStep.explanation }}
                    />
                  </div>
                </div>
              </div>
            )}

            {opts.showVariableCards && !opts.editorialCompact && (
              <div
                className={`grid gap-2.5 sm:gap-3 min-w-0 ${
                  config.watchVars.length >= 4
                    ? 'grid-cols-1 min-[360px]:grid-cols-2'
                    : config.watchVars.length === 3
                    ? 'grid-cols-1 sm:grid-cols-3'
                    : 'grid-cols-1 min-[360px]:grid-cols-2'
                }`}
              >
                {config.watchVars.map((w) => (
                  <TemplateWatchCard key={w.name} watchVar={w} step={currentStep} />
                ))}
              </div>
            )}

            {opts.showExecutionState && currentStep.output && currentStep.output.length > 0 && (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 shadow-xl min-w-0 overflow-hidden">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#9BA3AE] m-0 mb-2">
                  Output
                </h2>
                <div className="font-mono text-xs text-[#2DD4A7] bg-[#0A0C0D] border border-white/10 rounded-xl px-3 py-2 flex flex-wrap gap-2 min-w-0 break-all">
                  {currentStep.output.map((line, i) => (
                    <span key={`${line}-${i}`}>{line}</span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function TemplateWatchCard({ watchVar, step }: { watchVar: WatchVar; step: Step }) {
  const val = step.vars[watchVar.name];
  const delta = step.varDeltas?.[watchVar.name];
  const display = val === null || val === undefined ? '—' : String(val);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 shadow-lg min-w-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 mb-1 min-w-0">
        <span
          className={`text-[11px] font-mono uppercase tracking-wider ${TEMPLATE_COLOR_TEXT[watchVar.color]} font-bold shrink-0`}
        >
          {watchVar.name}
        </span>
        <span className="text-[10px] font-mono text-slate-400 truncate min-w-0 text-right">
          {watchVar.sublabel}
        </span>
      </div>
      <div className="text-xl sm:text-2xl font-bold font-mono text-white truncate">{display}</div>
      <div className="text-[11px] text-slate-400 mt-1 h-4 truncate">{delta || ''}</div>
    </div>
  );
}
