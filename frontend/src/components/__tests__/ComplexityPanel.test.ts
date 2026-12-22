import { describe, it, expect, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ComplexityPanel from '../ComplexityPanel.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import type { Trace } from '../../types/vep.js';

const baseTrace: Trace = {
  id: 'test-algo',
  title: 'Test Algorithm',
  language: 'python',
  track: 'dsa',
  algorithm: 'test-algo',
  totalSteps: 1,
  steps: [
    {
      step: 0,
      nodes: [],
      edges: [],
      variables: [],
      explanation: 'Initial step',
    },
  ],
};

function extractText(node: any): string {
  if (!node) return '';
  if (node.nodeType === 3) return String(node.nodeValue ?? '');
  const parts: string[] = [];
  if (typeof node.textContent === 'string') {
    parts.push(node.textContent);
  }
  if (Array.isArray(node.childNodes)) {
    parts.push(...node.childNodes.map(extractText));
  }
  return parts.join(' ');
}

async function renderPanelText(): Promise<string> {
  setupDomGlobals();
  const container = (globalThis as any).document.createElement('div');
  const root = createRoot(container);

  await act(async () => {
    root.render(React.createElement(ComplexityPanel));
  });

  const text = extractText(container);

  await act(async () => {
    root.unmount();
  });

  return text;
}

describe('ComplexityPanel Component', () => {
  beforeEach(() => {
    usePlaybackStore.setState({
      trace: null,
      currentStep: 0,
      isPlaying: false,
    });
  });

  it('renders graceful empty state when no trace is loaded', async () => {
    const text = await renderPanelText();
    expect(text).toContain('Complexity Analysis');
    expect(text).toContain('No active algorithm trace');
  });

  it('renders graceful fallback when trace omits complexity metadata', async () => {
    usePlaybackStore.getState().setTrace(baseTrace);
    const text = await renderPanelText();
    expect(text).toContain('Complexity Analysis');
    expect(text).toContain('test-algo');
    expect(text).toContain('Complexity metadata is not available for this trace');
  });

  it('renders best, average, worst time, space complexity, and optional notes', async () => {
    usePlaybackStore.getState().setTrace({
      ...baseTrace,
      complexity: {
        time: {
          best: 'O(1)',
          average: 'O(log n)',
          worst: 'O(n)',
        },
        space: 'O(h)',
        notes: 'Height h depends on tree balance.',
      },
    });

    const text = await renderPanelText();
    expect(text).toContain('Best Time');
    expect(text).toContain('O(1)');
    expect(text).toContain('Average Time');
    expect(text).toContain('O(log n)');
    expect(text).toContain('Worst Time');
    expect(text).toContain('O(n)');
    expect(text).toContain('Space (Auxiliary)');
    expect(text).toContain('O(h)');
    expect(text).toContain('Notes:');
    expect(text).toContain('Height h depends on tree balance.');
  });

  it('omits notes block when notes are not provided', async () => {
    usePlaybackStore.getState().setTrace({
      ...baseTrace,
      complexity: {
        time: {
          best: 'O(n)',
          average: 'O(n)',
          worst: 'O(n)',
        },
        space: 'O(1)',
      },
    });

    const text = await renderPanelText();
    expect(text).toContain('O(n)');
    expect(text).toContain('O(1)');
    expect(text).not.toContain('Notes:');
  });
});
