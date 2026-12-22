import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const { reactFlowPropsHolder, capturedHandles } = vi.hoisted(() => ({
  reactFlowPropsHolder: { current: null as Record<string, any> | null },
  capturedHandles: [] as Array<{ id?: string; type: string; position: string }>,
}));

vi.mock('reactflow/dist/style.css', () => ({}));

vi.mock('reactflow', async () => {
  const actual = await vi.importActual<typeof import('reactflow')>('reactflow');
  return {
    ...actual,
    ReactFlow: (props: Record<string, any>) => {
      reactFlowPropsHolder.current = props;
      return React.createElement('div', { 'data-testid': 'reactflow-mock' }, props.children);
    },
    Background: () => null,
    Controls: () => null,
    MiniMap: () => null,
    Handle: (props: { id?: string; type: string; position: string }) => {
      capturedHandles.push({
        id: props.id,
        type: props.type,
        position: props.position,
      });
      return React.createElement('div', { 'data-handle-id': props.id });
    },
  };
});

import { Position } from 'reactflow';
import VisualizationCanvas from '../VisualizationCanvas.js';
import TreeNode from '../nodes/TreeNode.js';
import GraphNode from '../nodes/GraphNode.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import { bstInsertionGenerator } from '../../../../shared/generators/bstInsertion.js';
import { graphBfsGenerator } from '../../../../shared/generators/graphBfs.js';
import linkedListFixture from '../../../../shared/generators/fixtures/linked-list-traversal.json' with { type: 'json' };
import { validateTrace } from '../../types/vep.js';

