import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../../lib/supabase.js', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({
      select: () => ({ order: async () => ({ data: [], error: null }) }),
    }),
  },
}));

import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import App from '../../App.js';
import LearnHome from '../LearnHome.js';
import PatternsCatalog from '../PatternsCatalog.js';
import PracticeView from '../PracticeView.js';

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
  if (typeof node.textContent === 'string') parts.push(node.textContent);
  if (Array.isArray(node.childNodes)) {
    parts.push(...node.childNodes.map((child) => extractText(child)));
  }
  const tag = String(node.tagName || '').toLowerCase();
  const joined = parts.join('');
  return tag ? `${joined} ` : joined;
}

function findButtonsByText(node: MockDomNode | undefined, needle: string): MockDomNode[] {
  const matches: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return matches;
  if (String(node.tagName || '').toLowerCase() === 'button') {
    if (extractText(node).includes(needle)) matches.push(node);
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      matches.push(...findButtonsByText(child, needle));
    }
  }
  return matches;
}

function invokeReactClick(buttonNode: MockDomNode): void {
  const key = Object.keys(buttonNode).find((k) => k.startsWith('__reactProps$'));
  const handler = key ? (buttonNode[key] as Record<string, unknown>)?.onClick : undefined;
  if (typeof handler !== 'function') {
    throw new Error('Button onClick handler missing');
  }
  (handler as (e: { preventDefault: () => void }) => void)({ preventDefault: () => {} });
}

