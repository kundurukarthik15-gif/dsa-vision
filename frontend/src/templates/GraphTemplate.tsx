import type { MutableRefObject } from 'react';
import type {
  GraphNodeState,
  HighlightKind,
  VisualizerConfig,
} from '../lib/types/visualizer';
import { TemplateShell } from './TemplateShell';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface GraphTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

const NODE_PALETTE: Record<
  HighlightKind,
  { fill: string; stroke: string; text: string }
> = {
  default: { fill: '#0f172a', stroke: '#475569', text: '#e2e8f0' },
  current: { fill: '#78350f', stroke: '#fbbf24', text: '#fef3c7' },
  visited: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
  frontier: { fill: '#0c4a6e', stroke: '#38bdf8', text: '#e0f2fe' },
  found: { fill: '#065f46', stroke: '#10b981', text: '#ecfdf5' },
  path: { fill: '#065f46', stroke: '#34d399', text: '#ecfdf5' },
  compare: { fill: '#312e81', stroke: '#818cf8', text: '#e0e7ff' },
  insert: { fill: '#065f46', stroke: '#10b981', text: '#ecfdf5' },
  delete: { fill: '#881337', stroke: '#fb7185', text: '#ffe4e6' },
  swap: { fill: '#312e81', stroke: '#a5b4fc', text: '#eef2ff' },
  sorted: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
};

const EDGE_COLOR: Record<HighlightKind, string> = {
  default: '#334155',
  current: '#fbbf24',
  compare: '#818cf8',
  visited: '#0ea5e9',
  path: '#34d399',
  found: '#34d399',
  frontier: '#38bdf8',
  insert: '#10b981',
  delete: '#fb7185',
  swap: '#a5b4fc',
  sorted: '#34d399',
};

function resolveGraphPositions(nodes: GraphNodeState[]): Map<string, { x: number; y: number }> {
  const map = new Map<string, { x: number; y: number }>();
  const n = nodes.length;
  nodes.forEach((node, idx) => {
    if (typeof node.x === 'number' && typeof node.y === 'number') {
      map.set(node.id, { x: node.x, y: node.y });
    } else {
      const angle = (2 * Math.PI * idx) / Math.max(1, n) - Math.PI / 2;
      map.set(node.id, {
        x: Math.round(250 + 150 * Math.cos(angle)),
        y: Math.round(135 + 85 * Math.sin(angle)),
      });
    }
  });
  return map;
}

export function GraphTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: GraphTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ currentStep }) => {
        const gs = currentStep.graphState ?? null;
        const posMap = gs ? resolveGraphPositions(gs.nodes) : new Map();
        const isTopo = config.meta.algorithm.toLowerCase().includes('topological');

        return (
          <div className="flex flex-col gap-4 min-w-0 w-full">
            <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                  {isTopo ? 'DAG & Kahn In-Degrees' : 'Graph Topology & Traversal'}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9BA3AE]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F08A4B] inline-block" /> Current
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#5B82FF] inline-block" /> Frontier
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#2DD4A7] inline-block" /> Visited / Path
                  </span>
                </div>
              </div>

              {gs && gs.nodes.length > 0 ? (
                <div className="w-full overflow-x-auto bg-[#0A0C0D] border border-white/10 rounded-xl p-2.5 sm:p-3">
                  <svg
                    viewBox="0 0 500 265"
                    className="w-full min-w-[280px] max-w-[600px] h-auto mx-auto block"
                    role="img"
                    aria-label="Graph traversal visualization"
                  >
                    <defs>
                      <marker
                        id="dsa-graph-arrow"
                        markerWidth="8"
                        markerHeight="8"
                        refX="22"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M0,0 L0,6 L7,3 z" fill="#64748b" />
                      </marker>
                      <marker
                        id="dsa-graph-arrow-path"
                        markerWidth="8"
                        markerHeight="8"
                        refX="22"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M0,0 L0,6 L7,3 z" fill="#34d399" />
                      </marker>
                    </defs>

                    {gs.edges.map((edge, idx) => {
                      const p1 = posMap.get(edge.from);
                      const p2 = posMap.get(edge.to);
                      if (!p1 || !p2) return null;
                      const eHl = edge.hl ?? 'default';
                      const stroke = EDGE_COLOR[eHl] ?? EDGE_COLOR.default;
                      const mx = (p1.x + p2.x) / 2;
                      const my = (p1.y + p2.y) / 2;
                      return (
                        <g key={`e-${edge.from}-${edge.to}-${idx}`}>
                          <line
                            x1={p1.x}
                            y1={p1.y}
                            x2={p2.x}
                            y2={p2.y}
                            stroke={stroke}
                            strokeWidth={eHl === 'path' || eHl === 'current' ? 3 : 2}
                            markerEnd={
                              edge.directed
                                ? eHl === 'path'
                                  ? 'url(#dsa-graph-arrow-path)'
                                  : 'url(#dsa-graph-arrow)'
                                : undefined
                            }
                          />
                          {edge.weight !== undefined && (
                            <g>
                              <circle cx={mx} cy={my} r={10} fill="#020617" stroke="#334155" strokeWidth={1} />
                              <text
                                x={mx}
                                y={my + 3.5}
                                textAnchor="middle"
                                fill="#cbd5e1"
                                fontSize="10"
                                fontWeight="700"
                                fontFamily="monospace"
                              >
                                {edge.weight}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}

                    {gs.nodes.map((node) => {
                      const pt = posMap.get(node.id);
                      if (!pt) return null;
                      const hl: HighlightKind =
                        node.hl ??
                        (gs.currentId === node.id
                          ? 'current'
                          : gs.visited.includes(node.id)
                          ? 'visited'
                          : gs.frontier.includes(node.id)
                          ? 'frontier'
                          : 'default');
                      const palette = NODE_PALETTE[hl] ?? NODE_PALETTE.default;
                      return (
                        <g key={node.id} data-graph-node={node.id}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={22}
                            fill={palette.fill}
                            stroke={palette.stroke}
                            strokeWidth={hl === 'default' ? 2 : 3}
                          />
                          <text
                            x={pt.x}
                            y={pt.y + 4}
                            textAnchor="middle"
                            fill={palette.text}
                            fontSize="13"
                            fontWeight="700"
                            fontFamily="monospace"
                          >
                            {node.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-5 text-xs text-slate-400">
                  No graph state recorded for this step.
                </div>
              )}

              {gs && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Visited:
                    </span>
                    {gs.visited.length > 0 ? (
                      gs.visited.map((id) => (
                        <span
                          key={`vis-${id}`}
                          className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/35 text-emerald-200 font-mono"
                        >
                          {id}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-500 font-mono">[]</span>
                    )}
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Frontier:
                    </span>
                    {gs.frontier.length > 0 ? (
                      gs.frontier.map((id) => (
                        <span
                          key={`fr-${id}`}
                          className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/35 text-sky-200 font-mono"
                        >
                          {id}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-500 font-mono">[]</span>
                    )}
                  </div>
                </div>
              )}

              {gs?.distances && (
                <div className="bg-[#0A0C0D] border border-white/10 rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA3AE] mr-1">
                    {isTopo ? 'In-Degrees:' : 'Distances:'}
                  </span>
                  {Object.entries(gs.distances).map(([k, v]) => (
                    <span
                      key={`dist-${k}`}
                      className="px-2 py-0.5 rounded bg-[#171B1E] border border-white/10 text-[#F3F5F7]"
                    >
                      {k}: <strong className="text-[#5B82FF]">{String(v)}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      }}
    />
  );
}