describe('VisualizationCanvas & Custom Node Handle Integration', () => {
  let activeRoot: Root | null = null;

  beforeEach(() => {
    setupDomGlobals();
    reactFlowPropsHolder.current = null;
    capturedHandles.length = 0;

    usePlaybackStore.setState({
      trace: null,
      currentStep: 0,
      isPlaying: false,
    });
  });

  afterEach(async () => {
    if (activeRoot) {
      await act(async () => {
        activeRoot!.unmount();
      });
      activeRoot = null;
    }
  });

  async function mountElement(element: React.ReactElement) {
    const container = (globalThis as any).document.createElement('div');
    activeRoot = createRoot(container);
    await act(async () => {
      activeRoot!.render(element);
    });
    return container;
  }

  it('registers array-cell, linked-list-node, tree-node, and graph-node in nodeTypes', async () => {
    const trace = bstInsertionGenerator.generate(bstInsertionGenerator.defaultInput);
    usePlaybackStore.getState().setTrace(trace);

    await mountElement(React.createElement(VisualizationCanvas));

    const props = reactFlowPropsHolder.current;
    expect(props).not.toBeNull();
    expect(props?.nodeTypes).toBeDefined();
    expect(Object.keys(props?.nodeTypes)).toEqual(
      expect.arrayContaining([
        'array-cell',
        'linked-list-node',
        'tree-node',
        'graph-node',
      ])
    );
    expect(props?.nodeTypes['tree-node']).toBe(TreeNode);
    expect(props?.nodeTypes['graph-node']).toBe(GraphNode);
  });

  it('forwards BST node IDs, types, metadata, and left/right -> top edge handles', async () => {
    const trace = bstInsertionGenerator.generate(bstInsertionGenerator.defaultInput);
    usePlaybackStore.getState().setTrace(trace);
    // Navigate to final step containing all 8 nodes and 7 tree edges
    usePlaybackStore.getState().goToStep(trace.steps.length - 1);

    await mountElement(React.createElement(VisualizationCanvas));

    const props = reactFlowPropsHolder.current!;
    const rfNodes = props.nodes as Array<Record<string, any>>;
    const rfEdges = props.edges as Array<Record<string, any>>;

    expect(rfNodes).toHaveLength(8);
    for (const rfNode of rfNodes) {
      expect(rfNode.type).toBe('tree-node');
      expect(rfNode.id).toMatch(/^bst-node-/);
      expect(rfNode.data.metadata).toEqual(
        expect.objectContaining({
          value: rfNode.data.value,
        })
      );
    }

    expect(rfEdges).toHaveLength(7);
    const edge50To30 = rfEdges.find(
      (e) => e.source === 'bst-node-50' && e.target === 'bst-node-30'
    );
    expect(edge50To30?.sourceHandle).toBe('left');
    expect(edge50To30?.targetHandle).toBe('top');

    const edge40To45 = rfEdges.find(
      (e) => e.source === 'bst-node-40' && e.target === 'bst-node-45'
    );
    expect(edge40To45?.sourceHandle).toBe('right');
    expect(edge40To45?.targetHandle).toBe('top');
  });

  it('forwards Graph BFS node IDs, types, metadata, and explicit handle IDs', async () => {
    const trace = graphBfsGenerator.generate(graphBfsGenerator.defaultInput);
    usePlaybackStore.getState().setTrace(trace);
    usePlaybackStore.getState().goToStep(trace.steps.length - 1);

    await mountElement(React.createElement(VisualizationCanvas));

    const props = reactFlowPropsHolder.current!;
    const rfNodes = props.nodes as Array<Record<string, any>>;
    const rfEdges = props.edges as Array<Record<string, any>>;
    const expectedStep = trace.steps[trace.steps.length - 1];

    expect(rfNodes).toHaveLength(7);
    for (const rfNode of rfNodes) {
      expect(rfNode.type).toBe('graph-node');
      expect(rfNode.id).toMatch(/^node-[A-G]$/);
      const sourceNode = expectedStep.nodes.find((n) => n.id === rfNode.id)!;
      expect(rfNode.data.metadata).toEqual(sourceNode.metadata);
    }

    expect(rfEdges).toHaveLength(expectedStep.edges.length);
    for (const expectedEdge of expectedStep.edges) {
      const rfEdge = rfEdges.find((e) => e.id === expectedEdge.id);
      expect(rfEdge).toBeDefined();
      expect(rfEdge?.source).toBe(expectedEdge.from);
      expect(rfEdge?.target).toBe(expectedEdge.to);
      expect(rfEdge?.sourceHandle).toBe(expectedEdge.sourceHandle);
      expect(rfEdge?.targetHandle).toBe(expectedEdge.targetHandle);
    }
  });

  it('keeps legacy edges without handles valid with undefined sourceHandle and targetHandle', async () => {
    const legacyTrace = validateTrace(linkedListFixture);
    usePlaybackStore.getState().setTrace(legacyTrace);

    await mountElement(React.createElement(VisualizationCanvas));

    const props = reactFlowPropsHolder.current!;
    const rfNodes = props.nodes as Array<Record<string, any>>;
    const rfEdges = props.edges as Array<Record<string, any>>;

    expect(rfNodes.every((n) => n.type === 'linked-list-node')).toBe(true);
    expect(rfEdges).toHaveLength(3);
    for (const rfEdge of rfEdges) {
      expect(rfEdge.sourceHandle).toBeUndefined();
      expect(rfEdge.targetHandle).toBeUndefined();
    }
  });

  it('renders TreeNode with exact top target handle and left/right source handles', async () => {
    await mountElement(
      React.createElement(TreeNode as any, {
        id: 'bst-node-50',
        type: 'tree-node',
        data: {
          kind: 'tree-node',
          value: 50,
          highlight: 'idle',
          label: 'val: 50',
        },
        selected: false,
        isConnectable: false,
        xPos: 0,
        yPos: 0,
        zIndex: 0,
        dragging: false,
      })
    );

    expect(capturedHandles).toHaveLength(3);
    expect(capturedHandles).toEqual(
      expect.arrayContaining([
        { id: 'top', type: 'target', position: Position.Top },
        { id: 'left', type: 'source', position: Position.Bottom },
        { id: 'right', type: 'source', position: Position.Bottom },
      ])
    );
  });

  it('renders GraphNode with all four directional source and target handles', async () => {
    await mountElement(
      React.createElement(GraphNode as any, {
        id: 'node-A',
        type: 'graph-node',
        data: {
          kind: 'graph-node',
          value: 'A',
          highlight: 'active',
          label: 'A',
        },
        selected: false,
        isConnectable: false,
        xPos: 0,
        yPos: 0,
        zIndex: 0,
        dragging: false,
      })
    );

    expect(capturedHandles).toHaveLength(8);
    expect(capturedHandles).toEqual(
      expect.arrayContaining([
        { id: 'top-target', type: 'target', position: Position.Top },
        { id: 'top-source', type: 'source', position: Position.Top },
        { id: 'left-target', type: 'target', position: Position.Left },
        { id: 'left-source', type: 'source', position: Position.Left },
        { id: 'right-target', type: 'target', position: Position.Right },
        { id: 'right-source', type: 'source', position: Position.Right },
        { id: 'bottom-target', type: 'target', position: Position.Bottom },
        { id: 'bottom-source', type: 'source', position: Position.Bottom },
      ])
    );
  });
});
