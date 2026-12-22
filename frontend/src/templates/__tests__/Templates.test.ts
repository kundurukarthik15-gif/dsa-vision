import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import type { VisualizerConfig } from '../../lib/types/visualizer.js';
import { SortTemplate } from '../SortTemplate.js';
import { SearchTemplate } from '../SearchTemplate.js';
import { TwoPointerTemplate } from '../TwoPointerTemplate.js';
import { renderToStaticMarkup } from 'react-dom/server';
import { VisualizerHost } from '../VisualizerHost.js';
import { CodePanel } from '../CodePanel.js';
import { normalizeDisplayIndents } from '../codeIndent.js';
import { createStandaloneHtml } from '../../utils/exportStandaloneHtml.js';
import { kadaneConfig } from '../../data/kadaneConfig.js';

interface MockDomNode {
  nodeType?: number;
  nodeValue?: unknown;
  tagName?: string;
  textContent?: unknown;
  childNodes?: MockDomNode[];
}

function extractText(node: MockDomNode | undefined): string {
  if (!node) return '';
  if (node.nodeType === 3) return String(node.nodeValue ?? '');
  const parts: string[] = [];
  if (typeof node.textContent === 'string') {
    parts.push(node.textContent);
  }
  if (Array.isArray(node.childNodes)) {
    parts.push(...node.childNodes.map((child) => extractText(child)));
  }
  const tag = String(node.tagName || '').toLowerCase();
  const joined = parts.join('');
  return tag ? `${joined} ` : joined;
}

const SORT_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Bubble Sort Test',
    algorithm: 'bubble-sort',
    functionName: 'bubbleSort',
    language: 'python',
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(1)',
    template: 'sort',
  },
  code: [{ line: 1, indent: 0, html: 'def bubbleSort(arr):' }],
  watchVars: [
    { name: 'i', sublabel: 'outer', color: 'sky', role: 'index' },
    { name: 'j', sublabel: 'inner', color: 'amber', role: 'current' },
    { name: 'swaps', sublabel: 'count', color: 'rose', role: 'custom' },
  ],
  inputArray: [5, 1, 4],
  steps: [
    {
      line: 1,
      title: 'Swap Values',
      explanation: 'Swap 5 and 1',
      vars: { i: 0, j: 0, swaps: 1 },
      currentIndex: 1,
      activeRange: [0, 1],
      bestRange: [2, 2],
      swapPair: [0, 1],
      sortedRange: [2, 2],
      array: [1, 5, 4],
      output: ['[1, 4, 5]'],
      eventType: 'swap',
    },
  ],
};

const SEARCH_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Binary Search Test',
    algorithm: 'binary-search',
    functionName: 'binarySearch',
    language: 'javascript',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
    template: 'search',
  },
  code: [{ line: 1, indent: 0, html: 'function binarySearch(nums, target) {}' }],
  watchVars: [
    { name: 'lo', sublabel: 'low', color: 'sky', role: 'index' },
    { name: 'mid', sublabel: 'mid', color: 'amber', role: 'current' },
    { name: 'hi', sublabel: 'high', color: 'indigo', role: 'index' },
  ],
  inputArray: [1, 4, 7, 12],
  steps: [
    {
      line: 1,
      title: 'Inspect Midpoint',
      explanation: 'Check mid index 2',
      vars: { lo: 0, mid: 2, hi: 3 },
      currentIndex: 2,
      activeRange: [2, 3],
      bestRange: null,
      pointers: [
        { name: 'lo', index: 2, color: 'sky' },
        { name: 'mid', index: 2, color: 'amber' },
        { name: 'hi', index: 3, color: 'indigo' },
      ],
      discardedRanges: [[0, 1]],
      eventType: 'compare',
    },
  ],
};

const TWO_POINTER_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Two Sum Sorted Test',
    algorithm: 'two-sum-sorted',
    functionName: 'twoSum',
    language: 'python',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    template: 'two-pointer',
  },
  code: [{ line: 1, indent: 0, html: 'def twoSum(nums, target):' }],
  watchVars: [
    { name: 'left', sublabel: 'left', color: 'amber', role: 'index' },
    { name: 'right', sublabel: 'right', color: 'sky', role: 'index' },
  ],
  inputArray: [2, 4, 8, 11],
  steps: [
    {
      line: 1,
      title: 'Match Pair',
      explanation: '2 + 8 = 10',
      vars: { left: 0, right: 2 },
      currentIndex: null,
      activeRange: [0, 2],
      bestRange: [0, 2],
      pointers: [
        { name: 'left', index: 0, color: 'amber' },
        { name: 'right', index: 2, color: 'sky' },
      ],
      output: ['[0, 2]'],
      eventType: 'done',
    },
  ],
};

