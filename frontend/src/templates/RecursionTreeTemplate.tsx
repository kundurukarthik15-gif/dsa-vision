import type { MutableRefObject } from 'react';
import type {
  RecursionTreeNode,
  RecursionTreeState,
  VisualizerConfig,
} from '../lib/types/visualizer';
import { TemplateShell } from './TemplateShell';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface RecursionTreeTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

interface PlacedRecNode {
  node: RecursionTreeNode;
  x: number;
  y: number;
}

interface RecEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

const REC_STATUS_STYLE: Record<
  RecursionTreeNode['status'],
  { fill: string; stroke: string; text: string }
> = {
  active: { fill: '#78350f', stroke: '#fbbf24', text: '#fef3c7' },
  returned: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
  pruned: { fill: '#1e293b', stroke: '#64748b', text: '#94a3b8' },
};

function layoutRecursionTree(tree: RecursionTreeState): {
  width: number;
  height: number;
  placed: PlacedRecNode[];
  edges: RecEdge[];
} {
  const nodes = tree.nodes;
  if (nodes.length === 0) {
    return { width: 420, height: 180, placed: [], edges: [] };
  }

  const childrenMap = new Map<string, RecursionTreeNode[]>();
  const roots: RecursionTreeNode[] = [];

  for (const node of nodes) {
    if (!node.parentId) {
      roots.push(node);
    } else {
      const arr = childrenMap.get(node.parentId) ?? [];
      arr.push(node);
      childrenMap.set(node.parentId, arr);
    }
  }

  const rootList = roots.length > 0 ? roots : [nodes[0]!];
  const coords = new Map<string, { x: number; y: number }>();
  let leafX = 70;
  let maxDepth = 0;
  const visited = new Set<string>();

  const place = (node: RecursionTreeNode, depth: number): number => {
    if (visited.has(node.id)) return leafX;
    visited.add(node.id);
    if (depth > maxDepth) maxDepth = depth;

    const kids = childrenMap.get(node.id) ?? [];
    let x: number;
    if (kids.length === 0) {
      x = leafX;
      leafX += 116;
    } else {
      const childXs = kids.map((k) => place(k, depth + 1));
      x = (childXs[0]! + childXs[childXs.length - 1]!) / 2;
    }
    const y = 38 + depth * 64;
    coords.set(node.id, { x, y });
    return x;
  };

  for (const r of rootList) {
    place(r, 0);
  }

  const placed: PlacedRecNode[] = nodes.map((node) => {
    const pt = coords.get(node.id) ?? { x: 70, y: 38 };
    return { node, x: pt.x, y: pt.y };
  });

  const edges: RecEdge[] = [];
  for (const node of nodes) {
    if (!node.parentId) continue;
    const p = coords.get(node.parentId);
    const c = coords.get(node.id);
    if (p && c) {
      edges.push({ fromX: p.x, fromY: p.y + 15, toX: c.x, toY: c.y - 15 });
    }
  }

  const width = Math.max(440, leafX + 30);
  const height = Math.max(190, (maxDepth + 1) * 64 + 34);
  return { width, height, placed, edges };
}

export function RecursionTreeTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: RecursionTreeTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ currentStep }) => {
        const tree = currentStep.recursionTree ?? null;
        const stack = currentStep.stack ?? [];
        const layout = tree ? layoutRecursionTree(tree) : null;

        return (
          <div className="flex flex-col gap-4 min-w-0 w-full">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4 min-w-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 m-0">
                  Recursion Call Tree
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Active
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Returned
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-slate-500 inline-block" /> Pruned
                  </span>
                </div>
              </div>

              {tree && layout && layout.placed.length > 0 ? (
                <div className="w-full overflow-x-auto bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 sm:p-3">
                  <svg
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                    className="w-full min-w-[280px] max-w-[700px] h-auto mx-auto block"
                    role="img"
                    aria-label="Recursion tree visualization"
                  >
                    {layout.edges.map((edge, idx) => (
                      <line
                        key={`re-${idx}`}
                        x1={edge.fromX}
                        y1={edge.fromY}
                        x2={edge.toX}
                        y2={edge.toY}
                        stroke="#475569"
                        strokeWidth={1.75}
                      />
                    ))}
                    {layout.placed.map(({ node, x, y }) => {
                      const style = REC_STATUS_STYLE[node.status];
                      const boxWidth = Math.max(82, Math.min(130, node.label.length * 8 + 18));
                      return (
                        <g key={node.id} data-rec-node={node.id}>
                          <rect
                            x={x - boxWidth / 2}
                            y={y - 15}
                            width={boxWidth}
                            height={30}
                            rx={8}
                            fill={style.fill}
                            stroke={style.stroke}
                            strokeWidth={node.status === 'active' ? 2.5 : 1.5}
                          />
                          <text
                            x={x}
                            y={y + 4}
                            textAnchor="middle"
                            fill={style.text}
                            fontSize="11.5"
                            fontWeight="600"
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
                  No recursion tree recorded for this step.
                </div>
              )}
            </div>

            {stack.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3 min-w-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 m-0">
                    Call Stack
                  </h2>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    Depth {stack.length}
                  </span>
                </div>
                <div className="flex flex-col-reverse gap-1.5 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
                  {stack.map((frame, idx) => {
                    const isTop = idx === stack.length - 1;
                    return (
                      <div
                        key={`${frame}-${idx}`}
                        className={`px-3 py-2 rounded-lg font-mono text-xs flex items-center justify-between gap-2 border ${
                          isTop
                            ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <span className="truncate">{frame}</span>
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
