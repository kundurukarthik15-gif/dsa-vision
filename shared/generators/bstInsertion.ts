import type { Trace, Step, Node, Edge, Variable } from '../vep.js';
import { assertValidTrace, type TraceGenerator } from './types.js';

// ---------------------------------------------------------------------------
// Public interfaces
// ---------------------------------------------------------------------------

export interface BstInsertionInput {
  initialValues?: number[];
  valueToInsert: number;
}

// ---------------------------------------------------------------------------
// Canonical Python source code (1-based line indexing)
// ---------------------------------------------------------------------------

export const BST_INSERTION_CODE = `class TreeNode:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None

def insert_bst(root, val):
    if root is None:
        return TreeNode(val)

    curr = root
    while curr:
        if val == curr.val:
            return root  # Duplicate, do not insert
        elif val < curr.val:
            if curr.left is None:
                curr.left = TreeNode(val)
                return root
            curr = curr.left
        else:
            if curr.right is None:
                curr.right = TreeNode(val)
                return root
            curr = curr.right`;

// ---------------------------------------------------------------------------
// Internal BST node data structure for building initial tree & simulation
// ---------------------------------------------------------------------------

interface InternalBstNode {
  val: number;
  left: InternalBstNode | null;
  right: InternalBstNode | null;
  x: number;
  y: number;
}

const TREE_Y_ROOT = 60;
const TREE_Y_LEVEL_GAP = 90;

/**
 * Computes 2D layout positions for a BST so children do not collide.
 */
function assignPositions(
  node: InternalBstNode | null,
  depth: number,
  x: number,
  offset: number
): void {
  if (!node) return;
  node.x = x;
  node.y = TREE_Y_ROOT + depth * TREE_Y_LEVEL_GAP;
  const nextOffset = Math.max(40, offset / 2);
  if (node.left) {
    assignPositions(node.left, depth + 1, x - offset, nextOffset);
  }
  if (node.right) {
    assignPositions(node.right, depth + 1, x + offset, nextOffset);
  }
}

/**
 * Builds an internal BST from an array of numbers (ignoring duplicates in initial tree).
 */
function buildInitialBst(values: number[]): InternalBstNode | null {
  let root: InternalBstNode | null = null;

  function insert(node: InternalBstNode | null, val: number): InternalBstNode {
    if (!node) {
      return { val, left: null, right: null, x: 0, y: 0 };
    }
    if (val < node.val) {
      node.left = insert(node.left, val);
    } else if (val > node.val) {
      node.right = insert(node.right, val);
    }
    return node;
  }

  for (const v of values) {
    root = insert(root, v);
  }

  if (root) {
    assignPositions(root, 0, 400, 160);
  }

  return root;
}

/**
 * Deep clones an internal BST.
 */
function cloneTree(node: InternalBstNode | null): InternalBstNode | null {
  if (!node) return null;
  return {
    val: node.val,
    x: node.x,
    y: node.y,
    left: cloneTree(node.left),
    right: cloneTree(node.right),
  };
}

/**
 * Flattens the BST into VEP Node[] and Edge[] arrays.
 */
function snapshotTree(
  root: InternalBstNode | null,
  nodeHighlights: Record<number, Node['highlight']> = {},
  activeEdgeId?: string
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  function traverse(node: InternalBstNode | null) {
    if (!node) return;

    nodes.push({
      id: `bst-node-${node.val}`,
      kind: 'tree-node',
      label: `val: ${node.val}`,
      value: node.val,
      position: { x: Math.round(node.x), y: Math.round(node.y) },
      highlight: nodeHighlights[node.val] ?? 'idle',
      metadata: {
        value: node.val,
        hasLeft: node.left !== null,
        hasRight: node.right !== null,
      },
    });

    if (node.left) {
      const edgeId = `edge-${node.val}-${node.left.val}`;
      edges.push({
        id: edgeId,
        from: `bst-node-${node.val}`,
        to: `bst-node-${node.left.val}`,
        label: 'L',
        directed: true,
        sourceHandle: 'left',
        targetHandle: 'top',
        highlight: edgeId === activeEdgeId ? 'active' : 'idle',
      });
      traverse(node.left);
    }

    if (node.right) {
      const edgeId = `edge-${node.val}-${node.right.val}`;
      edges.push({
        id: edgeId,
        from: `bst-node-${node.val}`,
        to: `bst-node-${node.right.val}`,
        label: 'R',
        directed: true,
        sourceHandle: 'right',
        targetHandle: 'top',
        highlight: edgeId === activeEdgeId ? 'active' : 'idle',
      });
      traverse(node.right);
    }
  }

  traverse(root);
  return { nodes, edges };
}

