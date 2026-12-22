import './tailwind-scoped.css';
import { useState, useRef, useEffect, useCallback, useMemo, type MutableRefObject } from 'react';
import type {
  VisualizerConfig, Step, WatchVar, Color, ChartPoint,
} from '../lib/types/visualizer';
import { CodePanel } from './CodePanel';
import { EditorialStageBar } from './EditorialStageBar';
import {
  resolveVisualizerDisplayOptions,
  type VisualizerDisplayOptions,
  type VisualizerPlaybackController,
  type VisualizerStepEvent,
} from './displayOptions';
import { formatVerificationBadge } from './templateStyles';

const COLOR_TEXT: Record<Color, string> = {
  amber: 'text-amber-400', sky: 'text-sky-400', emerald: 'text-emerald-400',
  rose: 'text-rose-400', indigo: 'text-indigo-400', slate: 'text-slate-400',
};

const BADGE_CLASS: Record<Color, string> = {
  amber: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
  sky: 'bg-sky-500/20 text-sky-300 border border-sky-500/30',
  emerald: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
  rose: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
  indigo: 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30',
  slate: 'bg-slate-700/70 text-slate-300 border border-slate-600',
};

const SPEED_OPTIONS = [
  { label: '0.5x', ms: 1300 },
  { label: '1x', ms: 750 },
  { label: '2x', ms: 350 },
];

