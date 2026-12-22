import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import type { VisualizerConfig } from '../../lib/types/visualizer.js';
import { VisualizerHost } from '../VisualizerHost.js';
import { kadaneConfig } from '../../data/kadaneConfig.js';
import App from '../../App.js';

interface MockDomNode {
  nodeType?: number;
  nodeValue?: unknown;
  tagName?: string;
  textContent?: unknown;
  childNodes?: MockDomNode[];
  getAttribute?: (name: string) => string | null;
  attributes?: Record<string, string>;
  [key: string]: unknown;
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

function findElementsByTagAndAttr(
  node: MockDomNode | undefined,
  tag: string,
  attrName: string,
  attrVal: string
): MockDomNode[] {
  const results: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return results;
  if (String(node.tagName || '').toLowerCase() === tag.toLowerCase()) {
    const reactPropsKey = Object.keys(node).find((k) => k.startsWith('__reactProps$'));
    const reactVal = reactPropsKey
      ? (node[reactPropsKey] as Record<string, unknown>)[attrName]
      : undefined;
    if (reactVal === attrVal || node[attrName] === attrVal) {
      results.push(node);
    }
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      results.push(...findElementsByTagAndAttr(child, tag, attrName, attrVal));
    }
  }
  return results;
}

const VALID_PARENS_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Valid Parentheses Stack Visualizer',
    algorithm: 'valid-parentheses-stack',
    functionName: 'isValid',
    language: 'python',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    template: 'recursion',
  },
  code: [{ line: 1, indent: 0, html: 'def isValid(s):' }],
  watchVars: [
    { name: 'idx', sublabel: 'char index', color: 'sky', role: 'index' },
    { name: 'depth', sublabel: 'stack depth', color: 'emerald', role: 'best' },
  ],
  inputArray: [],
  steps: [
    {
      line: 1,
      title: "Push Opening '('",
      explanation: 'Push opening bracket onto stack.',
      vars: { idx: 0, depth: 1 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      stack: ['('],
      eventType: 'add',
    },
  ],
};

const NEXT_GREATER_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Monotonic Stack · Next Greater Element',
    algorithm: 'monotonic-stack-nge',
    functionName: 'nextGreater',
    language: 'python',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    template: 'recursion',
  },
  code: [{ line: 1, indent: 0, html: 'def nextGreater(nums):' }],
  watchVars: [
    { name: 'idx', sublabel: 'array index', color: 'sky', role: 'index' },
    { name: 'top', sublabel: 'stack top', color: 'amber', role: 'current' },
  ],
  inputArray: [],
  steps: [
    {
      line: 1,
      title: 'Push idx=0 (2)',
      explanation: 'Push index 0 onto monotonic stack.',
      vars: { idx: 0, top: 2 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      stack: ['idx=0 (val=2)'],
      output: ['-1', '-1', '-1', '-1', '-1'],
      eventType: 'add',
    },
  ],
};

