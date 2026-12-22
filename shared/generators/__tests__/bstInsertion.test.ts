import { describe, it, expect } from 'vitest';
import {
  generateBstInsertionTrace,
  bstInsertionGenerator,
} from '../bstInsertion.js';
import { isValidTrace } from '../../vep.js';

describe('BST Insertion Generator', () => {
  it('generates a valid trace for default input', () => {
    const trace = bstInsertionGenerator.generate(bstInsertionGenerator.defaultInput);
    expect(isValidTrace(trace)).toBe(true);
    expect(trace.id).toBe('bst-insertion');
    expect(trace.steps.length).toBe(trace.totalSteps);
    expect(trace.complexity).toBeDefined();
    expect(trace.complexity?.time.average).toBe('O(log n)');
    expect(trace.complexity?.time.worst).toBe('O(n)');
  });

  it('builds expected 8-node default BST structure with root 50, children 30/70, inserted 45, and valid handles', () => {
    const trace = bstInsertionGenerator.generate(bstInsertionGenerator.defaultInput);
    const finalStep = trace.steps[trace.steps.length - 1];

    // 7 initial nodes [50, 30, 70, 20, 40, 60, 80] + inserted 45 = 8 tree nodes
    expect(finalStep.nodes).toHaveLength(8);
    expect(finalStep.nodes.every((n) => n.kind === 'tree-node')).toBe(true);

    const insertedNode = finalStep.nodes.find((n) => n.id === 'bst-node-45');
    expect(insertedNode).toBeDefined();
    expect(insertedNode?.value).toBe(45);
    expect(insertedNode?.highlight).toBe('success');

    // Root is 50 (has no incoming edge)
    const rootNode = finalStep.nodes.find((n) => n.id === 'bst-node-50');
    expect(rootNode).toBeDefined();
    expect(rootNode?.value).toBe(50);
    expect(finalStep.edges.some((e) => e.to === 'bst-node-50')).toBe(false);

    // 30 is left child of 50; 70 is right child of 50
    const edge50To30 = finalStep.edges.find(
      (e) => e.from === 'bst-node-50' && e.to === 'bst-node-30'
    );
    expect(edge50To30).toBeDefined();
    expect(edge50To30?.sourceHandle).toBe('left');
    expect(edge50To30?.targetHandle).toBe('top');

    const edge50To70 = finalStep.edges.find(
      (e) => e.from === 'bst-node-50' && e.to === 'bst-node-70'
    );
    expect(edge50To70).toBeDefined();
    expect(edge50To70?.sourceHandle).toBe('right');
    expect(edge50To70?.targetHandle).toBe('top');

    // Inserted edge 40 -> 45 uses right -> top
    const edge40To45 = finalStep.edges.find(
      (e) => e.from === 'bst-node-40' && e.to === 'bst-node-45'
    );
    expect(edge40To45).toBeDefined();
    expect(edge40To45?.sourceHandle).toBe('right');
    expect(edge40To45?.targetHandle).toBe('top');

    // All tree edges use valid left/right source handles and top target handle
    expect(finalStep.edges).toHaveLength(7);
    expect(
      finalStep.edges.every(
        (e) =>
          (e.sourceHandle === 'left' || e.sourceHandle === 'right') &&
          e.targetHandle === 'top'
      )
    ).toBe(true);
  });

  it('produces deterministic output across repeated calls with identical input', () => {
    const first = bstInsertionGenerator.generate(bstInsertionGenerator.defaultInput);
    const second = bstInsertionGenerator.generate(bstInsertionGenerator.defaultInput);

    expect(second).toEqual(first);
  });

  it('handles insertion into an empty tree', () => {
    const trace = generateBstInsertionTrace({
      initialValues: [],
      valueToInsert: 42,
    });

    expect(isValidTrace(trace)).toBe(true);
    expect(trace.steps.length).toBeGreaterThanOrEqual(3);

    // Initial step has 0 nodes
    expect(trace.steps[0].nodes).toHaveLength(0);

    // Final step has exactly 1 node (root)
    const finalStep = trace.steps[trace.steps.length - 1];
    expect(finalStep.nodes).toHaveLength(1);
    expect(finalStep.nodes[0].value).toBe(42);
    expect(finalStep.nodes[0].id).toBe('bst-node-42');
    expect(finalStep.nodes[0].kind).toBe('tree-node');
    expect(finalStep.nodes[0].highlight).toBe('success');
  });

  it('handles left and right child insertions with correct handle IDs', () => {
    // 1. Left insertion: insert 25 into [50]
    const leftTrace = generateBstInsertionTrace({
      initialValues: [50],
      valueToInsert: 25,
    });
    expect(isValidTrace(leftTrace)).toBe(true);
    const leftFinalStep = leftTrace.steps[leftTrace.steps.length - 1];
    expect(leftFinalStep.nodes).toHaveLength(2);
    expect(leftFinalStep.edges).toHaveLength(1);

    const leftEdge = leftFinalStep.edges[0];
    expect(leftEdge.from).toBe('bst-node-50');
    expect(leftEdge.to).toBe('bst-node-25');
    expect(leftEdge.sourceHandle).toBe('left');
    expect(leftEdge.targetHandle).toBe('top');
    expect(leftEdge.label).toBe('L');

    // 2. Right insertion: insert 75 into [50]
    const rightTrace = generateBstInsertionTrace({
      initialValues: [50],
      valueToInsert: 75,
    });
    expect(isValidTrace(rightTrace)).toBe(true);
    const rightFinalStep = rightTrace.steps[rightTrace.steps.length - 1];
    expect(rightFinalStep.nodes).toHaveLength(2);
    expect(rightFinalStep.edges).toHaveLength(1);

    const rightEdge = rightFinalStep.edges[0];
    expect(rightEdge.from).toBe('bst-node-50');
    expect(rightEdge.to).toBe('bst-node-75');
    expect(rightEdge.sourceHandle).toBe('right');
    expect(rightEdge.targetHandle).toBe('top');
    expect(rightEdge.label).toBe('R');
  });

  it('preserves stable node IDs across steps', () => {
    const trace = generateBstInsertionTrace({
      initialValues: [50, 30, 70],
      valueToInsert: 20,
    });

    const rootIds = trace.steps.map(
      (s) => s.nodes.find((n) => n.value === 50)?.id
    );
    for (const id of rootIds) {
      expect(id).toBe('bst-node-50');
    }
  });

  it('implements duplicate value policy without modifying tree structure', () => {
    const trace = generateBstInsertionTrace({
      initialValues: [50, 30, 70],
      valueToInsert: 30, // Duplicate!
    });

    expect(isValidTrace(trace)).toBe(true);
    const finalStep = trace.steps[trace.steps.length - 1];
    // Tree still contains only 3 nodes
    expect(finalStep.nodes).toHaveLength(3);

    // One of the steps must explain duplicate policy
    const duplicateStep = trace.steps.find((s) =>
      s.explanation.includes('Duplicate')
    );
    expect(duplicateStep).toBeDefined();
    expect(duplicateStep?.variables.find((v) => v.name === 'action')?.value).toBe('duplicate');
  });

  it('validates invalid inputs', () => {
    expect(() => generateBstInsertionTrace(null as any)).toThrow();
    expect(() => generateBstInsertionTrace({ valueToInsert: NaN })).toThrow();
    expect(() =>
      generateBstInsertionTrace({ initialValues: ['bad' as any], valueToInsert: 10 })
    ).toThrow();
  });
});
