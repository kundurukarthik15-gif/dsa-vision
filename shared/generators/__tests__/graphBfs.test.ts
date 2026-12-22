import { describe, it, expect } from 'vitest';
import {
  generateGraphBfsTrace,
  graphBfsGenerator,
} from '../graphBfs.js';
import { isValidTrace, validateTrace } from '../../vep.js';

describe('Graph BFS Generator', () => {
  it('generates a valid trace for default input', () => {
    const trace = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);
    expect(isValidTrace(trace)).toBe(true);
    expect(trace.id).toBe('graph-bfs');
    expect(trace.steps.length).toBe(trace.totalSteps);
    expect(trace.complexity).toBeDefined();
    expect(trace.complexity?.time.worst).toBe('O(V + E)');
    expect(trace.complexity?.space).toBe('O(V)');
  });

  it('marks reachable nodes A-F visited/success and keeps disconnected node G idle in default trace', () => {
    const trace = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);
    const finalStep = trace.steps[trace.steps.length - 1];

    expect(finalStep.nodes).toHaveLength(7);
    expect(finalStep.nodes.every((n) => n.kind === 'graph-node')).toBe(true);

    for (const label of ['A', 'B', 'C', 'D', 'E', 'F']) {
      const node = finalStep.nodes.find((n) => n.id === `node-${label}`);
      expect(node).toBeDefined();
      expect(node?.highlight).toBe('success');
      expect(node?.metadata?.isVisited).toBe(true);
    }

    const nodeG = finalStep.nodes.find((n) => n.id === 'node-G');
    expect(nodeG).toBeDefined();
    expect(nodeG?.highlight).toBe('idle');
    expect(nodeG?.metadata?.isVisited).toBe(false);

    const orderVar = finalStep.variables.find((v) => v.name === 'order');
    expect(orderVar).toBeDefined();
    expect(JSON.parse(String(orderVar?.value))).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('marks node A as comparing on the first dequeue step', () => {
    const trace = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);

    const firstDequeueStep = trace.steps.find(
      (s) => s.variables.find((v) => v.name === 'action')?.value === 'dequeue'
    );
    expect(firstDequeueStep).toBeDefined();
    expect(firstDequeueStep?.variables.find((v) => v.name === 'curr')?.value).toBe('A');

    const nodeA = firstDequeueStep?.nodes.find((n) => n.id === 'node-A');
    expect(nodeA).toBeDefined();
    expect(nodeA?.highlight).toBe('comparing');
  });

  it('produces deterministic output across repeated calls with identical input', () => {
    const first = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);
    const second = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);

    expect(second).toEqual(first);
  });

  it('traverses vertices in breadth-first layer order', () => {
    // Simple tree-like DAG: A -> B, A -> C, B -> D
    const trace = generateGraphBfsTrace({
      vertices: ['A', 'B', 'C', 'D'],
      adjacencyList: {
        A: ['B', 'C'],
        B: ['D'],
        C: [],
        D: [],
      },
      startNode: 'A',
    });

    expect(isValidTrace(trace)).toBe(true);
    const finalStep = trace.steps[trace.steps.length - 1];
    const orderVar = finalStep.variables.find((v) => v.name === 'order');
    expect(orderVar).toBeDefined();

    const order = JSON.parse(String(orderVar?.value));
    // BFS from A must visit A, then level 1 (B, C), then level 2 (D)
    expect(order[0]).toBe('A');
    expect(order.slice(1, 3)).toEqual(['B', 'C']);
    expect(order[3]).toBe('D');
  });

  it('handles cycles without getting stuck in infinite loops', () => {
    // Triangle cycle: A -> B -> C -> A
    const trace = generateGraphBfsTrace({
      vertices: ['A', 'B', 'C'],
      adjacencyList: {
        A: ['B'],
        B: ['C'],
        C: ['A'],
      },
      startNode: 'A',
    });

    expect(isValidTrace(trace)).toBe(true);
    const finalStep = trace.steps[trace.steps.length - 1];
    const orderVar = finalStep.variables.find((v) => v.name === 'order');
    const order = JSON.parse(String(orderVar?.value));

    expect(order).toEqual(['A', 'B', 'C']);
    // Step explains cycle/already visited edge
    const crossStep = trace.steps.find((s) =>
      s.explanation.includes('already been discovered')
    );
    expect(crossStep).toBeDefined();
  });

  it('supports disconnected vertices without marking them visited', () => {
    // A -> B, while C and D are disconnected
    const trace = generateGraphBfsTrace({
      vertices: ['A', 'B', 'C', 'D'],
      adjacencyList: {
        A: ['B'],
        B: [],
        C: ['D'],
        D: [],
      },
      startNode: 'A',
    });

    expect(isValidTrace(trace)).toBe(true);
    const finalStep = trace.steps[trace.steps.length - 1];
    const orderVar = finalStep.variables.find((v) => v.name === 'order');
    const order = JSON.parse(String(orderVar?.value));

    // Only reachable vertices A and B are in order
    expect(order).toEqual(['A', 'B']);

    // C and D must remain 'idle' in final step
    const nodeC = finalStep.nodes.find((n) => n.value === 'C');
    const nodeD = finalStep.nodes.find((n) => n.value === 'D');
    expect(nodeC?.highlight).toBe('idle');
    expect(nodeD?.highlight).toBe('idle');

    // Reachable nodes are 'success'
    const nodeA = finalStep.nodes.find((n) => n.value === 'A');
    const nodeB = finalStep.nodes.find((n) => n.value === 'B');
    expect(nodeA?.highlight).toBe('success');
    expect(nodeB?.highlight).toBe('success');
  });

  it('throws a descriptive error when startNode is not in vertices', () => {
    expect(() =>
      generateGraphBfsTrace({
        vertices: ['A', 'B'],
        adjacencyList: { A: ['B'], B: [] },
        startNode: 'Z',
      })
    ).toThrow('Starting node "Z" does not exist in graph vertices');
  });

  it('validates sequential steps and unique edge/node IDs in every step', () => {
    const trace = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);

    // Every step must pass VEP schema validation
    validateTrace(trace);

    // Verify step index sequence
    trace.steps.forEach((step, idx) => {
      expect(step.step).toBe(idx);

      // Verify node IDs unique
      const nodeIds = new Set(step.nodes.map((n) => n.id));
      expect(nodeIds.size).toBe(step.nodes.length);

      // Verify edge IDs unique
      const edgeIds = new Set(step.edges.map((e) => e.id));
      expect(edgeIds.size).toBe(step.edges.length);

      // Verify edge references existing nodes and uses valid GraphNode handle IDs
      const validSourceHandles = new Set([
        'top-source',
        'right-source',
        'bottom-source',
        'left-source',
      ]);
      const validTargetHandles = new Set([
        'top-target',
        'right-target',
        'bottom-target',
        'left-target',
      ]);

      for (const e of step.edges) {
        expect(nodeIds.has(e.from)).toBe(true);
        expect(nodeIds.has(e.to)).toBe(true);
        expect(validSourceHandles.has(e.sourceHandle ?? '')).toBe(true);
        expect(validTargetHandles.has(e.targetHandle ?? '')).toBe(true);
      }
    });
  });
});
