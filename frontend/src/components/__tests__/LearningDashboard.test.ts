import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import LearningDashboard, { type LearningDashboardProps } from '../LearningDashboard.js';
import { setupDomGlobals } from '../../api/__tests__/testUtils.js';
import type { TraceMetadata, UserProgressWithProblem, ProgressStatus } from '../../api/index.js';

const TRACES: TraceMetadata[] = [
  { id: 'array-linear-search', label: 'Linear Search', group: 'dsa' },
  { id: 'bubble-sort', label: 'Bubble Sort', group: 'dsa' },
  { id: 'binary-search', label: 'Binary Search', group: 'dsa' },
  { id: 'linked-list-traversal', label: 'Linked List Traversal', group: 'dsa' },
  { id: 'bst-insertion', label: 'BST Insertion', group: 'dsa' },
  { id: 'graph-bfs', label: 'Graph BFS', group: 'dsa' },
];

function makeRow(
  slug: string,
  status: ProgressStatus,
  step: number,
  updatedAt: string
): UserProgressWithProblem {
  return {
    id: `prog-${slug}`,
    user_id: 'user-1',
    problem_id: `prob-${slug}`,
    status,
    last_step_index: step,
    completed_at: status === 'completed' ? updatedAt : null,
    created_at: '2026-12-09T09:00:00Z',
    updated_at: updatedAt,
    problem: {
      id: `prob-${slug}`,
      slug,
      title: slug,
      category: 'dsa',
    },
  };
}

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
  const tag = String(node.tagName || '').toLowerCase();
  const joined = parts.join('');
  return tag ? `${joined} ` : joined;
}

function invokeReactClick(buttonNode: any): void {
  const propsKey = Object.keys(buttonNode).find((k) => k.startsWith('__reactProps$'));
  if (!propsKey || typeof buttonNode[propsKey]?.onClick !== 'function') {
    throw new Error('Button onClick handler not found on React node');
  }
  buttonNode[propsKey].onClick({ preventDefault: () => {} });
}

function findButtonsByText(node: any, needle: string): any[] {
  const matches: any[] = [];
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

function defaultProps(overrides: Partial<LearningDashboardProps> = {}): LearningDashboardProps {
  return {
    isAuthenticated: true,
    authLoading: false,
    needsEmailVerification: false,
    displayName: 'Alice Student',
    userEmail: 'alice@example.com',
    algorithms: TRACES,
    publishedProblems: TRACES.map((t) => ({
      id: `prob-${t.id}`,
      slug: t.id,
      title: t.label,
      category: t.group,
    })),
    progressBySlug: {},
    loading: false,
    error: null,
    onRetry: vi.fn(),
    onContinueLearning: vi.fn(),
    onOpenAuthModal: vi.fn(),
    onBackToVisualizer: vi.fn(),
    ...overrides,
  };
}

async function mountDashboard(props: LearningDashboardProps) {
  setupDomGlobals();
  const container = (globalThis as any).document.createElement('div');
  const root = createRoot(container);

  await act(async () => {
    root.render(React.createElement(LearningDashboard, props));
  });

  return {
    container,
    text: extractText(container),
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
    },
  };
}

describe('LearningDashboard Component', () => {
  it('renders guest sign-in prompt and hides personal progress when logged out', async () => {
    const onOpenAuthModal = vi.fn();
    const { container, text, unmount } = await mountDashboard(
      defaultProps({
        isAuthenticated: false,
        displayName: null,
        userEmail: null,
        // Even if stale progress were somehow passed, guest mode must not expose it
        progressBySlug: {
          'bubble-sort': makeRow('bubble-sort', 'in_progress', 4, '2026-12-10T09:00:00Z'),
        },
        onOpenAuthModal,
      })
    );

    expect(text).toContain('Guest Mode');
    expect(text).toContain('Sign in to view your Student Learning Dashboard');
    expect(text).toContain('6 published algorithms');
    expect(text).not.toContain('Recently Practiced');
    expect(text).not.toContain('Step 5');

    const signInBtn = findButtonsByText(container, 'Sign In')[0];
    expect(signInBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(signInBtn);
    });
    expect(onOpenAuthModal).toHaveBeenCalledWith('signin');

    await unmount();
  });

  it('renders empty progress state when authenticated user has not practiced any algorithms', async () => {
    const { text, unmount } = await mountDashboard(
      defaultProps({ progressBySlug: {} })
    );

    expect(text).toContain('Alice Student');
    expect(text).toContain('Total Algorithms');
    expect(text).toContain('0% Complete');
    expect(text).toContain('No practiced algorithms yet');
    expect(text).toContain('Start First Algorithm');
    expect(text).toContain('Arrays');
    expect(text).toContain('Searching');
    expect(text).toContain('Sorting');
    expect(text).toContain('Linked Lists');
    expect(text).toContain('Trees');
    expect(text).toContain('Graphs');

    await unmount();
  });

  it('renders completed and in-progress metrics, recently practiced list, and triggers Continue Learning', async () => {
    const onContinueLearning = vi.fn();
    const onOpenGenerator = vi.fn();
    const { container, text, unmount } = await mountDashboard(
      defaultProps({
        progressBySlug: {
          'array-linear-search': makeRow(
            'array-linear-search',
            'completed',
            5,
            '2026-12-10T08:00:00Z'
          ),
          'bubble-sort': makeRow('bubble-sort', 'in_progress', 2, '2026-12-10T09:30:00Z'),
        },
        onContinueLearning,
        onOpenGenerator,
      })
    );

    expect(text).toContain('17% Complete');
    expect(text).toContain('Saved Visualizers');
    expect(text).toContain('Recently Practiced');
    expect(text).toContain('Bubble Sort');
    expect(text).toContain('Step 3');
    expect(text).toContain('Linear Search');
    expect(text).toContain('Completed');

    const openGeneratorBtn = findButtonsByText(container, 'Open Generator')[0];
    expect(openGeneratorBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(openGeneratorBtn);
    });
    expect(onOpenGenerator).toHaveBeenCalledTimes(1);

    const continueBtns = findButtonsByText(container, 'Continue Learning');
    expect(continueBtns.length).toBeGreaterThan(0);

    await act(async () => {
      invokeReactClick(continueBtns[0]);
    });
    expect(onContinueLearning).toHaveBeenCalledWith('bubble-sort');

    await unmount();
  });

  it('renders loading and API error states with retry support', async () => {
    const loadingMount = await mountDashboard(defaultProps({ loading: true }));
    expect(loadingMount.text).toContain('Loading your learning progress...');
    await loadingMount.unmount();

    const onRetry = vi.fn();
    const errorMount = await mountDashboard(
      defaultProps({
        loading: false,
        error: 'Backend unavailable',
        onRetry,
      })
    );
    expect(errorMount.text).toContain('Unable to load learning progress:');
    expect(errorMount.text).toContain('Backend unavailable');

    const retryBtn = findButtonsByText(errorMount.container, 'Retry')[0];
    expect(retryBtn).toBeDefined();
    await act(async () => {
      invokeReactClick(retryBtn);
    });
    expect(onRetry).toHaveBeenCalledTimes(1);

    await errorMount.unmount();
  });
});
