import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import App from '../../App.js';
import CodeGeneratorTab from '../CodeGeneratorTab.js';
import { kadaneConfig } from '../../data/kadaneConfig.js';
import { VisualizerHost } from '../../templates/VisualizerHost.js';
import {
  consumeTopOverlayBackHandler,
  registerOverlayBackHandler,
} from '../../utils/capacitorMobile.js';
import type { VisualizerConfig } from '../../lib/types/visualizer.js';

interface MockDomNode {
  nodeType?: number;
  nodeValue?: unknown;
  tagName?: string;
  textContent?: unknown;
  childNodes?: MockDomNode[];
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

function getReactProps(node: MockDomNode): Record<string, unknown> {
  const key = Object.keys(node).find((k) => k.startsWith('__reactProps$'));
  return key && typeof node[key] === 'object' && node[key] !== null
    ? (node[key] as Record<string, unknown>)
    : {};
}

function findButtonsByText(node: MockDomNode | undefined, needle: string): MockDomNode[] {
  const matches: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return matches;
  if (String(node.tagName || '').toLowerCase() === 'button') {
    if (extractText(node).includes(needle)) {
      matches.push(node);
    }
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      matches.push(...findButtonsByText(child, needle));
    }
  }
  return matches;
}

function findButtonsByAriaLabel(
  node: MockDomNode | undefined,
  label: string
): MockDomNode[] {
  const matches: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return matches;
  if (String(node.tagName || '').toLowerCase() === 'button') {
    if (getReactProps(node)['aria-label'] === label) {
      matches.push(node);
    }
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      matches.push(...findButtonsByAriaLabel(child, label));
    }
  }
  return matches;
}

function findNodesByRole(node: MockDomNode | undefined, role: string): MockDomNode[] {
  const matches: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return matches;
  if (getReactProps(node).role === role) {
    matches.push(node);
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      matches.push(...findNodesByRole(child, role));
    }
  }
  return matches;
}

function findElementsByTagAndAriaLabel(
  node: MockDomNode | undefined,
  tag: string,
  label: string
): MockDomNode[] {
  const matches: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return matches;
  if (String(node.tagName || '').toLowerCase() === tag.toLowerCase()) {
    if (getReactProps(node)['aria-label'] === label) {
      matches.push(node);
    }
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      matches.push(...findElementsByTagAndAriaLabel(child, tag, label));
    }
  }
  return matches;
}

function invokeReactClick(buttonNode: MockDomNode): void {
  const handler = getReactProps(buttonNode).onClick;
  if (typeof handler !== 'function') {
    throw new Error('Button onClick handler missing');
  }
  (handler as (e: { preventDefault: () => void; stopPropagation: () => void }) => void)({
    preventDefault: () => {},
    stopPropagation: () => {},
  });
}

const N_QUEENS_MOBILE_CONFIG: VisualizerConfig = {
  meta: {
    title: 'N-Queens 4x4 Backtracking',
    algorithm: 'n-queens',
    functionName: 'solveNQueens',
    language: 'python',
    timeComplexity: 'O(N!)',
    spaceComplexity: 'O(N)',
    template: 'grid',
  },
  code: [{ line: 1, indent: 0, html: 'def solveNQueens(n=4):' }],
  watchVars: [
    { name: 'row', sublabel: 'current row', color: 'sky', role: 'index' },
    { name: 'count', sublabel: 'solutions', color: 'emerald', role: 'best' },
  ],
  inputArray: [],
  steps: [
    {
      line: 1,
      title: 'Solution #2 Validated',
      explanation: 'Four non-attacking queens placed.',
      vars: { row: 4, count: 2 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows: 4,
        cols: 4,
        label: '4x4 Chessboard',
        cells: [
          [null, '♛', null, null],
          [null, null, null, '♛'],
          ['♛', null, null, null],
          [null, null, '♛', null],
        ],
        hl: { '0,1': 'found', '1,3': 'found', '2,0': 'found', '3,2': 'found' },
      },
      eventType: 'done',
    },
  ],
};