function countNodes(node: InternalBstNode | null): number {
  if (!node) return 0;
  return 1 + countNodes(node.left) + countNodes(node.right);
}

// ---------------------------------------------------------------------------
// Generator implementation
// ---------------------------------------------------------------------------

export function generateBstInsertionTrace(input: BstInsertionInput): Trace {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Input must be an object with "valueToInsert" and optional "initialValues"');
  }

  if (typeof input.valueToInsert !== 'number' || isNaN(input.valueToInsert)) {
    throw new Error('"valueToInsert" must be a valid integer or number');
  }

  const valueToInsert = input.valueToInsert;
  const initialValues = Array.isArray(input.initialValues) ? input.initialValues : [];

  for (const v of initialValues) {
    if (typeof v !== 'number' || isNaN(v)) {
      throw new Error('"initialValues" must contain only valid numbers');
    }
  }

  // Build working BST
  let tree = buildInitialBst(initialValues);
  const steps: Step[] = [];

  // Helper to record a step
  function addStep(
    explanation: string,
    sourceLine: number,
    nodeHighlights: Record<number, Node['highlight']> = {},
    activeEdgeId?: string,
    currentVal: number | null = null,
    action: string = 'traverse'
  ) {
    const { nodes, edges } = snapshotTree(tree, nodeHighlights, activeEdgeId);
    steps.push({
      step: steps.length,
      nodes,
      edges,
      variables: [
        { name: 'valueToInsert', value: valueToInsert, type: 'integer' },
        { name: 'current', value: currentVal, type: currentVal !== null ? 'integer' : 'null' },
        { name: 'treeSize', value: countNodes(tree), type: 'integer' },
        { name: 'action', value: action, type: 'string' },
      ],
      explanation,
      conceptTag: 'tree',
      sourceLine,
    });
  }

  // 1. Initial overview step
  addStep(
    `Initial Binary Search Tree with ${initialValues.length} node(s). Ready to insert value ${valueToInsert}.`,
    7,
    {},
    undefined,
    null,
    'start'
  );

  // 2. Empty tree edge case
  if (!tree) {
    addStep(
      `Tree is empty. Checking root is None. Creating a new root node with value ${valueToInsert}.`,
      8,
      {},
      undefined,
      null,
      'check_empty'
    );

    tree = { val: valueToInsert, left: null, right: null, x: 400, y: TREE_Y_ROOT };

    addStep(
      `Inserted value ${valueToInsert} as the root of the Binary Search Tree.`,
      9,
      { [valueToInsert]: 'inserted' },
      undefined,
      valueToInsert,
      'insert_root'
    );

    addStep(
      `BST insertion complete. Tree root is ${valueToInsert}.`,
      9,
      { [valueToInsert]: 'success' },
      undefined,
      valueToInsert,
      'complete'
    );
  } else {
    // Non-empty tree: traverse and find insertion location
    const visitedNodes: number[] = [];
    let curr: InternalBstNode | null = tree;
    let inserted = false;

    while (curr && !inserted) {
      const currentVal = curr.val;

      // Step: compare valueToInsert with curr.val
      const highlights: Record<number, Node['highlight']> = {};
      for (const v of visitedNodes) highlights[v] = 'visited';
      highlights[currentVal] = 'comparing';

      addStep(
        `Comparing valueToInsert (${valueToInsert}) with current node (${currentVal}).`,
        12,
        highlights,
        undefined,
        currentVal,
        'compare'
      );

      if (valueToInsert === currentVal) {
        // Duplicate value policy: do not insert duplicate keys
        highlights[currentVal] = 'active';
        addStep(
          `Value ${valueToInsert} equals current node value ${currentVal}. Duplicate keys are not inserted into this BST.`,
          13,
          highlights,
          undefined,
          currentVal,
          'duplicate'
        );
        break;
      } else if (valueToInsert < currentVal) {
        // Go left
        visitedNodes.push(currentVal);

        if (!curr.left) {
          // Found insertion spot at left child
          const parentVal = currentVal;
          const parentOffset = Math.max(40, 160 / Math.pow(2, Math.round((curr.y - TREE_Y_ROOT) / TREE_Y_LEVEL_GAP) + 1));
          const newNodeX = curr.x - parentOffset;
          const newNodeY = curr.y + TREE_Y_LEVEL_GAP;

          curr.left = {
            val: valueToInsert,
            left: null,
            right: null,
            x: newNodeX,
            y: newNodeY,
          };

          const insertHighlights: Record<number, Node['highlight']> = {};
          for (const v of visitedNodes) insertHighlights[v] = 'visited';
          insertHighlights[parentVal] = 'active';
          insertHighlights[valueToInsert] = 'inserted';

          const edgeId = `edge-${parentVal}-${valueToInsert}`;

          addStep(
            `${valueToInsert} < ${parentVal} and left child is empty. Inserted ${valueToInsert} as the left child of ${parentVal}.`,
            16,
            insertHighlights,
            edgeId,
            valueToInsert,
            'insert_left'
          );

          inserted = true;

          // Success step
          insertHighlights[valueToInsert] = 'success';
          addStep(
            `Successfully inserted ${valueToInsert} into the Binary Search Tree.`,
            17,
            insertHighlights,
            undefined,
            valueToInsert,
            'complete'
          );
        } else {
          // Traverse into left child
          const edgeId = `edge-${currentVal}-${curr.left.val}`;
          highlights[currentVal] = 'visited';
          addStep(
            `${valueToInsert} < ${currentVal}. Moving to left child (${curr.left.val}).`,
            18,
            highlights,
            edgeId,
            currentVal,
            'move_left'
          );
          curr = curr.left;
        }
      } else {
        // Go right (valueToInsert > currentVal)
        visitedNodes.push(currentVal);

        if (!curr.right) {
          // Found insertion spot at right child
          const parentVal = currentVal;
          const parentOffset = Math.max(40, 160 / Math.pow(2, Math.round((curr.y - TREE_Y_ROOT) / TREE_Y_LEVEL_GAP) + 1));
          const newNodeX = curr.x + parentOffset;
          const newNodeY = curr.y + TREE_Y_LEVEL_GAP;

          curr.right = {
            val: valueToInsert,
            left: null,
            right: null,
            x: newNodeX,
            y: newNodeY,
          };

          const insertHighlights: Record<number, Node['highlight']> = {};
          for (const v of visitedNodes) insertHighlights[v] = 'visited';
          insertHighlights[parentVal] = 'active';
          insertHighlights[valueToInsert] = 'inserted';

          const edgeId = `edge-${parentVal}-${valueToInsert}`;

          addStep(
            `${valueToInsert} > ${parentVal} and right child is empty. Inserted ${valueToInsert} as the right child of ${parentVal}.`,
            21,
            insertHighlights,
            edgeId,
            valueToInsert,
            'insert_right'
          );

          inserted = true;

          // Success step
          insertHighlights[valueToInsert] = 'success';
          addStep(
            `Successfully inserted ${valueToInsert} into the Binary Search Tree.`,
            22,
            insertHighlights,
            undefined,
            valueToInsert,
            'complete'
          );
        } else {
          // Traverse into right child
          const edgeId = `edge-${currentVal}-${curr.right.val}`;
          highlights[currentVal] = 'visited';
          addStep(
            `${valueToInsert} > ${currentVal}. Moving to right child (${curr.right.val}).`,
            23,
            highlights,
            edgeId,
            currentVal,
            'move_right'
          );
          curr = curr.right;
        }
      }
    }
  }

  const raw: Trace = {
    id: 'bst-insertion',
    title: 'BST Insertion',
    description: 'Insert a value into a Binary Search Tree by recursively or iteratively comparing keys',
    language: 'python',
    track: 'dsa',
    algorithm: 'bst-insertion',
    code: BST_INSERTION_CODE,
    input: { initialValues, valueToInsert },
    complexity: {
      time: {
        best: 'O(log n)',
        average: 'O(log n)',
        worst: 'O(n)',
      },
      space: 'O(h)',
      notes: 'Time complexity is proportional to tree height h. Average h = O(log n) for balanced trees; worst-case degenerate trees exhibit h = O(n). Auxiliary space is O(h) recursion depth or O(1) iterative.',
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

export const bstInsertionGenerator: TraceGenerator<BstInsertionInput> & {
  conceptTag: string;
} = {
  id: 'bst-insertion',
  title: 'BST Insertion',
  description: 'Insert a value into a Binary Search Tree by comparing keys and maintaining the BST property',
  language: 'python',
  track: 'dsa',
  defaultInput: {
    initialValues: [50, 30, 70, 20, 40, 60, 80],
    valueToInsert: 45,
  },
  conceptTag: 'tree',
  generate: generateBstInsertionTrace,
};
