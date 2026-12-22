import type { MutableRefObject } from 'react';
import type {
  HighlightKind,
  LinkedListNode,
  VisualizerConfig,
} from '../lib/types/visualizer';
import { POINTER_BADGE_CLASS } from './templateStyles';
import { TemplateShell } from './TemplateShell';
import type {
  VisualizerDisplayOptions,
  VisualizerPlaybackController,
  VisualizerStepEvent,
} from './displayOptions';

interface LinkedListTemplateProps {
  config: VisualizerConfig;
  presetIndex?: number;
  embedded?: boolean;
  displayOptions?: Partial<VisualizerDisplayOptions>;
  onStepChange?: (event: VisualizerStepEvent) => void;
  controlRef?: MutableRefObject<VisualizerPlaybackController | null>;
}

const NODE_STYLE: Record<HighlightKind, string> = {
  default: 'bg-slate-900 border-slate-700 text-slate-200',
  current:
    'bg-amber-500/20 border-2 border-amber-400 text-amber-100 scale-105 shadow-lg shadow-amber-500/15',
  visited: 'bg-sky-500/15 border-sky-400/70 text-sky-200',
  insert:
    'bg-emerald-500/25 border-2 border-emerald-400 text-emerald-100 scale-105 shadow-lg shadow-emerald-500/20',
  delete:
    'bg-rose-500/25 border-2 border-rose-400 text-rose-200 ring-2 ring-rose-400/50',
  swap: 'bg-indigo-500/25 border-2 border-indigo-400 text-indigo-100',
  found:
    'bg-emerald-500/25 border-2 border-emerald-400 text-emerald-100 shadow-lg shadow-emerald-500/15',
  sorted: 'bg-emerald-500/20 border-emerald-400/80 text-emerald-200',
  compare: 'bg-amber-500/15 border-amber-400/70 text-amber-200',
  frontier: 'bg-indigo-500/20 border-indigo-400/70 text-indigo-200',
  path: 'bg-emerald-500/25 border-emerald-400 text-emerald-100',
};

function orderNodesFromHead(
  nodes: LinkedListNode[],
  headId?: string | null
): { ordered: LinkedListNode[]; hasCycle: boolean } {
  if (nodes.length === 0) return { ordered: [], hasCycle: false };
  const map = new Map(nodes.map((n) => [n.id, n]));
  const start = (headId && map.get(headId)) || nodes[0]!;
  const ordered: LinkedListNode[] = [];
  const seen = new Set<string>();
  let curr: LinkedListNode | undefined = start;
  let hasCycle = false;

  while (curr) {
    if (seen.has(curr.id)) {
      hasCycle = true;
      break;
    }
    seen.add(curr.id);
    ordered.push(curr);
    curr = curr.nextId ? map.get(curr.nextId) : undefined;
  }

  for (const n of nodes) {
    if (!seen.has(n.id)) {
      ordered.push(n);
    }
  }

  return { ordered, hasCycle };
}

export function LinkedListTemplate({
  config,
  presetIndex = 0,
  embedded = true,
  displayOptions,
  onStepChange,
  controlRef,
}: LinkedListTemplateProps) {
  return (
    <TemplateShell
      config={config}
      presetIndex={presetIndex}
      embedded={embedded}
      displayOptions={displayOptions}
      onStepChange={onStepChange}
      controlRef={controlRef}
      renderStage={({ currentStep }) => {
        const ll = currentStep.linkedList ?? null;
        const { ordered, hasCycle } = ll
          ? orderNodesFromHead(ll.nodes, ll.headId)
          : { ordered: [], hasCycle: false };

        const ptrsByNode = new Map<
          string,
          Array<{ name: string; color: keyof typeof POINTER_BADGE_CLASS }>
        >();
        for (const ptr of ll?.pointers ?? []) {
          if (!ptr.nodeId) continue;
          const list = ptrsByNode.get(ptr.nodeId) ?? [];
          list.push({ name: ptr.name, color: ptr.color ?? 'sky' });
          ptrsByNode.set(ptr.nodeId, list);
        }

        const nodeMap = new Map((ll?.nodes ?? []).map((n) => [n.id, n]));

        return (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4 min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 m-0">
                  Linked List & Next Pointers
                </h2>
                {hasCycle && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Cycle Linked
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Current
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Visited
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Insert / Found
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" /> Delete
                </span>
              </div>
            </div>

            {ll && ordered.length > 0 ? (
              <div className="w-full overflow-x-auto bg-slate-950/60 border border-slate-800/80 rounded-xl">
                <div className="w-max min-w-full mx-auto p-4 sm:p-5 flex flex-nowrap sm:flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                {ordered.map((node) => {
                  const ptrs = ptrsByNode.get(node.id) ?? [];
                  const hl = node.hl ?? 'default';
                  const nextTarget = node.nextId ? nodeMap.get(node.nextId) : null;
                  const nextLabel = nextTarget ? String(nextTarget.value) : 'null';

                  return (
                    <div
                      key={node.id}
                      data-ll-node={node.id}
                      className="flex items-center gap-2.5"
                    >
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="min-h-[1.25rem] flex flex-wrap items-center justify-center gap-1">
                          {ptrs.map((p) => (
                            <span
                              key={`${p.name}-${node.id}`}
                              className={`px-1.5 py-0.5 text-[10px] font-bold font-mono rounded shadow ${POINTER_BADGE_CLASS[p.color]}`}
                            >
                              {p.name}
                            </span>
                          ))}
                        </div>
                        <div
                          className={`flex items-stretch rounded-xl border font-mono transition-all duration-200 overflow-hidden ${NODE_STYLE[hl]}`}
                        >
                          <div className="px-3.5 py-2.5 flex flex-col items-center justify-center min-w-[3.25rem]">
                            <span className="text-base font-bold">{node.value}</span>
                            <span className="text-[9px] opacity-60">val</span>
                          </div>
                          <div className="px-2.5 py-2.5 border-l border-slate-700/70 bg-slate-950/40 flex flex-col items-center justify-center min-w-[2.5rem]">
                            <span className="text-xs font-semibold text-sky-300">
                              {nextLabel}
                            </span>
                            <span className="text-[9px] opacity-60">next</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center text-slate-500 font-mono text-sm select-none mt-4">
                        {node.nextId ? (
                          <span className="text-sky-400 font-bold">→</span>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-500">
                            → null
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            ) : (
              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-5 text-xs text-slate-400">
                No linked list state recorded for this step.
              </div>
            )}
          </div>
        );
      }}
    />
  );
}
