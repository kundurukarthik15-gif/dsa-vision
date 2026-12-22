import type { Trace, Step, Node, Edge, Variable } from '../vep.js';
import { assertValidTrace, type TraceGenerator } from './types.js';

// ---------------------------------------------------------------------------
// Public interfaces
// ---------------------------------------------------------------------------

export interface GraphBfsInput {
  vertices: string[];
  adjacencyList: Record<string, string[]>;
  startNode: string;
  directed?: boolean;
  positions?: Record<string, { x: number; y: number }>;
}

// ---------------------------------------------------------------------------
// Canonical Python source code (1-based line indexing)
// ---------------------------------------------------------------------------

export const GRAPH_BFS_CODE = `from collections import deque

def bfs(graph, start):
    visited = set([start])
    queue = deque([start])
    order = []

    while queue:
        curr = queue.popleft()
        order.append(curr)

        for neighbor in graph.get(curr, []):
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append(neighbor)

    return order`;

// ---------------------------------------------------------------------------
// Helpers: Geometric handle assignment based on relative positions
// ---------------------------------------------------------------------------

function getHandleIds(
  fromPos: { x: number; y: number },
  toPos: { x: number; y: number }
): { sourceHandle: string; targetHandle: string } {
  const dx = toPos.x - fromPos.x;
  const dy = toPos.y - fromPos.y;

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      return { sourceHandle: 'right-source', targetHandle: 'left-target' };
    } else {
      return { sourceHandle: 'left-source', targetHandle: 'right-target' };
    }
  } else {
    if (dy >= 0) {
      return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
    } else {
      return { sourceHandle: 'top-source', targetHandle: 'bottom-target' };
    }
  }
}

// ---------------------------------------------------------------------------
// Generator implementation
// ---------------------------------------------------------------------------

