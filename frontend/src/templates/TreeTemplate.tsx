import type { MutableRefObject } from 'react';
import type {
  HighlightKind,
  TreeNodeState,
  TreeState,
  VisualizerConfig,
} from '../lib/types/visualizer';
import { TemplateShell } from './TemplateShell';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface TreeTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

interface PositionedTreeNode {
  node: TreeNodeState;
  x: number;
  y: number;
}

interface TreeEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  side: 'L' | 'R';
}

const NODE_SVG_STYLES: Record<
  HighlightKind,
  { fill: string; stroke: string; text: string }
> = {
  default: { fill: '#0f172a', stroke: '#334155', text: '#e2e8f0' },
  current: { fill: '#78350f', stroke: '#fbbf24', text: '#fef3c7' },
  visited: { fill: '#0c4a6e', stroke: '#38bdf8', text: '#e0f2fe' },
  found: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
  sorted: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
  insert: { fill: '#065f46', stroke: '#10b981', text: '#ecfdf5' },
  delete: { fill: '#881337', stroke: '#fb7185', text: '#ffe4e6' },
  compare: { fill: '#312e81', stroke: '#818cf8', text: '#e0e7ff' },
  swap: { fill: '#312e81', stroke: '#a5b4fc', text: '#eef2ff' },
  frontier: { fill: '#312e81', stroke: '#818cf8', text: '#e0e7ff' },
  path: { fill: '#064e3b', stroke: '#34d399', text: '#d1fae5' },
};

function computeTreeLayout(treeState: TreeState): {
  width: number;
  height: number;
  positioned: PositionedTreeNode[];
  edges: TreeEdge[];
} {
  const nodes = treeState.nodes;
  if (nodes.length === 0) {
    return { width: 400, height: 180, positioned: [], edges: [] };
  }

  const map = new Map(nodes.map((n) => [n.id, n]));
  const childIds = new Set<string>();
  for (const n of nodes) {
    if (n.leftId) childIds.add(n.leftId);
    if (n.rightId) childIds.add(n.rightId);
  }
  const rootId =
    (treeState.rootId && map.has(treeState.rootId) ? treeState.rootId : null) ??
    nodes.find((n) => !childIds.has(n.id))?.id ??
    nodes[0]!.id;

  const coords = new Map<string, { x: number; y: number }>();
  let nextSlot = 0;
  let maxDepth = 0;
  const visited = new Set<string>();

  const dfsLayout = (id: string | null | undefined, depth: number) => {
    if (!id || visited.has(id)) return;
    const node = map.get(id);
    if (!node) return;
    visited.add(id);
    if (depth > maxDepth) maxDepth = depth;
    dfsLayout(node.leftId, depth + 1);
    const x = 60 + nextSlot * 68;
    const y = 48 + depth * 74;
    nextSlot += 1;
    coords.set(id, { x, y });
    dfsLayout(node.rightId, depth + 1);
  };

  dfsLayout(rootId, 0);

  // Place any disconnected nodes gracefully
  for (const n of nodes) {
    if (!coords.has(n.id)) {
      coords.set(n.id, { x: 60 + nextSlot * 68, y: 48 });
      nextSlot += 1;
    }
  }

  const positioned: PositionedTreeNode[] = nodes.map((node) => {
    const pt = coords.get(node.id) ?? { x: 60, y: 48 };
    return { node, x: pt.x, y: pt.y };
  });

  const edges: TreeEdge[] = [];
  for (const node of nodes) {
    const pCoord = coords.get(node.id);
    if (!pCoord) continue;
    if (node.leftId && coords.has(node.leftId)) {
      const lCoord = coords.get(node.leftId)!;
      edges.push({ fromX: pCoord.x, fromY: pCoord.y, toX: lCoord.x, toY: lCoord.y, side: 'L' });
    }
    if (node.rightId && coords.has(node.rightId)) {
      const rCoord = coords.get(node.rightId)!;
      edges.push({ fromX: pCoord.x, fromY: pCoord.y, toX: rCoord.x, toY: rCoord.y, side: 'R' });
    }
  }

  const width = Math.max(420, nextSlot * 68 + 60);
  const height = Math.max(200, (maxDepth + 1) * 74 + 44);
  return { width, height, positioned, edges };
}