describe('Phase 9 Mobile UI/UX Redesign', () => {
  let originalFetch: typeof globalThis.fetch | undefined;
  let originalMatchMedia: unknown;
  let originalInnerWidth: unknown;
  let originalCreateElement: ((tag: string) => unknown) | undefined;
  let originalAddEventListener: unknown;
  let originalRemoveEventListener: unknown;

  beforeEach(() => {
    setupDomGlobals();
    originalFetch = globalThis.fetch;
    const win = globalThis as unknown as {
      innerWidth?: unknown;
      matchMedia?: unknown;
      addEventListener?: unknown;
      removeEventListener?: unknown;
      location?: { pathname: string; origin: string };
    };
    originalMatchMedia = win.matchMedia;
    originalInnerWidth = win.innerWidth;
    originalAddEventListener = win.addEventListener;
    originalRemoveEventListener = win.removeEventListener;
    if (typeof win.addEventListener !== 'function') win.addEventListener = () => {};
    if (typeof win.removeEventListener !== 'function') win.removeEventListener = () => {};

    win.innerWidth = 375;
    win.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    }));

    const doc = (globalThis as unknown as {
      document: { createElement: (tag: string) => MockDomNode };
    }).document;
    originalCreateElement = doc.createElement;
    doc.createElement = (tag: string) => {
      const el = originalCreateElement!(tag) as MockDomNode;
      if (tag.toLowerCase() === 'select') {
        const selectEl = el as MockDomNode & {
          options: MockDomNode[];
          appendChild: (child: MockDomNode) => MockDomNode;
        };
        selectEl.options = [];
        const baseAppend = selectEl.appendChild.bind(selectEl);
        selectEl.appendChild = (child: MockDomNode) => {
          if (String(child.tagName || '').toLowerCase() === 'option') {
            selectEl.options.push(child);
          }
          return baseAppend(child);
        };
      }
      return el;
    };
  });

  afterEach(() => {
    if (originalFetch) globalThis.fetch = originalFetch;
    const win = globalThis as unknown as {
      innerWidth?: unknown;
      matchMedia?: unknown;
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    win.matchMedia = originalMatchMedia;
    win.innerWidth = originalInnerWidth;
    win.addEventListener = originalAddEventListener;
    win.removeEventListener = originalRemoveEventListener;
    if (originalCreateElement) {
      (globalThis as unknown as {
        document: { createElement: (tag: string) => unknown };
      }).document.createElement = originalCreateElement;
    }
  });

  it('renders mobile 3-tab bottom navigation in App and updates active tab state on click', async () => {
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
      if (target.endsWith('/api/practice/problems')) {
        return new Response(JSON.stringify({ problems: [] }), { status: 200 });
      }
      if (target.endsWith('/api/practice/summary')) {
        return new Response(
          JSON.stringify({
            totalProblems: 0,
            byCategory: [],
            byPattern: [],
            byDifficulty: { Easy: 0, Medium: 0, Hard: 0 },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ llmEnabled: false, availableProviders: [] }), {
        status: 200,
      });
    }) as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(App));
    });

    const mockRoot = container as unknown as MockDomNode;
    const mobileNav = findElementsByTagAndAriaLabel(
      mockRoot,
      'nav',
      'Mobile navigation'
    )[0];
    expect(mobileNav).toBeDefined();

    const learnBtn = findButtonsByText(mobileNav, 'Learn')[0];
    const studioBtn = findButtonsByText(mobileNav, 'Studio')[0];
    const practiceBtn = findButtonsByText(mobileNav, 'Practice')[0];
    expect(getReactProps(learnBtn!)['aria-pressed']).toBe(true);
    expect(getReactProps(studioBtn!)['aria-pressed']).toBe(false);

    await act(async () => {
      invokeReactClick(studioBtn!);
    });
    expect(getReactProps(studioBtn!)['aria-pressed']).toBe(true);
    expect(getReactProps(learnBtn!)['aria-pressed']).toBe(false);
    expect(extractText(mockRoot)).toContain('Open Source');

    await act(async () => {
      invokeReactClick(practiceBtn!);
    });
    expect(getReactProps(practiceBtn!)['aria-pressed']).toBe(true);

    await act(async () => {
      root.unmount();
    });
    delete win.location;
  });

  it('switches Studio mobile modes (Visual, Code, AI & Analysis, Workspace) and drives playback bar', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/api/generator/status')) {
        return new Response(
          JSON.stringify({
            llmEnabled: false,
            provider: null,
            availableProviders: [],
            fallbacks: ['kadane'],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ config: kadaneConfig }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(CodeGeneratorTab));
    });

    const mockRoot = container as unknown as MockDomNode;
    expect(extractText(mockRoot)).toContain('Interactive Visualizer Stage');

    // Switch to Code mode
    const codeModeBtn = findButtonsByText(mockRoot, 'Code')[0];
    expect(codeModeBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(codeModeBtn!);
    });
    expect(extractText(mockRoot)).toContain('Generate Visualizer');

    // Generate visualizer -> automatically returns to Visual mode with pinned playback bar
    const generateBtn = findButtonsByText(mockRoot, 'Generate Visualizer')[0];
    await act(async () => {
      invokeReactClick(generateBtn!);
    });

    const afterGenText = extractText(mockRoot);
    expect(afterGenText).toContain("Kadane's Algorithm Visualizer");
    expect(afterGenText).toContain('Step 1 / 41');

    // Click Next step on mobile playback bar
    const nextBtn = findButtonsByAriaLabel(mockRoot, 'Next step')[0];
    expect(nextBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(nextBtn!);
    });
    expect(extractText(mockRoot)).toContain('Step 2 / 41');

    // Open Stage Options bottom sheet
    const optionsBtn = findButtonsByAriaLabel(mockRoot, 'Open stage options')[0];
    expect(optionsBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(optionsBtn!);
    });
    expect(findNodesByRole(mockRoot, 'dialog')).toHaveLength(1);
    expect(extractText(mockRoot)).toContain('Stage Options');

    const doneBtn = findButtonsByText(mockRoot, 'Done')[0];
    await act(async () => {
      invokeReactClick(doneBtn!);
    });
    expect(findNodesByRole(mockRoot, 'dialog')).toHaveLength(0);

    // Switch to AI & Analysis mode
    const aiModeBtn = findButtonsByText(mockRoot, 'AI & Analysis')[0];
    await act(async () => {
      invokeReactClick(aiModeBtn!);
    });
    expect(extractText(mockRoot)).toContain('Analyze Code');

    // Switch to Workspace mode
    const workspaceBtn = findButtonsByText(mockRoot, 'Workspace')[0];
    await act(async () => {
      invokeReactClick(workspaceBtn!);
    });
    expect(extractText(mockRoot)).toContain('Workspace & Samples');
    expect(extractText(mockRoot)).toContain('Starter Algorithms');

    await act(async () => {
      root.unmount();
    });
  });

  it('renders N-Queens 4x4 grid template cleanly in mobile hideInlinePlayback mode', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(VisualizerHost, {
          config: N_QUEENS_MOBILE_CONFIG,
          displayOptions: { hideInlinePlayback: true },
        })
      );
    });

    const text = extractText(container as unknown as MockDomNode);
    expect(text).toContain('N-Queens 4x4 Backtracking');
    expect(text).toContain('4×4');
    expect(text).toContain('♛');

    await act(async () => {
      root.unmount();
    });
  });

  it('handles overlay back stack in LIFO order for Capacitor hardware back', () => {
    const calls: string[] = [];
    const unreg1 = registerOverlayBackHandler(() => calls.push('first'));
    const unreg2 = registerOverlayBackHandler(() => calls.push('second'));

    expect(consumeTopOverlayBackHandler()).toBe(true);
    expect(calls).toEqual(['second']);
    unreg2();

    expect(consumeTopOverlayBackHandler()).toBe(true);
    expect(calls).toEqual(['second', 'first']);
    unreg1();

    expect(consumeTopOverlayBackHandler()).toBe(false);
  });
});
