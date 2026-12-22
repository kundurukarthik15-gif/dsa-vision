import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import ProgressIndicator from '../ProgressIndicator.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import type { Trace } from '../../types/vep.js';

function makeTrace(stepCount: number): Trace {
  return {
    id: `trace-${stepCount}`,
    title: `Trace ${stepCount}`,
    language: 'python',
    track: 'dsa',
    algorithm: 'linear-search',
    totalSteps: Math.max(1, stepCount),
    steps: Array.from({ length: stepCount }, (_, i) => ({
      step: i,
      nodes: [],
      edges: [],
      variables: [],
      explanation: `Step ${i}`,
    })),
  };
}

function collectNodes(node: any, out: any[] = []): any[] {
  if (!node) return out;
  out.push(node);
  if (Array.isArray(node.childNodes)) {
    for (const child of node.childNodes) {
      collectNodes(child, out);
    }
  }
  return out;
}

function extractText(node: any): string {
  if (!node) return '';
  if (node.nodeType === 3) return String(node.nodeValue ?? '');
  const parts: string[] = [];
  if (typeof node.textContent === 'string') {
    parts.push(node.textContent);
  }
  if (Array.isArray(node.childNodes)) {
    // Concatenate sibling text nodes directly without inserting extra spaces inside spans
    const childrenText = node.childNodes.map(extractText).join('');
    parts.push(childrenText);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

describe('ProgressIndicator Component', () => {
  let origCreateElement: any;
  let activeRoot: Root | null = null;

  beforeEach(() => {
    setupDomGlobals();
    origCreateElement = (globalThis as any).document.createElement;

    (globalThis as any).document.createElement = (tag: string) => {
      const el = origCreateElement(tag);
      el.attributes = {};
      el.setAttribute = (name: string, value: string) => {
        el.attributes[name] = String(value);
      };
      el.removeAttribute = (name: string) => {
        delete el.attributes[name];
      };
      return el;
    };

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
    if ((globalThis as any).document && origCreateElement) {
      (globalThis as any).document.createElement = origCreateElement;
    }
  });

  async function mountProgressIndicator() {
    const container = (globalThis as any).document.createElement('div');
    activeRoot = createRoot(container);
    await act(async () => {
      activeRoot!.render(React.createElement(ProgressIndicator));
    });
    return container;
  }

  it('renders 0% progress when trace is null or empty', async () => {
    const container = await mountProgressIndicator();

    const text = extractText(container);
    const bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );

    expect(text).toContain('Step 0 / 0');
    expect(text).toContain('0%');
    expect(bar).toBeDefined();
    expect(bar.attributes['aria-valuemin']).toBe('0');
    expect(bar.attributes['aria-valuemax']).toBe('100');
    expect(bar.attributes['aria-valuenow']).toBe('0');
    expect(bar.attributes['aria-label']).toBe('Visualization progress');
    expect(bar.childNodes[0].style.width).toBe('0%');

    // Also test a trace with an empty steps array
    await act(async () => {
      usePlaybackStore.setState({ trace: makeTrace(0), currentStep: 0 });
    });

    const emptyText = extractText(container);
    const emptyBar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );
    expect(emptyText).toContain('Step 0 / 0');
    expect(emptyText).toContain('0%');
    expect(emptyBar.attributes['aria-valuenow']).toBe('0');
    expect(emptyBar.childNodes[0].style.width).toBe('0%');
  });

  it('renders 100% progress for a single-step trace without division by zero', async () => {
    usePlaybackStore.getState().setTrace(makeTrace(1));
    const container = await mountProgressIndicator();

    const text = extractText(container);
    const bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );

    expect(text).toContain('Step 1 / 1');
    expect(text).toContain('100%');
    expect(bar.attributes['aria-valuenow']).toBe('100');
    expect(bar.childNodes[0].style.width).toBe('100%');
  });

  it('renders first, middle, and final steps and updates dynamically when currentStep changes', async () => {
    usePlaybackStore.getState().setTrace(makeTrace(4));
    const container = await mountProgressIndicator();

    // First step (step 0 -> Step 1 / 4, 25%)
    let text = extractText(container);
    let bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );
    expect(text).toContain('Step 1 / 4');
    expect(text).toContain('25%');
    expect(bar.attributes['aria-valuenow']).toBe('25');
    expect(bar.childNodes[0].style.width).toBe('25%');

    // Middle step (step 1 -> Step 2 / 4, 50%)
    await act(async () => {
      usePlaybackStore.getState().nextStep();
    });

    text = extractText(container);
    bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );
    expect(text).toContain('Step 2 / 4');
    expect(text).toContain('50%');
    expect(bar.attributes['aria-valuenow']).toBe('50');
    expect(bar.childNodes[0].style.width).toBe('50%');

    // Final step (step 3 -> Step 4 / 4, 100%)
    await act(async () => {
      usePlaybackStore.getState().goToStep(3);
    });

    text = extractText(container);
    bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );
    expect(text).toContain('Step 4 / 4');
    expect(text).toContain('100%');
    expect(bar.attributes['aria-valuenow']).toBe('100');
    expect(bar.childNodes[0].style.width).toBe('100%');
  });

  it('clamps out-of-range currentStep values safely', async () => {
    usePlaybackStore.setState({ trace: makeTrace(4), currentStep: 99 });
    const container = await mountProgressIndicator();

    let text = extractText(container);
    let bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );
    expect(text).toContain('Step 4 / 4');
    expect(text).toContain('100%');
    expect(bar.attributes['aria-valuenow']).toBe('100');

    await act(async () => {
      usePlaybackStore.setState({ currentStep: -3 });
    });

    text = extractText(container);
    bar = collectNodes(container).find(
      (n) => n.attributes?.role === 'progressbar'
    );
    expect(text).toContain('Step 1 / 4');
    expect(text).toContain('25%');
    expect(bar.attributes['aria-valuenow']).toBe('25');
  });
});