export function TreeTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: TreeTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ currentStep }) => {
        const treeState = currentStep.treeState ?? null;
        const layout = treeState ? computeTreeLayout(treeState) : null;
        const isHeap =
          config.meta.algorithm.toLowerCase().includes('heap') ||
          Boolean(treeState?.nodes[0]?.id.startsWith('h'));

        return (
          <div className="bg-[#121517] border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3AE] m-0">
                {isHeap ? 'Max-Heap Tree & Level Array' : 'Binary Tree / BST Hierarchy'}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9BA3AE]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F08A4B] inline-block" /> Current
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5B82FF] inline-block" /> Visited
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2DD4A7] inline-block" /> Found / Sorted
                </span>
              </div>
            </div>

            {treeState && layout && layout.positioned.length > 0 ? (
              <div className="w-full overflow-x-auto bg-[#0A0C0D] border border-white/10 rounded-xl p-2.5 sm:p-3">
                <svg
                  viewBox={`0 0 ${layout.width} ${layout.height}`}
                  className="w-full min-w-[280px] max-w-[640px] h-auto mx-auto block"
                  role="img"
                  aria-label="Binary tree visualization"
                >
                  {layout.edges.map((edge, idx) => (
                    <line
                      key={`edge-${idx}`}
                      x1={edge.fromX}
                      y1={edge.fromY}
                      x2={edge.toX}
                      y2={edge.toY}
                      stroke="#475569"
                      strokeWidth={2}
                    />
                  ))}
                  {layout.positioned.map(({ node, x, y }) => {
                    const hl: HighlightKind =
                      node.hl ??
                      (treeState.currentId === node.id ? 'current' : 'default');
                    const palette = NODE_SVG_STYLES[hl] ?? NODE_SVG_STYLES.default;
                    return (
                      <g key={node.id} data-tree-node={node.id}>
                        <circle
                          cx={x}
                          cy={y}
                          r={21}
                          fill={palette.fill}
                          stroke={palette.stroke}
                          strokeWidth={hl === 'default' ? 1.75 : 2.75}
                        />
                        <text
                          x={x}
                          y={y + 4}
                          textAnchor="middle"
                          fill={palette.text}
                          fontSize="13"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          {String(node.value)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-5 text-xs text-slate-400">
                No tree state recorded for this step.
              </div>
            )}

            {isHeap && treeState && treeState.nodes.length > 0 && (
              <div className="bg-[#0A0C0D] border border-white/10 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA3AE] mr-1">
                  Heap Array:
                </span>
                {treeState.nodes.map((node, idx) => {
                  const isActive = node.hl === 'current' || treeState.currentId === node.id;
                  const isSorted = node.hl === 'sorted' || node.hl === 'found';
                  return (
                    <span
                      key={`heap-arr-${node.id}`}
                      className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-lg border ${
                        isActive
                          ? 'bg-[#F08A4B]/20 border-[#F08A4B] text-[#F3F5F7]'
                          : isSorted
                          ? 'bg-[#2DD4A7]/20 border-[#2DD4A7] text-[#2DD4A7]'
                          : 'bg-[#171B1E] border-white/10 text-[#F3F5F7]'
                      }`}
                    >
                      [{idx}] {String(node.value)}
                    </span>
                  );
                })}
              </div>
            )}

            {treeState?.traversalOrder && treeState.traversalOrder.length > 0 && (
              <div className="bg-[#0A0C0D] border border-white/10 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA3AE]">
                  {isHeap ? 'Level Order:' : 'Traversal Order:'}
                </span>
                {treeState.traversalOrder.map((val, idx) => (
                  <span
                    key={`ord-${idx}`}
                    className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-indigo-500/20 text-indigo-200 border border-indigo-500/35"
                  >
                    {val}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      }}
    />
  );
}