interface Props {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

export function ArrayScanTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: Props) {
  const opts = resolveVisualizerDisplayOptions(displayOptions);
  const preset = config.presets?.[presetIndex];
  const nums = preset?.array ?? config.inputArray ?? [];
  const steps = preset?.steps ?? config.steps ?? [];

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(opts.defaultSpeedMs);

  const playTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setPlaybackSpeed(opts.defaultSpeedMs);
  }, [opts.defaultSpeedMs]);

  const currentStep: Step | undefined = steps[currentStepIndex];

  useEffect(() => {
    if (currentStep) {
      onStepChange?.({
        stepIndex: currentStepIndex,
        totalSteps: steps.length,
        step: currentStep,
        isPlaying,
        playbackSpeed,
      });
    }
  }, [currentStep, currentStepIndex, steps.length, isPlaying, playbackSpeed, onStepChange]);

  useEffect(() => {
    if (!isPlaying) return;
    playTimerRef.current = window.setInterval(() => {
      setCurrentStepIndex(i => {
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
    if (currentStepIndex >= steps.length - 1) {
      setCurrentStepIndex(0);
    }
    setIsPlaying(true);
  }, [isPlaying, currentStepIndex, steps.length]);

  const stepForward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex(i => Math.min(i + 1, steps.length - 1));
  }, [steps.length]);

  const stepBackward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex(i => Math.max(i - 1, 0));
  }, []);

  const reset = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex(0);
  }, []);

  const jumpTo = useCallback((idx: number) => {
    setIsPlaying(false);
    setCurrentStepIndex(Math.max(0, Math.min(idx, steps.length - 1)));
  }, [steps.length]);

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
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'ArrowRight') { e.preventDefault(); stepForward(); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); stepBackward(); }
      else if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key.toLowerCase() === 'r') { e.preventDefault(); reset(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stepForward, stepBackward, togglePlay, reset]);

  const chartPoints = useMemo<ChartPoint[]>(() => {
    if (!config.chart?.enabled) return [];
    return steps.slice(0, currentStepIndex + 1)
      .map(s => s.chartPoint)
      .filter((p): p is ChartPoint => !!p);
  }, [steps, currentStepIndex, config.chart?.enabled]);

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config.chart?.enabled) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const W = rect.width, H = rect.height;
    const padL = 36, padR = 18, padT = 18, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const allPoints = steps.map(s => s.chartPoint).filter((p): p is ChartPoint => !!p);
    let minV = 0, maxV = 1;
    for (const p of allPoints) {
      minV = Math.min(minV, p.total, p.res);
      maxV = Math.max(maxV, p.total, p.res);
    }
    if (minV === maxV) { minV -= 1; maxV += 1; }
    const range = maxV - minV;
    const yOf = (v: number) => padT + plotH - ((v - minV) / range) * plotH;
    const xOf = (i: number) =>
      nums.length <= 1 ? padL + plotW / 2 : padL + (i / (nums.length - 1)) * plotW;
    ctx.strokeStyle = 'rgba(148,163,184,.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, yOf(0));
    ctx.lineTo(W - padR, yOf(0));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(maxV), padL - 6, padT);
    ctx.fillText('0', padL - 6, yOf(0));
    if (minV < 0) ctx.fillText(String(minV), padL - 6, padT + plotH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    nums.forEach((v, i) => {
      ctx.fillStyle = i < chartPoints.length ? '#94a3b8' : '#475569';
      ctx.fillText(String(v), xOf(i), H - padB + 6);
    });
    if (chartPoints.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Step forward to plot the trajectory', W / 2, H / 2 - 8);
      return;
    }
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    chartPoints.forEach((p, i) => {
      const x = xOf(i), y = yOf(p.res);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    chartPoints.forEach((p, i) => {
      const x = xOf(i), y = yOf(p.total);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    chartPoints.forEach((p, i) => {
      const x = xOf(i), y = yOf(p.total);
      ctx.beginPath();
      ctx.arc(x, y, p.isNewMax ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = p.isNewMax ? '#10b981' : p.wasReset ? '#f43f5e' : '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }, [chartPoints, nums, steps, config.chart?.enabled]);

  useEffect(() => {
    if (opts.showChart && config.chart?.enabled) drawChart();
  }, [drawChart, config.chart?.enabled, opts.showChart]);

  useEffect(() => {
    const onResize = () => { if (opts.showChart && config.chart?.enabled) drawChart(); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawChart, config.chart?.enabled, opts.showChart]);

  if (!currentStep) {
    return <div className="p-8 text-slate-400">No steps found in config.</div>;
  }

  const hasArrayStage =
    nums.length > 0 &&
    steps.some(
      (s) =>
        (s.array && s.array.length > 0) ||
        s.activeRange !== null ||
        s.bestRange !== null ||
        s.currentIndex !== null
    );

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
            {steps.length > 1
              ? Math.round((currentStepIndex / (steps.length - 1)) * 100)
              : 100}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={steps.length - 1}
          value={currentStepIndex}
          onChange={e => jumpTo(Number(e.target.value))}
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
            disabled={currentStepIndex === 0}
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
            disabled={currentStepIndex === steps.length - 1}
            className="px-3 py-1.5 rounded-full bg-[#171B1E] hover:bg-white/10 disabled:opacity-40 text-[#F3F5F7] border border-white/10 text-xs font-semibold transition"
          >
            Next ▶
          </button>
        </div>

        <div className="flex items-center gap-1 bg-[#171B1E] p-1 rounded-full border border-white/10">
          {SPEED_OPTIONS.map(opt => (
            <button
              type="button"
              key={opt.ms}
              onClick={() => setPlaybackSpeed(opt.ms)}
              className={`px-2.5 py-0.5 text-[11px] font-mono rounded-full transition ${playbackSpeed === opt.ms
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
              Step {currentStepIndex + 1} / {steps.length}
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
            className={`${showStageColumn ? 'lg:col-span-5' : 'lg:col-span-12'
              } min-w-0 w-full flex flex-col ${colGap}`}
          >
            <CodePanel
              code={config.code}
              activeLine={currentStep.line}
              eventType={currentStep.eventType}
              language={config.meta.language}
              currentStepIndex={currentStepIndex}
              totalSteps={steps.length}
            />

            {!opts.hideInlinePlayback && playbackCard}
          </section>
        )}

        {showStageColumn && (
          <section
            className={`${showCodeColumn ? 'lg:col-span-7' : 'lg:col-span-12'
              } min-w-0 w-full flex flex-col ${colGap}`}
          >
            {!showCodeColumn && !opts.editorialCompact && !opts.hideInlinePlayback && playbackCard}

            {opts.showExecutionState && (hasArrayStage ? (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-3 sm:p-5 shadow-xl flex flex-col gap-3 sm:gap-4 min-w-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                    Array & Subarray Windows
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9BA3AE]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F08A4B] inline-block" /> Current
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#5B82FF]/40 border border-[#5B82FF] inline-block" /> {config.labels?.runningLabel ?? 'Active Window'}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full border-2 border-[#2DD4A7] inline-block" /> {config.labels?.bestLabel ?? 'Best'}
                    </span>
                  </div>
                </div>

                <div className="w-full overflow-x-auto bg-[#0A0C0D] rounded-xl border border-white/10">
                  <div className="w-max min-w-full mx-auto flex flex-nowrap sm:flex-wrap items-center justify-center gap-2 sm:gap-3 py-4 sm:py-5 px-3 min-h-[132px]">
                  {nums.map((val, idx) => {
                    const isCurrent = currentStep.currentIndex === idx;
                    const inActive =
                      currentStep.activeRange &&
                      idx >= currentStep.activeRange[0] &&
                      idx <= currentStep.activeRange[1];
                    const inBest =
                      currentStep.bestRange &&
                      idx >= currentStep.bestRange[0] &&
                      idx <= currentStep.bestRange[1];

                    const boxBase = 'relative flex flex-col items-center justify-center w-11 sm:w-14 h-11 sm:h-14 rounded-xl font-mono transition-all duration-200 ';
                    const boxBg = inActive ? 'bg-[#5B82FF]/20 text-[#F3F5F7] ' : 'bg-[#171B1E] text-[#F3F5F7] ';
                    const boxRing = inBest
                      ? 'ring-2 ring-[#2DD4A7] editorial-emerald-glow '
                      : inActive
                        ? 'border border-[#5B82FF]/60 '
                        : 'border border-white/10 ';
                    const curRing = isCurrent ? 'scale-105 -translate-y-1 bg-[#F08A4B]/20 border-[#F08A4B] editorial-orange-glow ' : '';
                    const valColor = val < 0 ? 'text-rose-300' : val > 0 ? 'text-[#2DD4A7]' : 'text-[#F3F5F7]';

                    return (
                      <div key={idx} className="flex flex-col items-center gap-1.5">
                        <div className="h-4 flex items-center justify-center">
                          {isCurrent && (
                            <span className="px-2 py-0.5 text-[10px] font-bold font-mono rounded-full bg-[#F08A4B] text-[#080A0F]">
                              n
                            </span>
                          )}
                        </div>
                        <div className={boxBase + boxBg + boxRing + curRing}>
                          <span className={`text-base sm:text-lg font-bold ${isCurrent ? 'text-[#F08A4B]' : valColor}`}>
                            {val}
                          </span>
                          {inBest && config.labels?.bestBadgeText && (
                            <span className="absolute -bottom-1.5 px-1.5 text-[9px] font-bold bg-[#2DD4A7] text-[#080A0F] rounded-full">
                              {config.labels.bestBadgeText}
                            </span>
                          )}
                        </div>
                        <span className={`text-[11px] font-mono ${isCurrent ? 'text-[#F08A4B] font-semibold' : 'text-[#9BA3AE]'}`}>
                          [{idx}]
                        </span>
                      </div>
                    );
                  })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-[#0A0C0D] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                    <span className="text-[#9BA3AE] truncate min-w-0">{config.labels?.runningLabel ?? 'Active Window'}:</span>
                    <span className="font-mono font-medium text-[#5B82FF] shrink-0 truncate max-w-[55%]">
                      {currentStep.activeRange
                        ? `[${nums.slice(currentStep.activeRange[0], currentStep.activeRange[1] + 1).join(', ')}]`
                        : 'Empty'}
                    </span>
                  </div>
                  <div className="bg-[#0A0C0D] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                    <span className="text-[#9BA3AE] truncate min-w-0">{config.labels?.bestLabel ?? 'Best'}:</span>
                    <span className="font-mono font-medium text-[#2DD4A7] shrink-0 truncate max-w-[55%]">
                      {currentStep.bestRange
                        ? `[${nums.slice(currentStep.bestRange[0], currentStep.bestRange[1] + 1).join(', ')}]`
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-2.5 min-w-0 overflow-hidden">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#9BA3AE] m-0">
                  Execution State
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs min-w-0">
                  {config.watchVars.map((w) => (
                    <div
                      key={w.name}
                      className="bg-[#0A0C0D] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0 overflow-hidden"
                    >
                      <span className="font-mono text-[#9BA3AE] truncate min-w-0">{w.name}</span>
                      <span className="font-mono font-semibold text-[#5B82FF] shrink-0 text-right truncate max-w-[45%]">
                        {currentStep.vars[w.name] ?? '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {!opts.hideInlinePlayback && (
              <EditorialStageBar
                step={currentStep}
                stepIndex={currentStepIndex}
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
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${BADGE_CLASS[currentStep.badge.color]}`}>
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
                className={`grid gap-2.5 sm:gap-3 min-w-0 ${config.watchVars.length >= 4
                  ? 'grid-cols-1 min-[360px]:grid-cols-2'
                  : config.watchVars.length === 3
                    ? 'grid-cols-1 sm:grid-cols-3'
                    : 'grid-cols-1 min-[360px]:grid-cols-2'
                  }`}
              >
                {config.watchVars.map(w => (
                  <WatchCard key={w.name} watchVar={w} step={currentStep} />
                ))}
              </div>
            )}

            {opts.showChart && !opts.editorialCompact && hasArrayStage && config.chart?.enabled && (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3 min-w-0 overflow-hidden">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#9BA3AE] m-0">
                  Trajectory{' '}
                  {config.chart.series.map((s, i) => (
                    <span key={s.name}>
                      <code style={{ color: s.color }} className="lowercase">{s.name}</code>
                      {i < config.chart!.series.length - 1 && ' vs '}
                    </span>
                  ))}
                </h2>
                <div className="w-full h-44 bg-[#0A0C0D] rounded-xl border border-white/10 p-2 relative">
                  <canvas ref={canvasRef} className="w-full h-full block" />
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function WatchCard({ watchVar, step }: { watchVar: WatchVar; step: Step }) {
  const val = step.vars[watchVar.name];
  const delta = step.varDeltas?.[watchVar.name];
  const colorClass = COLOR_TEXT[watchVar.color];
  const isReset = step.eventType === 'reset' && watchVar.role === 'running';
  const isNewMax = step.eventType === 'new-max' && watchVar.role === 'best';
  const cardAccent = isNewMax
    ? 'border-emerald-500/60 bg-emerald-950/25'
    : isReset
      ? 'border-rose-500/50 bg-rose-950/20'
      : 'border-slate-800';
  const valueColor = isReset ? 'text-rose-400' : colorClass;

  return (
    <div className={`bg-slate-900 border ${cardAccent} rounded-2xl p-3.5 relative min-w-0 overflow-hidden transition-colors duration-300`}>
      <div className="flex items-center justify-between gap-2 mb-1 min-w-0">
        <span className="text-xs font-mono text-slate-400 truncate min-w-0">
          {watchVar.name} <span className="text-slate-500">{watchVar.sublabel}</span>
        </span>
        {delta && (
          <span className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded shrink-0 ${isReset ? 'bg-rose-500/20 text-rose-300'
            : isNewMax ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-sky-500/20 text-sky-300'
            }`}>
            {delta}
          </span>
        )}
      </div>
      <div className={`text-2xl sm:text-3xl font-mono font-bold truncate ${valueColor}`}>
        {val === null || val === undefined ? '—' : val}
      </div>
    </div>
  );
}
