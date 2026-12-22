import type { MutableRefObject } from 'react';
import type { HighlightKind, Step, VisualizerConfig } from '../lib/types/visualizer';
import { TemplateShell } from './TemplateShell';

import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface SortTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

function resolveArrayAtStep(
  baseArray: number[],
  steps: Step[],
  currentStepIndex: number
): number[] {
  const stepSnapshot = steps[currentStepIndex]?.array;
  if (stepSnapshot && stepSnapshot.length > 0) {
    return stepSnapshot;
  }

  const working = [...baseArray];
  for (let i = 0; i <= currentStepIndex; i += 1) {
    const swap = steps[i]?.swapPair;
    if (swap) {
      const [a, b] = swap;
      if (
        a >= 0 &&
        b >= 0 &&
        a < working.length &&
        b < working.length &&
        a !== b
      ) {
        const tmp = working[a];
        working[a] = working[b];
        working[b] = tmp;
      }
    }
  }
  return working;
}

function resolveBarState(step: Step, index: number): HighlightKind {
  const explicit = step.hl?.[String(index)];
  if (explicit) return explicit;

  if (
    step.swapPair &&
    (step.swapPair[0] === index || step.swapPair[1] === index)
  ) {
    return 'swap';
  }

  if (
    step.sortedRange &&
    index >= step.sortedRange[0] &&
    index <= step.sortedRange[1]
  ) {
    return 'sorted';
  }

  if (
    step.activeRange &&
    index >= step.activeRange[0] &&
    index <= step.activeRange[1]
  ) {
    return step.eventType === 'compare' || step.eventType === 'check-true' || step.eventType === 'check-false'
      ? 'compare'
      : 'current';
  }

  if (step.currentIndex === index) {
    return 'current';
  }

  return 'default';
}

function getCompareAnnotation(
  step: Step,
  total: number
): { indices: [number, number]; label: string; isSwap: boolean } | null {
  if (step.swapPair) {
    const [a, b] = step.swapPair;
    if (a >= 0 && b >= 0 && a < total && b < total) {
      return {
        indices: [Math.min(a, b), Math.max(a, b)],
        label: 'swapping these two',
        isSwap: true,
      };
    }
  }
  if (
    step.activeRange &&
    step.activeRange[0] >= 0 &&
    step.activeRange[1] < total &&
    step.activeRange[0] !== step.activeRange[1]
  ) {
    return {
      indices: [step.activeRange[0], step.activeRange[1]],
      label: 'comparing these two',
      isSwap: false,
    };
  }
  return null;
}

const BAR_STYLES: Record<HighlightKind, string> = {
  default: 'bg-[#171B1E] border border-white/10 text-[#F3F5F7]',
  compare: 'bg-[#F08A4B]/20 border-2 border-[#F08A4B] text-[#F3F5F7] editorial-orange-glow',
  swap: 'bg-[#F08A4B]/30 border-2 border-[#F08A4B] text-[#F3F5F7] -translate-y-1.5 scale-105 editorial-orange-glow',
  sorted: 'bg-[#2DD4A7]/20 border-2 border-[#2DD4A7] text-[#F3F5F7] editorial-emerald-glow',
  current: 'bg-[#5B82FF]/25 border-2 border-[#5B82FF] text-[#F3F5F7]',
  found: 'bg-[#2DD4A7]/25 border-2 border-[#2DD4A7] text-[#F3F5F7] editorial-emerald-glow',
  insert: 'bg-[#2DD4A7]/25 border-2 border-[#2DD4A7] text-[#F3F5F7]',
  delete: 'bg-rose-500/35 border-2 border-rose-400 text-rose-100',
  visited: 'bg-[#5B82FF]/20 border border-[#5B82FF]/60 text-[#F3F5F7]',
  frontier: 'bg-[#5B82FF]/25 border border-[#5B82FF] text-[#F3F5F7]',
  path: 'bg-[#2DD4A7]/25 border-2 border-[#2DD4A7] text-[#F3F5F7]',
};

export function SortTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: SortTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ nums, steps, currentStep, currentStepIndex }) => {
        const values = resolveArrayAtStep(nums, steps, currentStepIndex);
        const minVal = values.length > 0 ? Math.min(...values, 0) : 0;
        const maxVal = values.length > 0 ? Math.max(...values, 1) : 1;
        const span = Math.max(1, maxVal - minVal);
        const annotation = getCompareAnnotation(currentStep, values.length);
        const algoLower = config.meta.algorithm.toLowerCase();
        const isDivideSort = algoLower.includes('merge') || algoLower.includes('quick');
        const activeSpan = currentStep.activeRange;

        return (
          <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                  Sorting Bars
                </h2>
                {isDivideSort && activeSpan && (
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#5B82FF]/15 text-[#93B0FF] border border-[#5B82FF]/30">
                    {algoLower.includes('quick') ? 'Partition' : 'Subarray'} [{activeSpan[0]}..{activeSpan[1]}]
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9BA3AE]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F08A4B] inline-block" /> Compare / Swap
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2DD4A7] inline-block" /> Sorted
                </span>
              </div>
            </div>

            {annotation && (
              <div className="flex flex-col items-center -mb-2 select-none">
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#F08A4B]/15 text-[#F08A4B] border border-[#F08A4B]/30">
                  {annotation.label}
                </span>
                <svg
                  width="120"
                  height="22"
                  viewBox="0 0 120 22"
                  fill="none"
                  aria-hidden="true"
                  className="text-[#F08A4B]"
                >
                  <path
                    d="M24 20 C 32 4, 88 4, 96 20"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeDasharray={annotation.isSwap ? '0' : '3 3'}
                  />
                  <circle cx="24" cy="19" r="2.5" fill="currentColor" />
                  <circle cx="96" cy="19" r="2.5" fill="currentColor" />
                </svg>
              </div>
            )}

            <div className="w-full max-w-full bg-[#0A0C0D] rounded-xl border border-white/10 overflow-x-auto">
              <div className="w-max min-w-full mx-auto flex items-end justify-center gap-1.5 sm:gap-3 pt-4 pb-3 px-2.5 sm:px-3 h-48 sm:h-56">
              {values.map((val, idx) => {
                const state = resolveBarState(currentStep, idx);
                const heightPct = Math.max(
                  18,
                  Math.round(((val - minVal) / span) * 76 + 18)
                );

                return (
                  <div
                    key={idx}
                    className="flex flex-col items-center justify-end h-full min-w-[1.75rem] sm:min-w-[3rem] gap-1.5"
                  >
                    <span className="text-xs font-mono font-bold text-[#F3F5F7]">
                      {val}
                    </span>
                    <div
                      className={`w-full rounded-xl transition-all duration-200 flex items-end justify-center pb-1.5 ${BAR_STYLES[state]}`}
                      style={{ height: `${heightPct}%` }}
                    >
                      {state === 'swap' && (
                        <span className="text-[11px] font-bold text-[#F08A4B]">⇄</span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-[#9BA3AE]">[{idx}]</span>
                  </div>
                );
              })}
              </div>
            </div>
          </div>
        );
      }}
    />
  );
}
