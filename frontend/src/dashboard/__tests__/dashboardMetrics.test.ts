import { describe, it, expect } from 'vitest';
import {
  buildDashboardData,
  resolveTopicCategory,
} from '../dashboardMetrics.js';
import type {
  ProgressProblemSummary,
  ProgressStatus,
  TraceMetadata,
  UserProgressWithProblem,
} from '../../api/index.js';

const CANONICAL_TRACES: TraceMetadata[] = [
  { id: 'array-linear-search', label: 'Linear Search', group: 'dsa' },
  { id: 'bubble-sort', label: 'Bubble Sort', group: 'dsa' },
  { id: 'binary-search', label: 'Binary Search', group: 'dsa' },
  { id: 'linked-list-traversal', label: 'Linked List Traversal', group: 'dsa' },
  { id: 'bst-insertion', label: 'BST Insertion', group: 'dsa' },
  { id: 'graph-bfs', label: 'Graph BFS', group: 'dsa' },
];

const DB_PROBLEMS: ProgressProblemSummary[] = CANONICAL_TRACES.map((t) => ({
  id: `prob-${t.id}`,
  slug: t.id,
  title: t.label,
  category: 'dsa',
}));

function makeProgress(
  slug: string,
  status: ProgressStatus,
  lastStepIndex: number,
  updatedAt: string
): UserProgressWithProblem {
  return {
    id: `prog-${slug}`,
    user_id: 'user-1',
    problem_id: `prob-${slug}`,
    status,
    last_step_index: lastStepIndex,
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

describe('dashboardMetrics', () => {
  it('computes overview and categories for empty progress without inventing records', () => {
    const data = buildDashboardData({
      algorithms: CANONICAL_TRACES,
      publishedProblems: DB_PROBLEMS,
      progressBySlug: {},
    });

    expect(data.overview).toEqual({
      totalAlgorithms: 6,
      completedAlgorithms: 0,
      inProgressAlgorithms: 0,
      notStartedAlgorithms: 6,
      completionPercentage: 0,
    });
    expect(data.recentlyPracticed).toEqual([]);
    expect(data.databaseCategories).toEqual(['DSA']);
    expect(data.categories.map((c) => c.category)).toEqual([
      'Arrays',
      'Searching',
      'Sorting',
      'Linked Lists',
      'Trees',
      'Graphs',
    ]);
    for (const cat of data.categories) {
      expect(cat.total).toBe(1);
      expect(cat.notStarted).toBe(1);
      expect(cat.completed).toBe(0);
    }
  });

  it('aggregates mixed completed, in_progress, and not_started progress accurately', () => {
    const data = buildDashboardData({
      algorithms: CANONICAL_TRACES,
      publishedProblems: DB_PROBLEMS,
      progressBySlug: {
        'array-linear-search': makeProgress(
          'array-linear-search',
          'completed',
          6,
          '2026-12-10T08:00:00Z'
        ),
        'bubble-sort': makeProgress('bubble-sort', 'in_progress', 3, '2026-12-10T09:30:00Z'),
        'binary-search': makeProgress('binary-search', 'completed', 4, '2026-12-10T09:00:00Z'),
        'graph-bfs': makeProgress('graph-bfs', 'not_started', 0, '2026-12-10T09:45:00Z'),
      },
    });

    expect(data.overview).toEqual({
      totalAlgorithms: 6,
      completedAlgorithms: 2,
      inProgressAlgorithms: 1,
      notStartedAlgorithms: 3,
      completionPercentage: 33,
    });

    // Recently practiced excludes reset/not_started rows and orders newest first
    expect(data.recentlyPracticed.map((item) => item.slug)).toEqual([
      'bubble-sort',
      'binary-search',
      'array-linear-search',
    ]);
    expect(data.recentlyPracticed[0].lastStepIndex).toBe(3);

    const arraysCat = data.categories.find((c) => c.category === 'Arrays');
    const sortingCat = data.categories.find((c) => c.category === 'Sorting');
    expect(arraysCat?.completionPercentage).toBe(100);
    expect(sortingCat?.inProgress).toBe(1);
    expect(sortingCat?.completionPercentage).toBe(0);
  });

  it('includes only actual catalogue categories without fabricating missing ones', () => {
    const subsetProblems: ProgressProblemSummary[] = [
      { id: '1', slug: 'binary-search', title: 'Binary Search', category: 'dsa' },
      { id: '2', slug: 'python-decorators', title: 'Decorators', category: 'python' },
    ];

    const data = buildDashboardData({
      algorithms: [{ id: 'binary-search', label: 'Binary Search', group: 'dsa' }],
      publishedProblems: subsetProblems,
      progressBySlug: {
        'binary-search': makeProgress('binary-search', 'completed', 4, '2026-12-10T09:00:00Z'),
      },
    });

    expect(data.overview.totalAlgorithms).toBe(2);
    expect(data.overview.completedAlgorithms).toBe(1);
    expect(data.overview.completionPercentage).toBe(50);
    expect(data.categories.map((c) => c.category)).toEqual(['Searching', 'Python']);
    expect(data.databaseCategories).toEqual(['DSA', 'Python']);
  });

  it('falls back to trace metadata when publishedProblems is not provided and handles legacy slug alias', () => {
    const data = buildDashboardData({
      algorithms: CANONICAL_TRACES,
      progressBySlug: {
        'linear-search': makeProgress('linear-search', 'in_progress', 2, '2026-12-10T09:00:00Z'),
      },
    });

    expect(data.overview.totalAlgorithms).toBe(6);
    expect(data.overview.inProgressAlgorithms).toBe(1);
    expect(resolveTopicCategory('linear-search', 'dsa')).toBe('Arrays');
  });
});
