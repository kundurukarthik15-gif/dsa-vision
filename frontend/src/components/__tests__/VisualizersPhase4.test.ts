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
import { buildEmbedSnippet, matchSharedVisualizerId } from '../../api/visualizers.js';
import App from '../../App.js';
import CodeGeneratorTab from '../CodeGeneratorTab.js';
import LearningDashboard from '../LearningDashboard.js';
import ShareView from '../../pages/ShareView.js';
import { kadaneConfig } from '../../data/kadaneConfig.js';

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

describe('Phase 4 Visualizers Persistence, Library & ShareView', () => {
  let originalFetch: typeof globalThis.fetch | undefined;
  let originalCreateElement: ((tag: string) => unknown) | undefined;
  let originalAddEventListener: unknown;
  let originalRemoveEventListener: unknown;
  let originalLocation: Location | undefined;

  beforeEach(() => {
    setupDomGlobals();
    originalFetch = globalThis.fetch;
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
      location?: Location;
    };
    originalAddEventListener = win.addEventListener;
    originalRemoveEventListener = win.removeEventListener;
    originalLocation = win.location;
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
          if (String(child.tagName || '').toLowerCase() === 'option') selectEl.options.push(child);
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
      location?: Location;
    };
    win.addEventListener = originalAddEventListener;
    win.removeEventListener = originalRemoveEventListener;
    if (originalLocation) {
      win.location = originalLocation;
    } else {
      delete win.location;
    }
    if (originalCreateElement) {
      (globalThis as unknown as { document: { createElement: (tag: string) => unknown } }).document.createElement =
        originalCreateElement;
    }
  });

  it('builds iframe embed snippet and matches /v/:uuid paths cleanly', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(buildEmbedSnippet(id, 'http://localhost:5173')).toBe(
      `<iframe src="http://localhost:5173/v/${id}" width="100%" height="720" style="border:1px solid #1f2937;border-radius:12px" title="DSA Vision Visualizer"></iframe>`
    );
    expect(matchSharedVisualizerId(`/v/${id}`)).toBe(id);
    expect(matchSharedVisualizerId(`/v/${id}/`)).toBe(id);
    expect(matchSharedVisualizerId('/')).toBeNull();
  });

  it('saves visualizers locally via Save to Library in CodeGeneratorTab without authentication', async () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;

    try {
      globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
        const target = String(url);
        if (target.includes('/api/generator/status')) {
          return new Response(
            JSON.stringify({ llmEnabled: false, provider: null, availableProviders: [], fallbacks: [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (target.includes('/api/generator/generate')) {
          return new Response(JSON.stringify({ config: kadaneConfig }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }) as typeof globalThis.fetch;

      const container = document.createElement('div');
      const root = createRoot(container);

      await act(async () => {
        root.render(React.createElement(CodeGeneratorTab));
      });

      const mockRoot = container as unknown as MockDomNode;
      await act(async () => {
        invokeReactClick(findButtonsByText(mockRoot, 'Generate Visualizer')[0]!);
      });

      const saveBtn = findButtonsByText(mockRoot, 'Save to Library')[0];
      expect(saveBtn).toBeDefined();

      await act(async () => {
        invokeReactClick(saveBtn!);
      });

      const rawSaved = store.get('dsa_vision_local_visualizers');
      expect(rawSaved).toBeTruthy();
      const parsedList = JSON.parse(rawSaved!) as Array<{
        language: string;
        algorithm: string;
      }>;
      expect(parsedList).toHaveLength(1);
      expect(parsedList[0]?.language).toBe('python');
      expect(parsedList[0]?.algorithm).toBe("Kadane's Algorithm");

      const text = extractText(mockRoot);
      expect(text).toContain('Saved locally to Library!');
      expect(text).not.toContain('Sign in to save');

      await act(async () => {
        root.unmount();
      });
    } finally {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  });

  it('renders ShareView when App boots on /v/:uuid and handles 404 cleanly', async () => {
    const shareId = '22222222-2222-4222-8222-222222222222';
    (globalThis as unknown as { window: { location: { pathname: string; origin: string } } }).window.location = {
      pathname: `/v/${shareId}`,
      origin: 'http://localhost:5173',
    };

    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: shareId,
          title: kadaneConfig.meta.title,
          algorithm: kadaneConfig.meta.algorithm,
          template: 'array-scan',
          language: 'python',
          config: kadaneConfig,
          created_at: '2026-12-15T12:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(App));
    });

    const text = extractText(container as unknown as MockDomNode);
    expect(text).toContain('Generated with DSA Vision');
    expect(text).toContain("Kadane's Algorithm Visualizer");

    await act(async () => {
      root.unmount();
    });

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: 'Not Found', message: 'Visualizer not found.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof globalThis.fetch;

    const nfContainer = document.createElement('div');
    const nfRoot = createRoot(nfContainer);
    await act(async () => {
      nfRoot.render(React.createElement(ShareView, { id: 'missing-id' }));
    });
    expect(extractText(nfContainer as unknown as MockDomNode)).toContain('Visualizer not found');

    await act(async () => {
      nfRoot.unmount();
    });
  });

  it('loads and displays My Visualizers in LearningDashboard for authenticated users', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          visualizers: [
            {
              id: '33333333-3333-4333-8333-333333333333',
              title: 'Bubble Sort Visualizer',
              algorithm: 'bubble-sort',
              template: 'sort',
              language: 'python',
              created_at: '2026-12-15T12:00:00Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(LearningDashboard, {
          isAuthenticated: true,
          needsEmailVerification: false,
          accessToken: 'alice-token',
          displayName: 'Alice',
          userEmail: 'alice@example.com',
          algorithms: [],
          progressBySlug: {},
          loading: false,
          error: null,
          onRetry: vi.fn(),
          onContinueLearning: vi.fn(),
          onOpenAuthModal: vi.fn(),
          onBackToVisualizer: vi.fn(),
        })
      );
    });

    const text = extractText(container as unknown as MockDomNode);
    expect(text).toContain('My Visualizers');
    expect(text).toContain('Bubble Sort Visualizer');
    expect(text).toContain('bubble-sort');

    await act(async () => {
      root.unmount();
    });
  });
});