export function generateGraphBfsTrace(input: GraphBfsInput): Trace {
  // 1. Validation
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Input must be an object with "vertices", "adjacencyList", and "startNode"');
  }

  const { vertices, adjacencyList, startNode } = input;
  const directed = input.directed ?? true;

  if (!Array.isArray(vertices) || vertices.length === 0) {
    throw new Error('"vertices" must be a non-empty array of vertex identifiers');
  }

  const vertexSet = new Set(vertices);
  if (vertexSet.size !== vertices.length) {
    throw new Error('"vertices" contains duplicate vertex identifiers');
  }

  if (typeof startNode !== 'string' || !vertexSet.has(startNode)) {
    throw new Error(
      `Starting node "${startNode}" does not exist in graph vertices: [${vertices.join(', ')}]`
    );
  }

  if (!adjacencyList || typeof adjacencyList !== 'object') {
    throw new Error('"adjacencyList" must be a dictionary mapping vertices to arrays of neighbors');
  }

  // Validate adjacency list entries
  for (const [u, neighbors] of Object.entries(adjacencyList)) {
    if (!vertexSet.has(u)) {
      throw new Error(`Adjacency list key "${u}" is not in vertices`);
    }
    if (!Array.isArray(neighbors)) {
      throw new Error(`Neighbors for "${u}" must be an array`);
    }
    for (const v of neighbors) {
      if (!vertexSet.has(v)) {
        throw new Error(`Neighbor "${v}" of vertex "${u}" is not in vertices`);
      }
    }
  }

  // Default coordinate positions if not provided
  const positions: Record<string, { x: number; y: number }> = {};
  if (input.positions) {
    for (const v of vertices) {
      positions[v] = input.positions[v] ?? { x: 200, y: 200 };
    }
  } else {
    // Distribute vertices in a circle if no positions given
    const radius = 180;
    const centerX = 350;
    const centerY = 220;
    vertices.forEach((v, idx) => {
      const angle = (2 * Math.PI * idx) / vertices.length - Math.PI / 2;
      positions[v] = {
        x: Math.round(centerX + radius * Math.cos(angle)),
        y: Math.round(centerY + radius * Math.sin(angle)),
      };
    });
  }

  // Build canonical edge list
  interface CanonicalEdge {
    id: string;
    from: string;
    to: string;
    sourceHandle: string;
    targetHandle: string;
  }

  const edgeMap = new Map<string, CanonicalEdge>();

  for (const u of vertices) {
    const neighbors = adjacencyList[u] ?? [];
    for (const v of neighbors) {
      const edgeId = `edge-${u}-${v}`;
      if (!edgeMap.has(edgeId)) {
        const { sourceHandle, targetHandle } = getHandleIds(positions[u], positions[v]);
        edgeMap.set(edgeId, {
          id: edgeId,
          from: u,
          to: v,
          sourceHandle,
          targetHandle,
        });
      }
    }
  }

  const steps: Step[] = [];

  // Helper to build a step snapshot
  function addStep(
    explanation: string,
    sourceLine: number,
    nodeHighlights: Record<string, Node['highlight']> = {},
    edgeHighlights: Record<string, Edge['highlight']> = {},
    queue: string[] = [],
    order: string[] = [],
    curr: string | null = null,
    neighbor: string | null = null,
    action: string = 'traverse'
  ) {
    const nodes: Node[] = vertices.map((v) => ({
      id: `node-${v}`,
      kind: 'graph-node' as const,
      label: v,
      value: v,
      position: positions[v],
      highlight: nodeHighlights[v] ?? 'idle',
      metadata: {
        vertex: v,
        isVisited: order.includes(v) || nodeHighlights[v] === 'visited' || nodeHighlights[v] === 'active',
        inQueue: queue.includes(v),
      },
    }));

    const edges: Edge[] = Array.from(edgeMap.values()).map((e) => ({
      id: e.id,
      from: `node-${e.from}`,
      to: `node-${e.to}`,
      directed,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
      highlight: edgeHighlights[e.id] ?? 'idle',
    }));

    const variables: Variable[] = [
      { name: 'queue', value: JSON.stringify(queue), type: 'array' },
      { name: 'order', value: JSON.stringify(order), type: 'array' },
      { name: 'curr', value: curr, type: curr !== null ? 'string' : 'null' },
      { name: 'neighbor', value: neighbor, type: neighbor !== null ? 'string' : 'null' },
      { name: 'action', value: action, type: 'string' },
    ];

    steps.push({
      step: steps.length,
      nodes,
      edges,
      variables,
      explanation,
      conceptTag: 'graph',
      sourceLine,
    });
  }

  // -------------------------------------------------------------------------
  // BFS Simulation
  // -------------------------------------------------------------------------

  // 1. Initial overview step
  addStep(
    `Initial graph with ${vertices.length} vertices and ${edgeMap.size} edges. Starting Breadth-First Search from "${startNode}".`,
    3,
    {},
    {},
    [],
    [],
    null,
    null,
    'start'
  );

  const visitedSet = new Set<string>([startNode]);
  const queue: string[] = [startNode];
  const order: string[] = [];
  const persistentEdgeHighlights: Record<string, Edge['highlight']> = {};

  // Step 2: Initialize visited set and queue with startNode
  addStep(
    `Initialized visited set with start vertex "${startNode}". Pushed "${startNode}" onto the queue.`,
    5,
    { [startNode]: 'active' },
    persistentEdgeHighlights,
    [...queue],
    [...order],
    null,
    null,
    'enqueue_start'
  );

  while (queue.length > 0) {
    // Step: Dequeue vertex curr
    const curr = queue.shift()!;
    order.push(curr);

    const nodeHighlights: Record<string, Node['highlight']> = {};
    for (const v of order) nodeHighlights[v] = 'visited';
    for (const q of queue) nodeHighlights[q] = 'active';
    nodeHighlights[curr] = 'comparing';

    addStep(
      `Dequeued vertex "${curr}" from the front of the queue. Added "${curr}" to traversal order.`,
      10,
      nodeHighlights,
      persistentEdgeHighlights,
      [...queue],
      [...order],
      curr,
      null,
      'dequeue'
    );

    const neighbors = adjacencyList[curr] ?? [];

    for (const n of neighbors) {
      const edgeId = `edge-${curr}-${n}`;

      if (!visitedSet.has(n)) {
        // Discovered unvisited neighbor
        visitedSet.add(n);
        queue.push(n);
        persistentEdgeHighlights[edgeId] = 'active';

        const stepNodeHighlights: Record<string, Node['highlight']> = {};
        for (const v of order) stepNodeHighlights[v] = 'visited';
        for (const q of queue) stepNodeHighlights[q] = 'active';
        stepNodeHighlights[curr] = 'comparing';
        stepNodeHighlights[n] = 'inserted'; // newly discovered neighbor

        addStep(
          `Examining edge (${curr} -> ${n}). Vertex "${n}" is not visited. Marked visited and pushed onto queue.`,
          15,
          stepNodeHighlights,
          { ...persistentEdgeHighlights, [edgeId]: 'active' },
          [...queue],
          [...order],
          curr,
          n,
          'discover_neighbor'
        );
      } else {
        // Neighbor already visited (cross/back edge)
        const stepNodeHighlights: Record<string, Node['highlight']> = {};
        for (const v of order) stepNodeHighlights[v] = 'visited';
        for (const q of queue) stepNodeHighlights[q] = 'active';
        stepNodeHighlights[curr] = 'comparing';
        if (curr !== n) {
          stepNodeHighlights[n] = 'visited';
        }

        const crossEdgeHighlights = {
          ...persistentEdgeHighlights,
          [edgeId]: persistentEdgeHighlights[edgeId] ?? 'idle',
        };

        addStep(
          `Examining edge (${curr} -> ${n}). Vertex "${n}" has already been discovered/visited. Skipping.`,
          13,
          stepNodeHighlights,
          crossEdgeHighlights,
          [...queue],
          [...order],
          curr,
          n,
          'already_visited'
        );
      }
    }

    // Finished processing curr
    nodeHighlights[curr] = 'visited';
  }

  // Completion step
  const finalHighlights: Record<string, Node['highlight']> = {};
  for (const v of vertices) {
    if (visitedSet.has(v)) {
      finalHighlights[v] = 'success';
    } else {
      finalHighlights[v] = 'idle'; // disconnected vertices remain unvisited
    }
  }

  const disconnectedCount = vertices.length - visitedSet.size;
  const disconnectedMsg =
    disconnectedCount > 0
      ? ` Note: ${disconnectedCount} disconnected vertex/vertices were not reachable from "${startNode}".`
      : '';

  addStep(
    `Queue is empty. BFS traversal complete. Final traversal order: [${order.join(', ')}].${disconnectedMsg}`,
    17,
    finalHighlights,
    persistentEdgeHighlights,
    [],
    [...order],
    null,
    null,
    'complete'
  );

  const raw: Trace = {
    id: 'graph-bfs',
    title: 'Breadth-First Search (BFS)',
    description: 'Explore a graph level by level from a starting vertex using a FIFO queue',
    language: 'python',
    track: 'dsa',
    algorithm: 'graph-bfs',
    code: GRAPH_BFS_CODE,
    input: {
      vertices,
      adjacencyList,
      startNode,
      directed,
    },
    complexity: {
      time: {
        best: 'O(V + E)',
        average: 'O(V + E)',
        worst: 'O(V + E)',
      },
      space: 'O(V)',
      notes: 'Visits every reachable vertex once and examines every incident edge once. Auxiliary space is O(V) for queue and visited set.',
    },
    totalSteps: steps.length,
    steps,
  };

  assertValidTrace(raw);
  return raw;
}

// ---------------------------------------------------------------------------
// TraceGenerator instance
// ---------------------------------------------------------------------------

export const graphBfsGenerator: TraceGenerator<GraphBfsInput> & {
  conceptTag: string;
} = {
  id: 'graph-bfs',
  title: 'Breadth-First Search (BFS)',
  description: 'Explore a graph layer by layer using a FIFO queue to find shortest paths in unweighted graphs',
  language: 'python',
  track: 'dsa',
  defaultInput: {
    vertices: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    adjacencyList: {
      A: ['B', 'C'],
      B: ['D', 'E'],
      C: ['F'],
      D: [],
      E: ['F'],
      F: [],
      G: [], // Disconnected vertex to verify disconnected handling
    },
    startNode: 'A',
    directed: true,
    positions: {
      A: { x: 120, y: 160 },
      B: { x: 280, y: 80 },
      C: { x: 280, y: 240 },
      D: { x: 440, y: 50 },
      E: { x: 440, y: 140 },
      F: { x: 440, y: 240 },
      G: { x: 440, y: 340 },
    },
  },
  conceptTag: 'graph',
  generate: generateGraphBfsTrace,
};
