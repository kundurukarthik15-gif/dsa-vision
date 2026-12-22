import type { MutableRefObject } from 'react';
import type { VisualizerConfig } from '../lib/types/visualizer';
import { TemplateShell } from './TemplateShell';

import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface RecursionTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

const VALID_PARENS_TOKENS = ['(', '[', '{', '}', ']', ')'] as const;
const NEXT_GREATER_INPUT = [2, 1, 5, 3, 6] as const;

export function RecursionTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: RecursionTemplateProps) {
  const algoLower = config.meta.algorithm.toLowerCase();
  const isValidParens = algoLower.includes('parentheses');
  const isNextGreater = algoLower.includes('next-greater') || algoLower.includes('monotonic-stack');
  const isStackAlgo = isValidParens || isNextGreater || algoLower.includes('stack');

  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ currentStep }) => {
        const stack = currentStep.stack ?? [];
        const activeVarEntries = config.watchVars.map((w) => ({
          name: w.name,
          sublabel: w.sublabel,
          value: currentStep.vars[w.name],
          delta: currentStep.varDeltas?.[w.name],
        }));
        const activeIdx =
          typeof currentStep.vars.idx === 'number' ? currentStep.vars.idx : null;

        return (
          <div className="flex flex-col gap-4 min-w-0 w-full">
            {isValidParens && (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                    Input Expression Stream
                  </h2>
                  <span className="text-[11px] font-mono text-[#9BA3AE]">
                    &quot;([{}])&quot;
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 p-3 bg-[#0A0C0D] border border-white/10 rounded-xl">
                  {VALID_PARENS_TOKENS.map((ch, idx) => {
                    const isCurr = activeIdx === idx;
                    const isPast = activeIdx !== null && idx < activeIdx;
                    return (
                      <div
                        key={`vp-${idx}`}
                        className={`w-10 h-11 rounded-xl font-mono text-base font-bold flex flex-col items-center justify-center border transition-all ${
                          isCurr
                            ? currentStep.eventType === 'check-false'
                              ? 'bg-rose-500/25 border-2 border-rose-400 text-rose-100 scale-105'
                              : 'bg-[#F08A4B]/20 border-2 border-[#F08A4B] text-[#F3F5F7] scale-105 editorial-orange-glow'
                            : isPast
                            ? 'bg-[#2DD4A7]/15 border-[#2DD4A7]/45 text-[#2DD4A7]'
                            : 'bg-[#171B1E] border-white/10 text-[#F3F5F7]'
                        }`}
                      >
                        <span>{ch}</span>
                        <span className="text-[9px] text-[#9BA3AE]">[{idx}]</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {isNextGreater && (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                    Input Array & Monotonic Index Scan
                  </h2>
                  <span className="text-[11px] font-mono text-[#9BA3AE]">
                    nums = [2, 1, 5, 3, 6]
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 p-3 bg-[#0A0C0D] border border-white/10 rounded-xl">
                  {NEXT_GREATER_INPUT.map((val, idx) => {
                    const isCurr = activeIdx === idx;
                    return (
                      <div
                        key={`nge-${idx}`}
                        className={`w-11 h-12 rounded-xl font-mono text-sm font-bold flex flex-col items-center justify-center border transition-all ${
                          isCurr
                            ? 'bg-[#F08A4B]/20 border-2 border-[#F08A4B] text-[#F3F5F7] scale-105 editorial-orange-glow'
                            : 'bg-[#171B1E] border-white/10 text-[#F3F5F7]'
                        }`}
                      >
                        <span>{val}</span>
                        <span className="text-[9px] text-[#9BA3AE]">[{idx}]</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(isStackAlgo || stack.length > 0) && (
              <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0 truncate">
                    {isStackAlgo ? 'LIFO Stack Box' : 'Call Stack'}
                  </h2>
                  <div className="flex items-center gap-2 shrink-0">
                    {isStackAlgo && currentStep.eventType === 'add' && (
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#2DD4A7]/15 text-[#2DD4A7] border border-[#2DD4A7]/35">
                        PUSH
                      </span>
                    )}
                    {isStackAlgo && currentStep.eventType === 'check-true' && (
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#F08A4B]/15 text-[#F08A4B] border border-[#F08A4B]/35">
                        POP / MATCH
                      </span>
                    )}
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#5B82FF]/15 text-[#93B0FF] border border-[#5B82FF]/30">
                      {isStackAlgo ? `Size ${stack.length}` : `Depth ${stack.length}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-1.5 bg-[#0A0C0D] border border-white/10 rounded-xl p-3 min-h-[76px] justify-center min-w-0">
                  {stack.length === 0 ? (
                    <div className="text-center text-xs font-mono text-[#9BA3AE] py-2">
                      (empty stack)
                    </div>
                  ) : (
                    stack.map((frame, idx) => {
                      const isTop = idx === stack.length - 1;
                      return (
                        <div
                          key={`${frame}-${idx}`}
                          className={`px-3 py-2 rounded-xl font-mono text-xs flex items-center justify-between gap-2 border min-w-0 overflow-hidden transition-all ${
                            isTop
                              ? 'bg-[#5B82FF]/20 border-[#5B82FF]/60 text-[#F3F5F7] font-semibold'
                              : 'bg-[#171B1E] border-white/10 text-[#9BA3AE]'
                          }`}
                        >
                          <span className="truncate min-w-0">{frame}</span>
                          <span
                            className={`text-[10px] shrink-0 px-2 py-0.5 rounded-full font-semibold ${
                              isTop
                                ? 'bg-[#F08A4B]/20 text-[#F08A4B] border border-[#F08A4B]/35'
                                : 'text-[#9BA3AE]'
                            }`}
                          >
                            {isTop ? (isStackAlgo ? 'TOP ◀' : 'ACTIVE') : `#${idx + 1}`}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 min-w-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0 truncate">
                  Execution State
                </h2>
                <span className="text-[11px] font-mono text-[#9BA3AE] shrink-0">
                  Line {currentStep.line} · {currentStep.eventType}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                {activeVarEntries.map((entry) => (
                  <div
                    key={entry.name}
                    className="bg-[#0A0C0D] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-w-0 overflow-hidden"
                  >
                    <span className="text-xs font-mono text-[#9BA3AE] truncate min-w-0">
                      {entry.name}
                      {entry.sublabel ? (
                        <span className="text-white/40"> ({entry.sublabel})</span>
                      ) : null}
                    </span>
                    <span className="text-xs font-mono font-semibold text-[#5B82FF] shrink-0 text-right truncate max-w-[45%]">
                      {entry.value === null || entry.value === undefined ? '—' : entry.value}
                      {entry.delta ? (
                        <span className="text-[#9BA3AE] font-normal"> · {entry.delta}</span>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      }}
    />
  );
}
