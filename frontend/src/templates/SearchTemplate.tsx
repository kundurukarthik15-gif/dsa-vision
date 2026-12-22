import type { MutableRefObject } from 'react';
import type { Pointer, VisualizerConfig } from '../lib/types/visualizer';
import { POINTER_BADGE_CLASS } from './templateStyles';
import { TemplateShell } from './TemplateShell';

import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface SearchTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

function isInRanges(
  index: number,
  ranges: [number, number][] | undefined
): boolean {
  if (!ranges) return false;
  return ranges.some(([start, end]) => index >= start && index <= end);
}

export function SearchTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: SearchTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ nums, currentStep }) => {
        const pointersByIndex = new Map<number, Pointer[]>();
        for (const ptr of currentStep.pointers ?? []) {
          const existing = pointersByIndex.get(ptr.index) ?? [];
          existing.push(ptr);
          pointersByIndex.set(ptr.index, existing);
        }

        return (
          <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                Search Space & Pointers
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/30 border border-sky-400 inline-block" /> Active Range
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Mid / Inspect
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Found
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 border border-slate-700 inline-block" /> Discarded
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto bg-[#0A0C0D] rounded-xl border border-white/10">
              <div className="w-max min-w-full mx-auto flex flex-nowrap sm:flex-wrap items-center justify-center gap-2 sm:gap-2.5 py-4 sm:py-5 px-3 min-h-[132px]">
              {nums.map((val, idx) => {
                const ptrs = pointersByIndex.get(idx) ?? [];
                const discarded = isInRanges(idx, currentStep.discardedRanges);
                const inActive =
                  !discarded &&
                  currentStep.activeRange !== null &&
                  idx >= currentStep.activeRange[0] &&
                  idx <= currentStep.activeRange[1];
                const isFound =
                  currentStep.hl?.[String(idx)] === 'found' ||
                  (currentStep.bestRange !== null &&
                    idx >= currentStep.bestRange[0] &&
                    idx <= currentStep.bestRange[1]);
                const isCurrent =
                  currentStep.currentIndex === idx ||
                  currentStep.hl?.[String(idx)] === 'current' ||
                  ptrs.some((p) => p.name === 'mid');

                const boxStyle = isFound
                  ? 'bg-emerald-500/25 border-2 border-emerald-400 scale-105 text-emerald-200 shadow-lg shadow-emerald-500/15'
                  : isCurrent
                  ? 'bg-amber-500/20 border-2 border-amber-400 scale-105 -translate-y-1 text-amber-200'
                  : discarded
                  ? 'bg-slate-950 border border-slate-900 text-slate-600 opacity-40'
                  : inActive
                  ? 'bg-sky-500/15 border border-sky-400/60 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-300';

                return (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <div className="min-h-[1.25rem] flex flex-wrap items-center justify-center gap-1">
                      {ptrs.map((p) => (
                        <span
                          key={`${p.name}-${idx}`}
                          className={`px-1.5 py-0.5 text-[10px] font-bold font-mono rounded shadow ${POINTER_BADGE_CLASS[p.color]}`}
                        >
                          {p.name}
                        </span>
                      ))}
                    </div>
                    <div
                      className={`relative flex flex-col items-center justify-center w-11 sm:w-14 h-12 sm:h-16 rounded-xl font-mono transition-all duration-200 ${boxStyle}`}
                    >
                      <span className="text-sm sm:text-lg font-bold">{val}</span>
                      <span className="text-[10px] opacity-70">[{idx}]</span>
                    </div>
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
