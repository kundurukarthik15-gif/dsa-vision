import type {
  ProgressProblemSummary,
  ProgressStatus,
  TraceMetadata,
  UserProgressRow,
  UserProgressWithProblem,
} from '../api';
import { normalizeProblemSlug } from '../hooks/useProgressSync';

const TOPIC_BY_SLUG: Record<string, string> = {
  'array-linear-search': 'Arrays',
  'binary-search': 'Searching',
  'bubble-sort': 'Sorting',
  'linked-list-traversal': 'Linked Lists',
  'bst-insertion': 'Trees',
  'graph-bfs': 'Graphs',
};

const TOPIC_DISPLAY_ORDER = [
  'Arrays',
  'Searching',
  'Sorting',
  'Linked Lists',
  'Trees',
  'Graphs',
];

const DB_CATEGORY_LABELS: Record<string, string> = {
  dsa: 'DSA',
  python: 'Python',
  java: 'Java',
  backend: 'Backend',
};

export interface DashboardAlgorithmItem {
  slug: string;
  title: string;
  topicCategory: string;
  dbCategory: string;
  dbCategoryLabel: string;
  status: ProgressStatus;
  lastStepIndex: number;
  completedAt: string | null;
  updatedAt: string | null;
}

export interface DashboardCategoryProgress {
  category: string;
  dbCategories: string[];
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  completionPercentage: number;
  algorithms: DashboardAlgorithmItem[];
}

export interface DashboardOverview {
  totalAlgorithms: number;
  completedAlgorithms: number;
  inProgressAlgorithms: number;
  notStartedAlgorithms: number;
  completionPercentage: number;
}

export interface DashboardData {
  overview: DashboardOverview;
  categories: DashboardCategoryProgress[];
  databaseCategories: string[];
  recentlyPracticed: DashboardAlgorithmItem[];
  algorithms: DashboardAlgorithmItem[];
}

export function formatDbCategory(category: string | null | undefined): string {
  const normalized = (category ?? '').trim().toLowerCase();
  if (!normalized) {
    return 'DSA';
  }
  return DB_CATEGORY_LABELS[normalized] ?? normalized.toUpperCase();
}

export function resolveTopicCategory(slug: string, dbCategory?: string | null): string {
  const canonicalSlug = normalizeProblemSlug(slug);
  const mappedTopic = TOPIC_BY_SLUG[canonicalSlug];
  if (mappedTopic) {
    return mappedTopic;
  }

  const normalizedDb = (dbCategory ?? '').trim().toLowerCase();
  if (normalizedDb && normalizedDb !== 'dsa') {
    return formatDbCategory(normalizedDb);
  }
  return 'DSA';
}

export function formatUpdatedAt(isoTimestamp: string | null): string {
  if (!isoTimestamp) {
    return 'Not practiced yet';
  }
  const timestamp = Date.parse(isoTimestamp);
  if (Number.isNaN(timestamp)) {
    return 'Recently updated';
  }

  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ');
  }
}

function isProgressWithProblem(row: UserProgressRow): row is UserProgressWithProblem {
  return (
    'problem' in row &&
    Boolean((row as UserProgressWithProblem).problem) &&
    typeof (row as UserProgressWithProblem).problem.slug === 'string'
  );
}

/**
 * Aggregates overview metrics, actual category-wise progress, and recently practiced items
 * solely from real catalogue records and authenticated user progress rows.
 */