describe('Multi-template renderers and VisualizerHost', () => {
  let originalAddEventListener: unknown;
  let originalRemoveEventListener: unknown;

  beforeEach(() => {
    setupDomGlobals();
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    originalAddEventListener = win.addEventListener;
    originalRemoveEventListener = win.removeEventListener;
    if (typeof win.addEventListener !== 'function') win.addEventListener = () => {};
    if (typeof win.removeEventListener !== 'function') win.removeEventListener = () => {};
  });

  afterEach(() => {
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    win.addEventListener = originalAddEventListener;
    win.removeEventListener = originalRemoveEventListener;
  });

  async function renderElement(element: React.ReactElement): Promise<string> {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(element);
    });
    const text = extractText(container as unknown as MockDomNode);
    await act(async () => {
      root.unmount();
    });
    return text;
  }

  it('renders SortTemplate with sorting bars and swap output', async () => {
    const text = await renderElement(React.createElement(SortTemplate, { config: SORT_CONFIG }));
    expect(text).toContain('Bubble Sort Test');
    expect(text).toContain('Sorting Bars');
    expect(text).toContain('[1, 4, 5]');
  });

  it('renders SearchTemplate with search pointers and labels', async () => {
    const text = await renderElement(React.createElement(SearchTemplate, { config: SEARCH_CONFIG }));
    expect(text).toContain('Binary Search Test');
    expect(text).toContain('Search Space & Pointers');
    expect(text).toContain('mid');
    expect(text).toContain('lo');
    expect(text).toContain('hi');
  });

  it('renders TwoPointerTemplate with left and right pointers', async () => {
    const text = await renderElement(
      React.createElement(TwoPointerTemplate, { config: TWO_POINTER_CONFIG })
    );
    expect(text).toContain('Two Sum Sorted Test');
    expect(text).toContain('Two-Pointer Window');
    expect(text).toContain('left');
    expect(text).toContain('right');
    expect(text).toContain('[0, 2]');
  });

  it('routes all 4 templates cleanly through VisualizerHost', async () => {
    expect(
      await renderElement(React.createElement(VisualizerHost, { config: SORT_CONFIG }))
    ).toContain('Sorting Bars');
    expect(
      await renderElement(React.createElement(VisualizerHost, { config: SEARCH_CONFIG }))
    ).toContain('Search Space & Pointers');
    expect(
      await renderElement(React.createElement(VisualizerHost, { config: TWO_POINTER_CONFIG }))
    ).toContain('Two-Pointer Window');
    expect(
      await renderElement(React.createElement(VisualizerHost, { config: kadaneConfig }))
    ).toContain('Array & Subarray Windows');
  });

  it('exports standalone HTML tailored to sort, search, and two-pointer templates', () => {
    const sortHtml = createStandaloneHtml(SORT_CONFIG);
    const searchHtml = createStandaloneHtml(SEARCH_CONFIG);
    const twoPtrHtml = createStandaloneHtml(TWO_POINTER_CONFIG);

    expect(sortHtml).toContain('Sorting Bars');
    expect(searchHtml).toContain('Search Space & Pointers');
    expect(twoPtrHtml).toContain('Two-Pointer Window');
    expect(sortHtml).not.toContain('1.35rem');
  });

  it('renders non-array recursion configs without array chrome and resets pre/indent styles', async () => {
    const recursionConfig: VisualizerConfig = {
      meta: {
        title: 'N-Queens Backtracking Test',
        algorithm: 'n-queens-backtracking',
        functionName: 'totalNQueens',
        language: 'python',
        timeComplexity: 'O(n!)',
        spaceComplexity: 'O(n)',
        template: 'recursion',
      },
      code: [
        { line: 1, indent: 2, html: '  def solve(row):' },
        { line: 2, indent: 10, html: '    return count' },
      ],
      watchVars: [
        { name: 'n', sublabel: 'size', color: 'slate', role: 'custom' },
        { name: 'count', sublabel: 'solutions', color: 'emerald', role: 'best' },
      ],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Recurse Row 1',
          explanation: 'Call <code>solve(1)</code>',
          vars: { n: 4, count: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: ['solve(0)', 'solve(1)'],
          output: ['Placed: [(0,1)]'],
          eventType: 'add',
        },
      ],
    };

    const rendered = await renderElement(
      React.createElement(VisualizerHost, { config: recursionConfig })
    );
    expect(rendered).toContain('N-Queens Backtracking Test');
    expect(rendered).toContain('Call Stack');
    expect(rendered).toContain('solve(1)');
    expect(rendered).toContain('Execution State');
    expect(rendered).toContain('Placed: [(0,1)]');
    expect(rendered).not.toContain('Array & Subarray Windows');
    expect(rendered).not.toContain('Active Window');

    const markup = renderToStaticMarkup(
      React.createElement(CodePanel, {
        code: recursionConfig.code,
        activeLine: 1,
        eventType: 'add',
        language: 'python',
        currentStepIndex: 0,
        totalSteps: 1,
      })
    );
    expect(markup).toContain('m-0 p-0 bg-transparent border-0');
    expect(markup).not.toContain('1.35rem');
    expect(markup).toContain('padding-left:0px');
    expect(markup).toContain('padding-left:60px');
    expect(normalizeDisplayIndents(recursionConfig.code).map((l) => l.level)).toEqual([0, 5]);
  });

  it('renders N-Queens chessboard and general 2D grid matrices via GridTemplate and standalone HTML', async () => {
    const gridChessConfig: VisualizerConfig = {
      meta: {
        title: 'N-Queens Grid Visualizer',
        algorithm: 'n-queens-backtracking',
        functionName: 'totalNQueens',
        language: 'python',
        timeComplexity: 'O(n!)',
        spaceComplexity: 'O(n)',
        template: 'grid',
      },
      code: [{ line: 1, indent: 0, html: 'def totalNQueens(n):' }],
      watchVars: [
        { name: 'n', sublabel: 'board size', color: 'slate', role: 'custom' },
        { name: 'count', sublabel: 'solutions', color: 'emerald', role: 'best' },
      ],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Prune (1, 0)',
          explanation: 'Column <code>0</code> threatens <code>(1, 0)</code>.',
          vars: { n: 4, count: 0 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: ['solve(0)', 'solve(1)'],
          grid: {
            rows: 4,
            cols: 4,
            cells: [
              ['♛', null, null, null],
              [null, null, null, null],
              [null, null, null, null],
              [null, null, null, null],
            ],
            hl: {
              '0,0': 'conflict',
              '1,0': 'conflict',
            },
            label: 'Chessboard (4×4)',
          },
          eventType: 'check-false',
        },
      ],
    };

    const chessRendered = await renderElement(
      React.createElement(VisualizerHost, { config: gridChessConfig })
    );
    expect(chessRendered).toContain('Chessboard (4×4)');
    expect(chessRendered).toContain('4×4');
    expect(chessRendered).toContain('♛');
    expect(chessRendered).toContain('✕');
    expect(chessRendered).toContain('Call Stack');
    expect(chessRendered).toContain('solve(1)');

    const dpGridConfig: VisualizerConfig = {
      ...gridChessConfig,
      meta: {
        ...gridChessConfig.meta,
        title: '2D DP Table',
        algorithm: 'edit-distance',
        template: 'dp-table',
      },
      steps: [
        {
          ...gridChessConfig.steps![0]!,
          stack: undefined,
          grid: {
            rows: 2,
            cols: 2,
            cells: [
              ['0', '1'],
              ['1', null],
            ],
            hl: { '1,1': 'current' },
            label: 'DP Matrix',
          },
        },
      ],
    };

    const dpRendered = await renderElement(
      React.createElement(VisualizerHost, { config: dpGridConfig })
    );
    expect(dpRendered).toContain('DP Matrix');
    expect(dpRendered).toContain('2×2');

    const html = createStandaloneHtml(gridChessConfig);
    expect(html).toContain('renderGridStage');
    expect(html).toContain('Chessboard');

    // Verify solution step renders count=1 and all 4 valid queens without stale conflict markers
    const solutionConfig: VisualizerConfig = {
      ...gridChessConfig,
      steps: [
        {
          line: 1,
          title: 'Solution #1 Found',
          explanation: 'All 4 queens placed safely.',
          vars: { n: 4, count: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: ['solve(0)', 'solve(1)', 'solve(2)', 'solve(3)', 'solve(4)'],
          grid: {
            rows: 4,
            cols: 4,
            cells: [
              [null, '♛', null, null],
              [null, null, null, '♛'],
              ['♛', null, null, null],
              [null, null, '♛', null],
            ],
            hl: { '0,1': 'found', '1,3': 'found', '2,0': 'found', '3,2': 'found' },
            label: 'Chessboard (4×4) — Solution #1',
          },
          eventType: 'new-max',
        },
      ],
    };
    const solRendered = await renderElement(
      React.createElement(VisualizerHost, { config: solutionConfig })
    );
    expect(solRendered).toContain('Chessboard (4×4) — Solution #1');
    expect(solRendered).not.toContain('✕');
  });

  it('displays verified trace badge in both TemplateShell and ArrayScanTemplate', async () => {
    const verifiedSortConfig: VisualizerConfig = {
      ...SORT_CONFIG,
      meta: {
        ...SORT_CONFIG.meta,
        verification: { source: 'deterministic', verified: true },
      },
    };
    const sortRendered = await renderElement(
      React.createElement(VisualizerHost, { config: verifiedSortConfig })
    );
    expect(sortRendered).toContain('✓ Verified · Deterministic');

    const verifiedArrayConfig: VisualizerConfig = {
      ...kadaneConfig,
      meta: {
        ...kadaneConfig.meta,
        verification: { source: 'execution', verified: true },
      },
    };
    const arrayRendered = await renderElement(
      React.createElement(VisualizerHost, { config: verifiedArrayConfig })
    );
    expect(arrayRendered).toContain('✓ Verified · Real Execution');
  });

  it('routes and renders linked-list, tree, graph, recursion-tree, and dp-table templates cleanly', async () => {
    const llConfig: VisualizerConfig = {
      meta: {
        title: 'Linked List Test',
        algorithm: 'linked-list-reverse',
        functionName: 'reverseList',
        language: 'python',
        timeComplexity: 'O(n)',
        spaceComplexity: 'O(1)',
        template: 'linked-list',
      },
      code: [{ line: 1, indent: 0, html: 'def reverseList(head):' }],
      watchVars: [{ name: 'curr', sublabel: 'node', color: 'amber', role: 'current' }],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Step 1',
          explanation: 'Visit head node',
          vars: { curr: 10 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          linkedList: {
            headId: 'n0',
            nodes: [
              { id: 'n0', value: 10, nextId: 'n1', hl: 'current' },
              { id: 'n1', value: 20, nextId: null, hl: 'default' },
            ],
            pointers: [{ name: 'curr', nodeId: 'n0', color: 'amber' }],
          },
          eventType: 'init',
        },
      ],
    };

    const treeConfig: VisualizerConfig = {
      meta: {
        title: 'BST Test',
        algorithm: 'bst-search',
        functionName: 'searchBST',
        language: 'python',
        timeComplexity: 'O(h)',
        spaceComplexity: 'O(h)',
        template: 'tree',
      },
      code: [{ line: 1, indent: 0, html: 'def searchBST(root):' }],
      watchVars: [{ name: 'curr', sublabel: 'node', color: 'sky', role: 'current' }],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Check Root',
          explanation: 'Inspect root 10',
          vars: { curr: 10 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          treeState: {
            rootId: 't10',
            currentId: 't10',
            traversalOrder: [10],
            nodes: [
              { id: 't10', value: 10, leftId: 't5', rightId: null, hl: 'current' },
              { id: 't5', value: 5, leftId: null, rightId: null, hl: 'default' },
            ],
          },
          eventType: 'init',
        },
      ],
    };

    const graphConfig: VisualizerConfig = {
      meta: {
        title: 'Graph BFS Test',
        algorithm: 'graph-bfs',
        functionName: 'bfs',
        language: 'python',
        timeComplexity: 'O(V+E)',
        spaceComplexity: 'O(V)',
        template: 'graph',
      },
      code: [{ line: 1, indent: 0, html: 'def bfs(graph):' }],
      watchVars: [{ name: 'visitedCount', sublabel: 'seen', color: 'emerald', role: 'best' }],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Visit A',
          explanation: 'Dequeue A',
          vars: { visitedCount: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          graphState: {
            nodes: [
              { id: 'A', label: 'A', hl: 'current' },
              { id: 'B', label: 'B', hl: 'frontier' },
            ],
            edges: [{ from: 'A', to: 'B', weight: 3, directed: true, hl: 'compare' }],
            visited: ['A'],
            frontier: ['B'],
            currentId: 'A',
            distances: { A: 0, B: 3 },
          },
          eventType: 'init',
        },
      ],
    };

    const recTreeConfig: VisualizerConfig = {
      meta: {
        title: 'Fib Tree Test',
        algorithm: 'fibonacci-recursion',
        functionName: 'fib',
        language: 'python',
        timeComplexity: 'O(2^n)',
        spaceComplexity: 'O(n)',
        template: 'recursion-tree',
      },
      code: [{ line: 1, indent: 0, html: 'def fib(n):' }],
      watchVars: [{ name: 'n', sublabel: 'arg', color: 'sky', role: 'index' }],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Call fib(3)',
          explanation: 'Branch fib(3)',
          vars: { n: 3 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: ['fib(3)', 'fib(2)'],
          recursionTree: {
            nodes: [
              { id: 'r1', parentId: null, label: 'fib(3)', status: 'active' },
              { id: 'r2', parentId: 'r1', label: 'fib(2)', status: 'returned' },
            ],
          },
          eventType: 'add',
        },
      ],
    };

    const dpConfig: VisualizerConfig = {
      meta: {
        title: 'Knapsack Test',
        algorithm: 'knapsack-dp',
        functionName: 'knapsack',
        language: 'python',
        timeComplexity: 'O(n*W)',
        spaceComplexity: 'O(n*W)',
        template: 'dp-table',
      },
      code: [{ line: 1, indent: 0, html: 'def knapsack():' }],
      watchVars: [{ name: 'val', sublabel: 'dp', color: 'emerald', role: 'best' }],
      inputArray: [],
      steps: [
        {
          line: 1,
          title: 'Fill Cell',
          explanation: 'dp[1][1] = 1',
          vars: { val: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          grid: {
            rows: 2,
            cols: 2,
            cells: [
              ['0', '0'],
              ['0', '1'],
            ],
            rowHeaders: ['0 items', 'item 1'],
            colHeaders: ['W=0', 'W=1'],
            hl: { '1,1': 'result' },
            label: 'Knapsack Table',
          },
          eventType: 'done',
        },
      ],
    };

    const llOut = await renderElement(React.createElement(VisualizerHost, { config: llConfig }));
    expect(llOut).toContain('Linked List & Next Pointers');
    expect(llOut).toContain('20');

    const treeOut = await renderElement(React.createElement(VisualizerHost, { config: treeConfig }));
    expect(treeOut).toContain('Binary Tree / BST Hierarchy');
    expect(treeOut).toContain('Traversal Order:');

    const graphOut = await renderElement(React.createElement(VisualizerHost, { config: graphConfig }));
    expect(graphOut).toContain('Graph Topology & Traversal');
    expect(graphOut).toContain('Distances:');

    const recOut = await renderElement(React.createElement(VisualizerHost, { config: recTreeConfig }));
    expect(recOut).toContain('Recursion Call Tree');
    expect(recOut).toContain('fib(3)');
    expect(recOut).toContain('Call Stack');

    const dpOut = await renderElement(React.createElement(VisualizerHost, { config: dpConfig }));
    expect(dpOut).toContain('Knapsack Table');
    expect(dpOut).toContain('0 items');
    expect(dpOut).toContain('W=1');

    expect(createStandaloneHtml(llConfig)).toContain('renderLinkedListStage');
    expect(createStandaloneHtml(treeConfig)).toContain('renderTreeStage');
    expect(createStandaloneHtml(graphConfig)).toContain('renderGraphStage');
    expect(createStandaloneHtml(recTreeConfig)).toContain('renderRecursionTreeStage');
    expect(createStandaloneHtml(dpConfig)).toContain('Knapsack Table');
  });
});