describe('Phase 7 Editorial LearnHome & PatternsCatalog', () => {
  let originalFetch: typeof globalThis.fetch | undefined;
  let originalCreateElement: ((tag: string) => unknown) | undefined;
  let originalAddEventListener: unknown;
  let originalRemoveEventListener: unknown;

  beforeEach(() => {
    setupDomGlobals();
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ categories: [], topics: [] }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof globalThis.fetch;
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    originalAddEventListener = win.addEventListener;
    originalRemoveEventListener = win.removeEventListener;
    if (typeof win.addEventListener !== 'function') win.addEventListener = () => {};
    if (typeof win.removeEventListener !== 'function') win.removeEventListener = () => {};

    const doc = (globalThis as unknown as {
      document: { createElement: (tag: string) => MockDomNode };
    }).document;
    originalCreateElement = doc.createElement;
    doc.createElement = (tag: string) => {
      const el = originalCreateElement!(tag) as MockDomNode;
      if (tag.toLowerCase() === 'select') {
        const selectEl = el as MockDomNode & {
          options: MockDomNode[];
          appendChild: (c: MockDomNode) => MockDomNode;
        };
        selectEl.options = [];
        const base = selectEl.appendChild.bind(selectEl);
        selectEl.appendChild = (child: MockDomNode) => {
          if (String(child.tagName || '').toLowerCase() === 'option') {
            selectEl.options.push(child);
          }
          return base(child);
        };
      }
      return el;
    };
  });

  afterEach(() => {
    if (originalFetch) globalThis.fetch = originalFetch;
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    win.addEventListener = originalAddEventListener;
    win.removeEventListener = originalRemoveEventListener;
    if (originalCreateElement) {
      (globalThis as unknown as {
        document: { createElement: (tag: string) => unknown };
      }).document.createElement = originalCreateElement;
    }
  });

  it('renders editorial hero, featured Bubble Sort card with curved pointer, and 6 learning path parts', async () => {
    const onOpenTopic = vi.fn();
    const onOpenStudio = vi.fn();
    const onTryPractice = vi.fn();

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(LearnHome, {
          onOpenTopic,
          onOpenStudio,
          onTryPractice,
        })
      );
    });

    const mockRoot = container as unknown as MockDomNode;
    const text = extractText(mockRoot);

    expect(text).toContain('Learn data structures and algorithms, step by step.');
    expect(text).not.toContain('Try a quiz');
    expect(text).toContain('Bubble Sort');
    expect(text).toContain('One pass bubbles up the largest');
    expect(text).toContain('comparing these two');
    expect(text).toContain('The learning path');
    expect(text).toContain('Foundations');
    expect(text).toContain('Linear structures');
    expect(text).toContain('Sorting & Searching');
    expect(text).toContain('Trees & Heaps');
    expect(text).toContain('Graphs');
    expect(text).toContain('DP & Backtracking');
    expect(text).toContain('N-Queens');
    expect(text).toContain('Dijkstra Shortest Path');

    const startBtn = findButtonsByText(mockRoot, 'Start with Big O Notation')[0];
    expect(startBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(startBtn!);
    });
    expect(onOpenTopic).toHaveBeenCalledTimes(1);
    expect(onOpenTopic.mock.calls[0]?.[0]?.id).toBe('big-o');

    const openLessonBtn = findButtonsByText(mockRoot, 'Open this lesson')[0];
    expect(openLessonBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(openLessonBtn!);
    });
    expect(onOpenTopic).toHaveBeenCalledTimes(2);
    expect(onOpenTopic.mock.calls[1]?.[0]?.id).toBe('bubble-sort');

    await act(async () => {
      root.unmount();
    });
  });

  it('filters and opens topics from PatternsCatalog', async () => {
    const onOpenTopic = vi.fn();
    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(PatternsCatalog, { onOpenTopic }));
    });

    const mockRoot = container as unknown as MockDomNode;
    expect(extractText(mockRoot)).toContain('Algorithm Patterns Library');

    const graphsFilter = findButtonsByText(mockRoot, 'Graphs')[0];
    expect(graphsFilter).toBeDefined();
    await act(async () => {
      invokeReactClick(graphsFilter!);
    });

    const filteredText = extractText(mockRoot);
    expect(filteredText).toContain('Dijkstra Shortest Path');
    expect(filteredText).not.toContain('Bubble Sort');

    const dijkstraCard = findButtonsByText(mockRoot, 'Dijkstra Shortest Path')[0];
    expect(dijkstraCard).toBeDefined();
    await act(async () => {
      invokeReactClick(dijkstraCard!);
    });
    expect(onOpenTopic).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'dijkstra' }),
      true
    );

    await act(async () => {
      root.unmount();
    });
  });

  it('loads PracticeView problems & summary and launches Studio on Try Solution', async () => {
    const onOpenTopic = vi.fn();
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith('/api/practice/problems')) {
        return new Response(
          JSON.stringify({
            problems: [
              {
                id: 'pq-merge-sort',
                slug: 'merge-sort',
                topicSlug: 'merge-sort',
                title: 'Merge Sort',
                category: 'sorting-searching',
                categoryTitle: 'Sorting & Searching',
                pattern: 'Sorting',
                difficulty: 'Medium',
                timeComplexity: 'O(n log n)',
                spaceComplexity: 'O(n)',
                description: 'Divide and merge recursively.',
                sampleInput: 'arr = [8, 3, 5]',
                sampleOutput: '[3, 5, 8]',
                hints: ['Divide at mid and merge sorted halves.'],
                starterCode: { python: 'def mergeSort(arr):\n    return arr', javascript: '' },
              },
            ],
            total: 1,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.endsWith('/api/practice/summary')) {
        return new Response(
          JSON.stringify({
            totalProblems: 1,
            byCategory: [{ category: 'sorting-searching', title: 'Sorting & Searching', count: 1 }],
            byPattern: [{ pattern: 'Sorting', count: 1 }],
            byDifficulty: { Easy: 0, Medium: 1, Hard: 0 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(PracticeView, { onOpenTopic }));
    });

    const mockRoot = container as unknown as MockDomNode;
    const text = extractText(mockRoot);
    expect(text).toContain('Guided Practice & Patterns');
    expect(text).toContain('Patterns Library');
    expect(text).toContain('Merge Sort');

    const hintBtn = findButtonsByText(mockRoot, 'Hint')[0];
    expect(hintBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(hintBtn!);
    });
    expect(extractText(mockRoot)).toContain('Divide at mid and merge sorted halves.');

    const tryBtn = findButtonsByText(mockRoot, 'Try Solution')[0];
    expect(tryBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(tryBtn!);
    });
    expect(onOpenTopic).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'merge-sort', title: 'Merge Sort' }),
      true
    );

    const patternsTabBtn = findButtonsByText(mockRoot, 'Patterns Library')[0];
    expect(patternsTabBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(patternsTabBtn!);
    });
    expect(extractText(mockRoot)).toContain('Algorithm Patterns Library');

    const openPatternBtn = findButtonsByText(mockRoot, 'Open in Studio')[0];
    expect(openPatternBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(openPatternBtn!);
    });
    expect(onOpenTopic).toHaveBeenCalledTimes(2);

    await act(async () => {
      root.unmount();
    });
  });

  it('renders App header in Open Source mode with single active tab and no Dashboard or Auth controls', async () => {
    const win = globalThis as unknown as {
      location?: { pathname: string; origin: string };
    };
    win.location = { pathname: '/', origin: 'http://localhost:5173' };

    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith('/api/traces')) {
        return new Response(JSON.stringify({ traces: [] }), { status: 200 });
      }
      if (target.includes('/api/traces/')) {
        return new Response(JSON.stringify({}), { status: 404 });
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
    const text = extractText(mockRoot);
    expect(text).toContain('DSA Vision');
    expect(text).toContain('K A R T H I K');
    expect(text).toContain('Learn');
    expect(text).toContain('Studio');
    expect(text).toContain('Practice');
    expect(text).not.toContain('Open Source');
    expect(text).not.toContain('Try a quiz');
    expect(text).not.toContain('Patterns');
    expect(text).not.toContain('Dashboard');
    expect(text).not.toContain('Sign In');
    expect(text).not.toContain('Sign Up');
    expect(text).not.toContain('Guest');

    // Only one primary nav tab is active at a time
    const getAriaPressed = (btn: MockDomNode | undefined): unknown => {
      if (!btn) return undefined;
      const key = Object.keys(btn).find((k) => k.startsWith('__reactProps$'));
      return key ? (btn[key] as Record<string, unknown>)['aria-pressed'] : undefined;
    };
    const learnBtn = findButtonsByText(mockRoot, 'Learn')[0];
    const studioBtn = findButtonsByText(mockRoot, 'Studio')[0];
    expect(getAriaPressed(learnBtn)).toBe(true);
    expect(getAriaPressed(studioBtn)).toBe(false);

    await act(async () => {
      invokeReactClick(studioBtn!);
    });
    expect(getAriaPressed(findButtonsByText(mockRoot, 'Studio')[0])).toBe(true);
    expect(getAriaPressed(findButtonsByText(mockRoot, 'Learn')[0])).toBe(false);

    await act(async () => {
      root.unmount();
    });
    delete win.location;
  });
});