const HEAP_TREE_CONFIG: VisualizerConfig = {
  meta: {
    title: 'Max-Heapify Tree Visualizer',
    algorithm: 'heap-build',
    functionName: 'heapify',
    language: 'python',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    template: 'tree',
  },
  code: [{ line: 1, indent: 0, html: 'def heapify(arr, n, i):' }],
  watchVars: [
    { name: 'idx', sublabel: 'sift index', color: 'sky', role: 'index' },
    { name: 'root', sublabel: 'heap max', color: 'emerald', role: 'best' },
  ],
  inputArray: [],
  steps: [
    {
      line: 1,
      title: 'Max-Heap Built',
      explanation: 'Heap array in max-heap order.',
      vars: { idx: 0, root: 30 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      treeState: {
        rootId: 'h0',
        currentId: 'h0',
        nodes: [
          { id: 'h0', value: 30, leftId: 'h1', rightId: 'h2', hl: 'sorted' },
          { id: 'h1', value: 20, leftId: null, rightId: null, hl: 'default' },
          { id: 'h2', value: 15, leftId: null, rightId: null, hl: 'default' },
        ],
        traversalOrder: [30, 20, 15],
      },
      eventType: 'done',
    },
  ],
};

const GRAPH_TOPO_CONFIG: VisualizerConfig = {
  meta: {
    title: "Topological Sort (Kahn's BFS) Visualizer",
    algorithm: 'graph-topological-sort',
    functionName: 'topologicalSort',
    language: 'python',
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    template: 'graph',
  },
  code: [{ line: 1, indent: 0, html: 'def topologicalSort(n, edges):' }],
  watchVars: [
    { name: 'emitted', sublabel: 'sorted', color: 'emerald', role: 'best' },
  ],
  inputArray: [],
  steps: [
    {
      line: 1,
      title: 'Seed Zero In-Degree Queue',
      explanation: 'A has in-degree 0.',
      vars: { emitted: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      graphState: {
        nodes: [
          { id: 'A', label: 'A', x: 90, y: 80, hl: 'frontier' },
          { id: 'B', label: 'B', x: 240, y: 80, hl: 'default' },
        ],
        edges: [{ from: 'A', to: 'B', directed: true }],
        visited: [],
        frontier: ['A'],
        currentId: null,
        distances: { A: 0, B: 1 },
      },
      eventType: 'init',
    },
  ],
};

const ALL_TEMPLATE_SAMPLES: VisualizerConfig[] = [
  kadaneConfig,
  {
    ...kadaneConfig,
    meta: { ...kadaneConfig.meta, title: 'Quick Sort Test', algorithm: 'quick-sort', template: 'sort' },
    steps: [
      {
        line: 1,
        title: 'Partition Range',
        explanation: 'Partition indices 0..2',
        vars: { n: 5, total: 1, res: 5 },
        currentIndex: 1,
        activeRange: [0, 2],
        bestRange: null,
        swapPair: [0, 1],
        eventType: 'swap',
      },
    ],
  },
  {
    ...kadaneConfig,
    meta: { ...kadaneConfig.meta, title: 'Binary Search Test', template: 'search' },
    steps: [
      {
        line: 1,
        title: 'Check Mid',
        explanation: 'Check mid 1',
        vars: { n: 1, total: 0, res: 1 },
        currentIndex: 1,
        activeRange: [0, 2],
        bestRange: null,
        pointers: [{ name: 'mid', index: 1, color: 'amber' }],
        eventType: 'compare',
      },
    ],
  },
  {
    ...kadaneConfig,
    meta: { ...kadaneConfig.meta, title: 'Two Sum Test', template: 'two-pointer' },
    steps: [
      {
        line: 1,
        title: 'Move Pointers',
        explanation: 'Left and Right converge.',
        vars: { n: 2, total: 0, res: 1 },
        currentIndex: 0,
        activeRange: [0, 3],
        bestRange: null,
        pointers: [
          { name: 'left', index: 0, color: 'sky' },
          { name: 'right', index: 3, color: 'amber' },
        ],
        eventType: 'loop',
      },
    ],
  },
  {
    meta: {
      title: 'N-Queens Grid',
      algorithm: 'n-queens-backtracking',
      functionName: 'totalNQueens',
      language: 'python',
      timeComplexity: 'O(n!)',
      spaceComplexity: 'O(n)',
      template: 'grid',
    },
    code: [{ line: 1, indent: 0, html: 'def totalNQueens(n):' }],
    watchVars: [{ name: 'count', sublabel: 'solutions', color: 'emerald', role: 'best' }],
    inputArray: [],
    steps: [
      {
        line: 1,
        title: 'Place Queen',
        explanation: 'Place queen at (0,1)',
        vars: { count: 2 },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        grid: {
          rows: 4,
          cols: 4,
          cells: [
            [null, '♛', null, null],
            [null, null, null, '♛'],
            ['♛', null, null, null],
            [null, null, '♛', null],
          ],
          hl: { '0,1': 'found' },
        },
        eventType: 'done',
      },
    ],
  },
  VALID_PARENS_CONFIG,
  {
    meta: {
      title: 'Fibonacci Tree',
      algorithm: 'fibonacci-recursion',
      functionName: 'fib',
      language: 'python',
      timeComplexity: 'O(2ⁿ)',
      spaceComplexity: 'O(n)',
      template: 'recursion-tree',
    },
    code: [{ line: 1, indent: 0, html: 'def fib(n):' }],
    watchVars: [{ name: 'n', sublabel: 'arg', color: 'sky', role: 'index' }],
    inputArray: [],
    steps: [
      {
        line: 1,
        title: 'Call fib(2)',
        explanation: 'Branch fib(2).',
        vars: { n: 2 },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: ['fib(2)'],
        recursionTree: { nodes: [{ id: 'r1', parentId: null, label: 'fib(2)', status: 'active' }] },
        eventType: 'init',
      },
    ],
  },
  {
    meta: {
      title: 'Linked List Reverse',
      algorithm: 'linked-list-reverse',
      functionName: 'reverseList',
      language: 'python',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
      template: 'linked-list',
    },
    code: [{ line: 1, indent: 0, html: 'def reverseList(head):' }],
    watchVars: [{ name: 'curr', sublabel: 'node', color: 'sky', role: 'current' }],
    inputArray: [],
    steps: [
      {
        line: 1,
        title: 'Init',
        explanation: 'Start at head.',
        vars: { curr: 10 },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        linkedList: {
          headId: 'n0',
          nodes: [{ id: 'n0', value: 10, nextId: null, hl: 'current' }],
          pointers: [{ name: 'curr', nodeId: 'n0', color: 'amber' }],
        },
        eventType: 'init',
      },
    ],
  },
  HEAP_TREE_CONFIG,
  GRAPH_TOPO_CONFIG,
  {
    meta: {
      title: 'Knapsack DP',
      algorithm: 'knapsack-01',
      functionName: 'knapsack',
      language: 'python',
      timeComplexity: 'O(n·W)',
      spaceComplexity: 'O(n·W)',
      template: 'dp-table',
    },
    code: [{ line: 1, indent: 0, html: 'def knapsack(w, v, W):' }],
    watchVars: [{ name: 'val', sublabel: 'dp', color: 'emerald', role: 'best' }],
    inputArray: [],
    steps: [
      {
        line: 1,
        title: 'Base Row',
        explanation: 'Init DP row.',
        vars: { val: 0 },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        grid: {
          rows: 1,
          cols: 2,
          cells: [['0', '1']],
          hl: { '0,1': 'result' },
          rowHeaders: ['item'],
          colHeaders: ['W=0', 'W=1'],
        },
        eventType: 'done',
      },
    ],
  },
];

describe('Phase 8 Visualizer Completion, Mobile UI, PWA & Capacitor Setup', () => {
  let originalAddEventListener: unknown;
  let originalRemoveEventListener: unknown;
  let originalFetch: typeof globalThis.fetch | undefined;

  beforeEach(() => {
    setupDomGlobals();
    originalFetch = globalThis.fetch;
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
    if (originalFetch) globalThis.fetch = originalFetch;
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    win.addEventListener = originalAddEventListener;
    win.removeEventListener = originalRemoveEventListener;
  });

  it('routes and renders all 11 template types cleanly through VisualizerHost', async () => {
    expect(ALL_TEMPLATE_SAMPLES).toHaveLength(11);
    for (const cfg of ALL_TEMPLATE_SAMPLES) {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(React.createElement(VisualizerHost, { config: cfg }));
      });
      const text = extractText(container as unknown as MockDomNode);
      expect(text, `Missing title for ${cfg.meta.template}`).toContain(cfg.meta.title);
      expect(text).toContain('Step 1 /');
      await act(async () => {
        root.unmount();
      });
    }
  });

  it('renders dedicated Stack visualizer stages, Heap array mapping, and Topological in-degrees', async () => {
    const c1 = document.createElement('div');
    const r1 = createRoot(c1);
    await act(async () => {
      r1.render(React.createElement(VisualizerHost, { config: VALID_PARENS_CONFIG }));
    });
    const t1 = extractText(c1 as unknown as MockDomNode);
    expect(t1).toContain('Input Expression Stream');
    expect(t1).toContain('LIFO Stack Box');
    expect(t1).toContain('TOP');
    await act(async () => {
      r1.unmount();
    });

    const c2 = document.createElement('div');
    const r2 = createRoot(c2);
    await act(async () => {
      r2.render(React.createElement(VisualizerHost, { config: NEXT_GREATER_CONFIG }));
    });
    const t2 = extractText(c2 as unknown as MockDomNode);
    expect(t2).toContain('Input Array & Monotonic Index Scan');
    expect(t2).toContain('LIFO Stack Box');
    await act(async () => {
      r2.unmount();
    });

    const c3 = document.createElement('div');
    const r3 = createRoot(c3);
    await act(async () => {
      r3.render(React.createElement(VisualizerHost, { config: HEAP_TREE_CONFIG }));
    });
    const t3 = extractText(c3 as unknown as MockDomNode);
    expect(t3).toContain('Max-Heap Tree & Level Array');
    expect(t3).toContain('Heap Array:');
    await act(async () => {
      r3.unmount();
    });

    const c4 = document.createElement('div');
    const r4 = createRoot(c4);
    await act(async () => {
      r4.render(React.createElement(VisualizerHost, { config: GRAPH_TOPO_CONFIG }));
    });
    const t4 = extractText(c4 as unknown as MockDomNode);
    expect(t4).toContain('DAG & Kahn In-Degrees');
    expect(t4).toContain('In-Degrees:');
    await act(async () => {
      r4.unmount();
    });
  });

  it('renders 3-tab mobile bottom navigation bar in App with Learn, Studio, Practice', async () => {
    const win = globalThis as unknown as {
      location?: { pathname: string; origin: string };
    };
    win.location = { pathname: '/', origin: 'http://localhost:5173' };

    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith('/api/traces')) {
        return new Response(JSON.stringify({ traces: [] }), { status: 200 });
      }
      if (target.endsWith('/api/catalog')) {
        return new Response(JSON.stringify({ categories: [], topics: [], totalTopics: 0 }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(App));
    });

    const mockRoot = container as unknown as MockDomNode;
    const mobileNavs = findElementsByTagAndAttr(
      mockRoot,
      'nav',
      'aria-label',
      'Mobile navigation'
    );
    expect(mobileNavs).toHaveLength(1);
    const navText = extractText(mobileNavs[0]);
    expect(navText).toContain('Learn');
    expect(navText).toContain('Studio');
    expect(navText).toContain('Practice');
    expect(navText).not.toContain('Patterns');

    await act(async () => {
      root.unmount();
    });
    delete win.location;
  });

  it('has valid PWA manifest, icons, service worker, Capacitor config, and MOBILE.md', () => {
    const frontendRoot = path.resolve(process.cwd(), '../frontend');
    const repoRoot = path.resolve(process.cwd(), '..');

    const manifestPath = path.join(frontendRoot, 'public', 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      display: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string }>;
    };
    expect(manifest.short_name).toBe('Visual DSA');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#0A0C0D');
    expect(manifest.icons.some((i) => i.src === '/icons/icon-192.png')).toBe(true);
    expect(manifest.icons.some((i) => i.src === '/icons/icon-512.png')).toBe(true);

    expect(fs.existsSync(path.join(frontendRoot, 'public', 'icons', 'icon-192.png'))).toBe(true);
    expect(fs.existsSync(path.join(frontendRoot, 'public', 'icons', 'icon-512.png'))).toBe(true);
    expect(fs.existsSync(path.join(frontendRoot, 'public', 'sw.js'))).toBe(true);

    const html = fs.readFileSync(path.join(frontendRoot, 'index.html'), 'utf8');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('viewport-fit=cover');

    const capConfig = fs.readFileSync(path.join(frontendRoot, 'capacitor.config.ts'), 'utf8');
    expect(capConfig).toContain("appId: 'com.visualdsa.app'");
    expect(capConfig).toContain("webDir: 'dist'");

    expect(fs.existsSync(path.join(repoRoot, 'MOBILE.md'))).toBe(true);
  });
});