export function buildDashboardData(params: {
  algorithms: TraceMetadata[];
  publishedProblems?: ProgressProblemSummary[];
  progressBySlug: Record<string, UserProgressRow>;
}): DashboardData {
  const { algorithms, publishedProblems = [], progressBySlug } = params;

  const traceBySlug = new Map<string, TraceMetadata>();
  for (const entry of algorithms) {
    const slug = normalizeProblemSlug(entry.id);
    if (!traceBySlug.has(slug)) {
      traceBySlug.set(slug, { ...entry, id: slug });
    }
  }

  const problemBySlug = new Map<string, ProgressProblemSummary>();
  for (const problem of publishedProblems) {
    const slug = normalizeProblemSlug(problem.slug);
    if (!problemBySlug.has(slug)) {
      problemBySlug.set(slug, { ...problem, slug });
    }
  }

  const progressEntriesBySlug = new Map<string, UserProgressRow>();
  for (const [rawSlug, row] of Object.entries(progressBySlug)) {
    const slug = normalizeProblemSlug(rawSlug);
    progressEntriesBySlug.set(slug, row);
    if (!problemBySlug.has(slug) && isProgressWithProblem(row)) {
      problemBySlug.set(slug, {
        id: row.problem.id,
        slug,
        title: row.problem.title,
        category: row.problem.category,
      });
    }
  }

  // Prefer actual database `public.problems` records when loaded; fall back to registered traces.
  const catalogueSlugs: string[] = [];
  const seenSlugs = new Set<string>();

  if (publishedProblems.length > 0) {
    for (const problem of publishedProblems) {
      const slug = normalizeProblemSlug(problem.slug);
      if (!seenSlugs.has(slug)) {
        seenSlugs.add(slug);
        catalogueSlugs.push(slug);
      }
    }
  } else {
    for (const slug of traceBySlug.keys()) {
      if (!seenSlugs.has(slug)) {
        seenSlugs.add(slug);
        catalogueSlugs.push(slug);
      }
    }
    for (const slug of problemBySlug.keys()) {
      if (!seenSlugs.has(slug)) {
        seenSlugs.add(slug);
        catalogueSlugs.push(slug);
      }
    }
  }

  const items: DashboardAlgorithmItem[] = catalogueSlugs.map((slug) => {
    const dbProblem = problemBySlug.get(slug);
    const traceMeta = traceBySlug.get(slug);
    const saved = progressEntriesBySlug.get(slug);

    const dbCategory = (dbProblem?.category ?? traceMeta?.group ?? 'dsa').toLowerCase();
    const title = traceMeta?.label ?? dbProblem?.title ?? slug;

    return {
      slug,
      title,
      topicCategory: resolveTopicCategory(slug, dbCategory),
      dbCategory,
      dbCategoryLabel: formatDbCategory(dbCategory),
      status: saved?.status ?? 'not_started',
      lastStepIndex: saved?.last_step_index ?? 0,
      completedAt: saved?.completed_at ?? null,
      updatedAt: saved?.updated_at ?? null,
    };
  });

  let completedAlgorithms = 0;
  let inProgressAlgorithms = 0;
  let notStartedAlgorithms = 0;

  const dbCategoriesSet = new Set<string>();
  const categoryMap = new Map<
    string,
    {
      dbCategories: Set<string>;
      completed: number;
      inProgress: number;
      notStarted: number;
      algorithms: DashboardAlgorithmItem[];
    }
  >();

  for (const item of items) {
    dbCategoriesSet.add(item.dbCategoryLabel);

    if (item.status === 'completed') {
      completedAlgorithms += 1;
    } else if (item.status === 'in_progress') {
      inProgressAlgorithms += 1;
    } else {
      notStartedAlgorithms += 1;
    }

    let bucket = categoryMap.get(item.topicCategory);
    if (!bucket) {
      bucket = {
        dbCategories: new Set<string>(),
        completed: 0,
        inProgress: 0,
        notStarted: 0,
        algorithms: [],
      };
      categoryMap.set(item.topicCategory, bucket);
    }

    bucket.dbCategories.add(item.dbCategoryLabel);
    if (item.status === 'completed') {
      bucket.completed += 1;
    } else if (item.status === 'in_progress') {
      bucket.inProgress += 1;
    } else {
      bucket.notStarted += 1;
    }
    bucket.algorithms.push(item);
  }

  const totalAlgorithms = items.length;
  const completionPercentage =
    totalAlgorithms > 0 ? Math.round((completedAlgorithms / totalAlgorithms) * 100) : 0;

  const categories: DashboardCategoryProgress[] = Array.from(categoryMap.entries())
    .sort(([a], [b]) => {
      const idxA = TOPIC_DISPLAY_ORDER.indexOf(a);
      const idxB = TOPIC_DISPLAY_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([category, bucket]) => {
      const total = bucket.algorithms.length;
      return {
        category,
        dbCategories: Array.from(bucket.dbCategories),
        total,
        completed: bucket.completed,
        inProgress: bucket.inProgress,
        notStarted: bucket.notStarted,
        completionPercentage: total > 0 ? Math.round((bucket.completed / total) * 100) : 0,
        algorithms: bucket.algorithms,
      };
    });

  const recentlyPracticed = items
    .filter((item) => item.status === 'in_progress' || item.status === 'completed')
    .sort((a, b) => {
      const timeA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const timeB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      if (timeB !== timeA) {
        return timeB - timeA;
      }
      return a.title.localeCompare(b.title);
    });

  return {
    overview: {
      totalAlgorithms,
      completedAlgorithms,
      inProgressAlgorithms,
      notStartedAlgorithms,
      completionPercentage,
    },
    categories,
    databaseCategories: Array.from(dbCategoriesSet),
    recentlyPracticed,
    algorithms: items,
  };
}
