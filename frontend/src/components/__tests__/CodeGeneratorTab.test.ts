import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import CodeGeneratorTab from '../CodeGeneratorTab.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import { kadaneConfig } from '../../data/kadaneConfig.js';
import {
  buildStandaloneFilename,
  createStandaloneHtml,
  downloadStandaloneHtml,
} from '../../utils/exportStandaloneHtml.js';

interface MockDomNode {
  nodeType?: number;
  nodeValue?: unknown;
  tagName?: string;
  textContent?: unknown;
  childNodes?: MockDomNode[];
  disabled?: boolean;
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

function getReactProps(node: MockDomNode): Record<string, unknown> {
  const key = Object.keys(node).find((k) => k.startsWith('__reactProps$'));
  return key && typeof node[key] === 'object' && node[key] !== null
    ? (node[key] as Record<string, unknown>)
    : {};
}

function invokeReactClick(buttonNode: MockDomNode): void {
  const reactProps = getReactProps(buttonNode);
  const onClick = reactProps.onClick;
  if (typeof onClick !== 'function') {
    throw new Error('Button onClick handler not found on React node');
  }
  (onClick as (ev: { preventDefault: () => void }) => void)({ preventDefault: () => {} });
}

function findNodeById(node: MockDomNode | undefined, id: string): MockDomNode | null {
  if (!node || typeof node !== 'object') return null;
  if (node.id === id || getReactProps(node).id === id) return node;
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      const found = findNodeById(child, id);
      if (found) return found;
    }
  }
  return null;
}

function findNodesByTag(node: MockDomNode | undefined, tagName: string): MockDomNode[] {
  const matches: MockDomNode[] = [];
  if (!node || typeof node !== 'object') return matches;
  if (String(node.tagName || '').toLowerCase() === tagName.toLowerCase()) {
    matches.push(node);
  }
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      matches.push(...findNodesByTag(child, tagName));
    }
  }
  return matches;
}

function invokeReactChange(node: MockDomNode, value: string): void {
  const reactProps = getReactProps(node);
  const onChange = reactProps.onChange;
  if (typeof onChange !== 'function') {
    throw new Error('onChange handler not found on React node');
  }
  (onChange as (ev: { target: { value: string } }) => void)({ target: { value } });
}

describe('exportStandaloneHtml', () => {
  it('builds a clean filename and self-contained interactive HTML document', () => {
    expect(buildStandaloneFilename(kadaneConfig)).toBe(
      'visualizer-kadane-s-algorithm.html'
    );
    expect(
      buildStandaloneFilename({
        ...kadaneConfig,
        meta: { ...kadaneConfig.meta, algorithm: 'kadane-max-subarray' },
      })
    ).toBe('visualizer-kadane-max-subarray.html');

    const html = createStandaloneHtml(kadaneConfig);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('https://cdn.tailwindcss.com');
    expect(html).toContain('id="visualizer-config"');
    expect(html).toContain('trajectory-canvas');
    expect(html).toContain('Step ');
  });

  it('escapes script closing sequences inside serialized config', () => {
    const withTag = {
      ...kadaneConfig,
      meta: {
        ...kadaneConfig.meta,
        title: '</script><script>alert(1)</script>',
      },
    };
    const html = createStandaloneHtml(withTag);
    expect(html).not.toContain('</script><script>alert(1)');
    expect(html).toContain('\\u003c/script>');
  });
});

