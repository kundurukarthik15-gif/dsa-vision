import type { MutableRefObject } from 'react';
import type { GridHighlight, VisualizerConfig } from '../lib/types/visualizer';
import { TemplateShell } from './TemplateShell';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface DPTableTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

const DP_CELL_STYLE: Record<GridHighlight, string> = {
  current:
    'bg-amber-500/25 border-amber-400 text-amber-100 ring-2 ring-amber-400 shadow-sm shadow-amber-500/20',
  prev: 'bg-sky-500/20 border-sky-400/80 text-sky-100',
  dependency: 'bg-indigo-500/25 border-indigo-400 text-indigo-100 ring-1 ring-indigo-400/70',
  result:
    'bg-emerald-500/30 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400 shadow-md shadow-emerald-500/20',
  found:
    'bg-emerald-500/30 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400',
  placed: 'bg-sky-500/20 border-sky-400 text-sky-100',
  safe: 'bg-emerald-500/25 border-emerald-400 text-emerald-100',
  conflict: 'bg-rose-500/25 border-rose-400 text-rose-100',
  compare: 'bg-indigo-500/20 border-indigo-400/70 text-indigo-100',
  dim: 'bg-slate-950/90 border-slate-800/60 text-slate-600 opacity-50',
};

export function DPTableTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: DPTableTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ currentStep }) => {
        const grid = currentStep.grid ?? null;

        return (
          <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                  {grid?.label ?? 'DP State Table'}
                </h2>
                {grid && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    {grid.rows}×{grid.cols}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Current
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Prev
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400 inline-block" /> Dependency
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Result
                </span>
              </div>
            </div>

            {grid ? (
              <div className="w-full overflow-x-auto bg-[#0A0C0D] border border-white/10 rounded-xl p-2.5 sm:p-4">
                <table className="mx-auto border-separate border-spacing-1 font-mono text-xs">
                  <thead>
                    <tr>
                      <th className="px-1.5 sm:px-2 py-1 text-[10px] text-slate-500 text-right font-normal">
                        {grid.rowHeaders ? 'State' : ''}
                      </th>
                      {Array.from({ length: grid.cols }, (_, c) => (
                        <th
                          key={`colh-${c}`}
                          className="px-1.5 sm:px-2 py-1 text-[11px] font-semibold text-slate-400 text-center min-w-[2.45rem] sm:min-w-[3rem]"
                        >
                          {grid.colHeaders?.[c] ?? `c${c}`}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: grid.rows }, (_, r) => (
                      <tr key={`dpr-${r}`}>
                        <th className="px-1.5 sm:px-2 py-1 text-[11px] font-semibold text-slate-400 text-right whitespace-nowrap">
                          {grid.rowHeaders?.[r] ?? `r${r}`}
                        </th>
                        {Array.from({ length: grid.cols }, (_, c) => {
                          const cell = grid.cells[r]?.[c] ?? null;
                          const hlKind = grid.hl?.[`${r},${c}`];
                          const cls = hlKind
                            ? DP_CELL_STYLE[hlKind]
                            : 'bg-slate-900 border-slate-800 text-slate-200';
                          return (
                            <td
                              key={`dp-${r}-${c}`}
                              data-dp-cell={`${r},${c}`}
                              className={`min-w-[2.45rem] sm:min-w-[3rem] h-9 sm:h-10 px-1.5 sm:px-2 rounded-lg border text-center font-bold transition-all duration-150 ${cls}`}
                            >
                              {cell !== null ? cell : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-5 text-xs text-slate-400">
                No DP table state recorded for this step.
              </div>
            )}
          </div>
        );
      }}
    />
  );
}
