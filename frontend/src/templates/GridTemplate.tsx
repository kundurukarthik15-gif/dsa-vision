import type { MutableRefObject } from 'react';
import type { GridHighlight, GridState, VisualizerConfig } from '../lib/types/visualizer';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';
import { TemplateShell } from './TemplateShell';

interface GridTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

const HIGHLIGHT_CLASSES: Record<GridHighlight, string> = {
  placed:
    'bg-sky-500/25 border-sky-400 text-sky-200 ring-2 ring-sky-400/70 shadow-sm shadow-sky-500/15',
  safe:
    'bg-emerald-500/30 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400 shadow-md shadow-emerald-500/20',
  conflict:
    'bg-rose-500/30 border-rose-400 text-rose-200 ring-2 ring-rose-400 shadow-md shadow-rose-500/20',
  current:
    'bg-amber-500/25 border-amber-400 text-amber-200 ring-2 ring-amber-400 shadow-sm shadow-amber-500/15',
  found:
    'bg-emerald-500/35 border-emerald-300 text-emerald-100 ring-2 ring-emerald-300 shadow-lg shadow-emerald-500/25',
  compare:
    'bg-indigo-500/25 border-indigo-400 text-indigo-200 ring-1 ring-indigo-400/70',
  prev:
    'bg-sky-500/20 border-sky-400/80 text-sky-100',
  dependency:
    'bg-indigo-500/25 border-indigo-400 text-indigo-100 ring-1 ring-indigo-400/70',
  result:
    'bg-emerald-500/35 border-emerald-300 text-emerald-100 ring-2 ring-emerald-300 shadow-lg shadow-emerald-500/25',
  dim: 'bg-slate-950/90 border-slate-800/60 text-slate-600 opacity-45',
};

function detectChessboard(config: VisualizerConfig, grid: GridState): boolean {
  if (config.meta.algorithm.toLowerCase().includes('queen')) return true;
  const label = (grid.label ?? '').toLowerCase();
  if (label.includes('chess') || label.includes('queen')) return true;
  return grid.cells.some((row) =>
    row.some((cell) => cell === '♛' || cell === '♕' || cell === 'Q')
  );
}

function getCellSizeClass(maxDim: number, isChessboard: boolean): string {
  if (isChessboard) {
    if (maxDim <= 4) return 'w-12 h-12 min-[380px]:w-14 min-[380px]:h-14 sm:w-16 sm:h-16 text-xl min-[380px]:text-2xl sm:text-3xl';
    if (maxDim <= 8) return 'w-9 h-9 sm:w-12 sm:h-12 text-base sm:text-xl';
    return 'w-8 h-8 text-sm';
  }
  if (maxDim <= 5) return 'min-w-[2.75rem] sm:min-w-[3.25rem] h-10 sm:h-12 px-1.5 sm:px-2 text-xs sm:text-sm';
  if (maxDim <= 8) return 'min-w-[2.25rem] sm:min-w-[2.5rem] h-9 sm:h-10 px-1 sm:px-1.5 text-xs';
  return 'min-w-[2rem] h-8 px-1 text-[11px]';
}

export function GridTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: GridTemplateProps) {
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
        const stack = currentStep.stack ?? [];
        const isChessboard = grid ? detectChessboard(config, grid) : false;
        const maxDim = grid ? Math.max(grid.rows, grid.cols) : 4;
        const cellSizeClass = getCellSizeClass(maxDim, isChessboard);

        return (
          <div className="flex flex-col gap-4 min-w-0 w-full">
            {grid ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3 min-w-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 m-0 truncate">
                      {grid.label ?? (isChessboard ? 'Chessboard' : '2D Grid')}
                    </h2>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                      {grid.rows}×{grid.cols}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-400">
                    {isChessboard ? (
                      <>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/50 border border-sky-400 inline-block" />
                          Placed
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/50 border border-emerald-400 inline-block" />
                          Safe / Solution
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/50 border border-rose-400 inline-block" />
                          Conflict
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/50 border border-amber-400 inline-block" />
                          Backtrack
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/50 border border-amber-400 inline-block" />
                          Current
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/50 border border-emerald-400 inline-block" />
                          Found / Safe
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/50 border border-rose-400 inline-block" />
                          Conflict
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="w-full overflow-x-auto bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 sm:p-4">
                  <div className="w-max mx-auto flex flex-col gap-1">
                    <div className="flex items-center gap-1 pl-6">
                      {Array.from({ length: grid.cols }, (_, c) => (
                        <div
                          key={`col-${c}`}
                          className={`${cellSizeClass} !h-5 flex items-center justify-center text-[10px] font-mono text-slate-500`}
                        >
                          {c}
                        </div>
                      ))}
                    </div>

                    {Array.from({ length: grid.rows }, (_, r) => (
                      <div key={`row-${r}`} className="flex items-center gap-1">
                        <div className="w-5 text-right pr-1 text-[10px] font-mono text-slate-500 select-none shrink-0">
                          {r}
                        </div>
                        {Array.from({ length: grid.cols }, (_, c) => {
                          const cell = grid.cells[r]?.[c] ?? null;
                          const hlKind = grid.hl?.[`${r},${c}`];
                          const isQueen = cell === '♛' || cell === '♕' || cell === 'Q';
                          const isDarkSquare = (r + c) % 2 === 1;
                          const baseSquare = isChessboard
                            ? isDarkSquare
                              ? 'bg-slate-950/95 border-slate-800 text-slate-200'
                              : 'bg-slate-800/65 border-slate-700/70 text-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-200';
                          const hlClass = hlKind
                            ? HIGHLIGHT_CLASSES[hlKind]
                            : isQueen
                            ? HIGHLIGHT_CLASSES.placed
                            : baseSquare;

                          return (
                            <div
                              key={`${r}-${c}`}
                              data-grid-cell={`${r},${c}`}
                              data-grid-hl={hlKind ?? 'none'}
                              className={`${cellSizeClass} rounded-lg border font-mono font-bold flex items-center justify-center transition-all duration-200 select-none ${hlClass}`}
                            >
                              {cell !== null ? (
                                <span>{cell}</span>
                              ) : isChessboard && hlKind === 'conflict' ? (
                                <span className="text-rose-300 text-xs font-bold">✕</span>
                              ) : !isChessboard ? (
                                <span className="text-slate-600 text-xs">·</span>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl text-xs text-slate-400">
                No grid state recorded for this step.
              </div>
            )}

            {stack.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 m-0 truncate">
                    Call Stack
                  </h2>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                    Depth {stack.length}
                  </span>
                </div>

                <div className="flex flex-col-reverse gap-1.5 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 min-w-0">
                  {stack.map((frame, idx) => {
                    const isTop = idx === stack.length - 1;
                    return (
                      <div
                        key={`${frame}-${idx}`}
                        className={`px-3 py-2 rounded-lg font-mono text-xs flex items-center justify-between gap-2 border min-w-0 overflow-hidden ${
                          isTop
                            ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <span className="truncate min-w-0">{frame}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {isTop ? 'ACTIVE' : `#${idx + 1}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      }}
    />
  );
}