describe('CodeGeneratorTab', () => {
  let originalFetch: typeof globalThis.fetch | undefined;
  let originalCreateElement: ((tag: string) => unknown) | undefined;
  let originalAddEventListener: unknown;
  let originalRemoveEventListener: unknown;

  beforeEach(() => {
    setupDomGlobals();
    originalFetch = globalThis.fetch;
    const win = globalThis as unknown as {
      addEventListener?: unknown;
      removeEventListener?: unknown;
    };
    originalAddEventListener = win.addEventListener;
    originalRemoveEventListener = win.removeEventListener;
    if (typeof win.addEventListener !== 'function') {
      win.addEventListener = () => {};
    }
    if (typeof win.removeEventListener !== 'function') {
      win.removeEventListener = () => {};
    }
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
    if (originalFetch) {
      globalThis.fetch = originalFetch;
    }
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

  it('generates and renders a visualizer from pasted code', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/api/generator/status')) {
        return new Response(
          JSON.stringify({
            llmEnabled: true,
            provider: 'gemini',
            availableProviders: ['gemini', 'deepseek'],
            fallbacks: ['kadane'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ config: kadaneConfig }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(CodeGeneratorTab));
    });

    const mockRoot = container as unknown as MockDomNode;
    const generateBtn = findButtonsByText(mockRoot, 'Generate Visualizer')[0];
    const downloadBtnBefore = findButtonsByText(mockRoot, 'Download Standalone HTML')[0];

    expect(generateBtn).toBeDefined();
    expect(downloadBtnBefore).toBeDefined();
    expect(getReactProps(downloadBtnBefore!).disabled).toBe(true);

    await act(async () => {
      invokeReactClick(generateBtn!);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/generator/generate',
      expect.objectContaining({ method: 'POST' })
    );

    const renderedText = extractText(mockRoot);
    expect(renderedText).toContain("Kadane's Algorithm Visualizer");
    expect(renderedText).toContain('Step 1 / 41');

    const downloadBtnAfter = findButtonsByText(mockRoot, 'Download Standalone HTML')[0];
    expect(getReactProps(downloadBtnAfter!).disabled).toBe(false);

    await act(async () => {
      root.unmount();
    });
  });

  it('displays an error banner when generation fails', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/api/generator/status')) {
        return new Response(
          JSON.stringify({
            llmEnabled: false,
            provider: null,
            availableProviders: [],
            fallbacks: ['kadane'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ error: 'Bad Request', message: 'Pattern not recognized.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(CodeGeneratorTab));
    });

    const mockRoot = container as unknown as MockDomNode;
    const generateBtn = findButtonsByText(mockRoot, 'Generate Visualizer')[0];

    await act(async () => {
      invokeReactClick(generateBtn!);
    });

    expect(extractText(mockRoot)).toContain('Pattern not recognized.');

    await act(async () => {
      root.unmount();
    });
  });

  it('sends user instructions, keeps AI provider collapsed under Advanced, and supports Visualizer Adjuster', async () => {
    let generatePayload: Record<string, unknown> | null = null;
    const fetchMock = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        if (String(url).includes('/api/generator/status')) {
          return new Response(
            JSON.stringify({
              llmEnabled: true,
              provider: 'gemini',
              availableProviders: ['gemini', 'deepseek'],
              fallbacks: ['kadane'],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (init?.body && typeof init.body === 'string') {
          generatePayload = JSON.parse(init.body) as Record<string, unknown>;
        }
        return new Response(JSON.stringify({ config: kadaneConfig }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    );
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(CodeGeneratorTab));
    });

    const mockRoot = container as unknown as MockDomNode;

    // Provider selector lives inside collapsed <details> ("Advanced"), not open by default
    const detailsEls = findNodesByTag(mockRoot, 'details');
    expect(detailsEls.length).toBe(1);
    expect(detailsEls[0]?.open).toBeFalsy();
    expect(extractText(detailsEls[0])).toContain('Advanced');

    const instructionsEl = findNodeById(mockRoot, 'generator-instructions-input');
    expect(instructionsEl).not.toBeNull();
    expect(extractText(mockRoot)).toContain('How do you want the visualizer?');

    await act(async () => {
      invokeReactChange(instructionsEl!, 'Keep explanations short and clear');
    });

    const generateBtn = findButtonsByText(mockRoot, 'Generate Visualizer')[0];
    await act(async () => {
      invokeReactClick(generateBtn!);
    });

    expect(generatePayload).not.toBeNull();
    expect(generatePayload?.instructions).toBe('Keep explanations short and clear');

    const textAfterGen = extractText(mockRoot);
    expect(textAfterGen).toContain('Applied instruction:');
    expect(textAfterGen).toContain('Keep explanations short and clear');
    expect(textAfterGen).toContain('Step 1 / 41');

    // Switch layout to Visualizer Only and toggle Explanation off
    const visualizerOnlyBtn = findButtonsByText(mockRoot, 'Visualizer Only')[0];
    const codePanelToggle = findButtonsByText(mockRoot, 'Code panel')[0];
    const explanationToggle = findButtonsByText(mockRoot, 'Explanation')[0];
    expect(visualizerOnlyBtn).toBeDefined();
    expect(codePanelToggle).toBeDefined();
    expect(explanationToggle).toBeDefined();

    await act(async () => {
      invokeReactClick(visualizerOnlyBtn!);
      invokeReactClick(explanationToggle!);
    });

    expect(extractText(mockRoot)).not.toContain('Initialize Res & Total');

    // Trim preview max steps shown to 20 without breaking controls
    const maxStepsSelect = findNodeById(mockRoot, 'adjuster-max-steps-select');
    expect(maxStepsSelect).not.toBeNull();

    await act(async () => {
      invokeReactChange(maxStepsSelect!, '20');
    });

    expect(extractText(mockRoot)).toContain('Step 1 / 20');

    await act(async () => {
      root.unmount();
    });
  });

  it('runs code analysis and passes synced visualizer step context to AI Co-Developer chat', async () => {
    let analyzePayload: Record<string, unknown> | null = null;
    let assistantPayload: Record<string, unknown> | null = null;

    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.endsWith('/api/generator/status')) {
          return new Response(JSON.stringify({ llmEnabled: false, provider: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/analyze')) {
          analyzePayload = JSON.parse(String(init?.body ?? '{}')) as Record<
            string,
            unknown
          >;
          return new Response(
            JSON.stringify({
              analysis: {
                language: 'python',
                syntaxValid: true,
                confirmedErrors: [],
                suspectedIssues: [
                  {
                    line: 3,
                    message: 'Index nums[0] assumes non-empty array.',
                    reason: 'Empty input raises IndexError.',
                    confidence: 'medium',
                  },
                ],
                complexity: {
                  time: 'O(n)',
                  space: 'O(1)',
                  explanation: 'Single pass over nums.',
                },
                edgeCases: ['Empty array', 'All negative values'],
                algorithmSummary: "Kadane's maximum subarray algorithm.",
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.endsWith('/api/assistant/chat')) {
          assistantPayload = JSON.parse(String(init?.body ?? '{}')) as Record<
            string,
            unknown
          >;
          return new Response(
            JSON.stringify({
              reply: 'Currently on line 3 initializing res before the loop.',
              mode: 'deterministic',
              referencedLines: [3],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ config: kadaneConfig }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    );
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(CodeGeneratorTab));
    });

    const mockRoot = container as unknown as MockDomNode;

    // 1. Run Code Analysis
    const analyzeBtn = findButtonsByText(mockRoot, 'Analyze Code')[0];
    expect(analyzeBtn).toBeDefined();

    await act(async () => {
      invokeReactClick(analyzeBtn!);
    });

    expect(analyzePayload).not.toBeNull();
    const analysisText = extractText(mockRoot);
    expect(analysisText).toContain('Syntax Valid');
    expect(analysisText).toContain('Time: O(n)');
    expect(analysisText).toContain('Space: O(1)');
    expect(analysisText).toContain('Index nums[0] assumes non-empty array.');

    // 2. Generate Visualizer so onStepChange syncs active playback step
    const generateBtn = findButtonsByText(mockRoot, 'Generate Visualizer')[0];
    await act(async () => {
      invokeReactClick(generateBtn!);
    });

    // 3. Switch to AI Co-Developer tab and ask quick prompt
    const chatTabBtn = findButtonsByText(mockRoot, 'AI Co-Developer')[0];
    expect(chatTabBtn).toBeDefined();

    await act(async () => {
      invokeReactClick(chatTabBtn!);
    });

    const quickPromptBtn = findButtonsByText(mockRoot, 'Explain current step')[0];
    expect(quickPromptBtn).toBeDefined();

    await act(async () => {
      invokeReactClick(quickPromptBtn!);
    });

    expect(assistantPayload).not.toBeNull();
    expect(assistantPayload?.question).toBe('Explain current step');
    const sentStep = assistantPayload?.currentStep as
      | { index: number; totalSteps: number; line: number }
      | undefined;
    expect(sentStep).toBeDefined();
    expect(sentStep?.index).toBe(0);
    expect(sentStep?.totalSteps).toBe(41);
    expect(sentStep?.line).toBe(3);

    const chatText = extractText(mockRoot);
    expect(chatText).toContain('Currently on line 3 initializing res before the loop.');
    expect(chatText).toContain('Line 3');

    await act(async () => {
      root.unmount();
    });
  });

  it('renders Visualizer Studio without Workspace Files sidebar, project/run clutter, or auth gates', async () => {
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/generator/status')) {
        return new Response(JSON.stringify({ llmEnabled: false, provider: null }), {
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
    const text = extractText(mockRoot);
    const editorEl = findNodeById(mockRoot, 'generator-code-input');
    expect(editorEl).toBeDefined();
    expect(text).toContain('Visualizer Studio');
    expect(text).not.toContain('Quick samples:');
    expect(text).not.toContain('Workspace Files');
    expect(text).not.toContain('Recent Runs');
    expect(text).not.toContain('Hide Sidebar');
    expect(text).not.toContain('Show Sidebar');
    expect(text).not.toContain('Save Project');
    expect(text).not.toContain('Sign in to save');
    expect(text).not.toContain('Dashboard');

    await act(async () => {
      root.unmount();
    });
  });

  it('downloads standalone HTML directly from generated config without login or saving', async () => {
    vi.useFakeTimers();
    const originalUrl = globalThis.URL;
    const originalDoc = (globalThis as unknown as {
      document: {
        body?: MockDomNode;
        documentElement: MockDomNode;
        createElement: (tag: string) => MockDomNode;
      };
    }).document;
    const originalBody = originalDoc.body;

    const createdAnchors: Array<MockDomNode & {
      href?: string;
      download?: string;
      rel?: string;
      style?: Record<string, string>;
      clicked?: boolean;
      removed?: boolean;
      click?: () => void;
      remove?: () => void;
    }> = [];
    const capturedBlobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return 'blob:dsa-vision/test-123';
    });
    const revokeObjectURL = vi.fn();

    const bodyMock: MockDomNode & {
      childNodes: MockDomNode[];
      appendChild: (node: MockDomNode) => MockDomNode;
      removeChild: (node: MockDomNode) => MockDomNode;
    } = {
      tagName: 'BODY',
      childNodes: [],
      appendChild(node: MockDomNode) {
        this.childNodes.push(node);
        return node;
      },
      removeChild(node: MockDomNode) {
        const idx = this.childNodes.indexOf(node);
        if (idx !== -1) this.childNodes.splice(idx, 1);
        return node;
      },
    };
    originalDoc.body = bodyMock;

    const prevCreate = originalDoc.createElement;
    originalDoc.createElement = (tag: string) => {
      const node = prevCreate(tag) as MockDomNode & {
        href?: string;
        download?: string;
        rel?: string;
        style?: Record<string, string>;
        clicked?: boolean;
        removed?: boolean;
        click?: () => void;
        remove?: () => void;
      };
      if (tag.toLowerCase() === 'a') {
        node.style = node.style ?? {};
        node.click = () => {
          node.clicked = true;
        };
        node.remove = () => {
          node.removed = true;
          bodyMock.removeChild(node);
        };
        createdAnchors.push(node);
      }
      return node;
    };

    const MockUrl = class extends originalUrl {
      static override createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
      static override revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL;
    };
    globalThis.URL = MockUrl as unknown as typeof URL;

    try {
      globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
        if (String(input).includes('/api/generator/status')) {
          return new Response(JSON.stringify({ llmEnabled: false, provider: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ config: kadaneConfig }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof globalThis.fetch;

      // Direct utility test
      const directFilename = downloadStandaloneHtml(kadaneConfig);
      expect(directFilename).toBe('visualizer-kadane-s-algorithm.html');
      expect(createdAnchors.length).toBe(1);
      expect(createdAnchors[0]?.download).toBe('visualizer-kadane-s-algorithm.html');
      expect(createdAnchors[0]?.href).toBe('blob:dsa-vision/test-123');
      expect(createdAnchors[0]?.clicked).toBe(true);
      expect(createdAnchors[0]?.removed).toBe(true);

      // End-to-end UI button test without login or savedRecord
      const container = document.createElement('div');
      const root = createRoot(container);

      await act(async () => {
        root.render(React.createElement(CodeGeneratorTab));
      });

      const mockRoot = container as unknown as MockDomNode;
      const generateBtn = findButtonsByText(mockRoot, 'Generate Visualizer')[0];
      await act(async () => {
        invokeReactClick(generateBtn!);
      });

      const downloadBtn = findButtonsByText(mockRoot, 'Download Standalone HTML')[0];
      expect(downloadBtn).toBeDefined();
      expect(getReactProps(downloadBtn!).disabled).toBe(false);

      await act(async () => {
        invokeReactClick(downloadBtn!);
      });

      expect(createdAnchors.length).toBe(2);
      expect(createdAnchors[1]?.download).toBe('visualizer-kadane-s-algorithm.html');
      expect(createdAnchors[1]?.clicked).toBe(true);
      expect(createdAnchors[1]?.removed).toBe(true);
      expect(capturedBlobs[1]?.type).toBe('text/html;charset=utf-8');
      const htmlText = await capturedBlobs[1]!.text();
      expect(htmlText).toContain('<!DOCTYPE html>');
      expect(htmlText).toContain("Kadane's Algorithm Visualizer");
      expect(extractText(mockRoot)).toContain('Downloaded visualizer-kadane-s-algorithm.html.');

      vi.advanceTimersByTime(1000);
      expect(revokeObjectURL).toHaveBeenCalledTimes(2);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:dsa-vision/test-123');

      await act(async () => {
        root.unmount();
      });
    } finally {
      vi.useRealTimers();
      globalThis.URL = originalUrl;
      originalDoc.body = originalBody;
      originalDoc.createElement = prevCreate;
    }
  });
});
