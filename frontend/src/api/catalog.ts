import { parseConfig, type TemplateType, type VisualizerConfig } from '../lib/types/visualizer';
import type { CodeLanguage } from './generator';
import { buildApiUrl } from './httpClient';

export type CatalogDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface CatalogPracticeQuestion {
  id: string;
  slug: string;
  topicSlug: string;
  title: string;
  category: string;
  categoryTitle: string;
  pattern: string;
  difficulty: CatalogDifficulty;
  timeComplexity: string;
  spaceComplexity: string;
  description: string;
  sampleInput: string;
  sampleOutput: string;
  leetcodeSlug?: string;
  hints: string[];
  starterCode: {
    python: string;
    javascript: string;
  };
}

export interface CatalogCategory {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
}

export interface CatalogTopic {
  slug: string;
  title: string;
  category: string;
  categoryTitle: string;
  pattern: string;
  difficulty: CatalogDifficulty;
  description: string;
  timeComplexity: string;
  spaceComplexity: string;
  template: TemplateType;
  stepsLabel: string;
  illustration: string;
  sampleCode: {
    python: string;
    javascript: string;
  };
  instructions?: string;
  defaultInput: string;
  hints: string[];
  practiceQuestions: CatalogPracticeQuestion[];
}

export interface CatalogResponse {
  categories: CatalogCategory[];
  topics: CatalogTopic[];
  totalTopics: number;
}

export interface PracticeSummaryResponse {
  totalProblems: number;
  byCategory: Array<{ category: string; title: string; count: number }>;
  byPattern: Array<{ pattern: string; count: number }>;
  byDifficulty: Record<CatalogDifficulty, number>;
}

export interface CatalogQueryFilters {
  category?: string;
  pattern?: string;
  search?: string;
  difficulty?: string;
}

function buildFilterQuery(filters: CatalogQueryFilters = {}): string {
  const params = new URLSearchParams();
  if (filters.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters.pattern && filters.pattern !== 'all') params.set('pattern', filters.pattern);
  if (filters.difficulty && filters.difficulty !== 'all') params.set('difficulty', filters.difficulty);
  if (filters.search && filters.search.trim() !== '') params.set('search', filters.search.trim());
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchCatalog(
  filters: CatalogQueryFilters = {}
): Promise<CatalogResponse> {
  const res = await fetch(buildApiUrl(`/api/catalog${buildFilterQuery(filters)}`));
  const payload = (await res.json().catch(() => null)) as CatalogResponse | null;
  if (!res.ok || !payload || !Array.isArray(payload.topics)) {
    throw new Error(`Failed to fetch catalog (HTTP ${res.status}).`);
  }
  return payload;
}

export async function fetchCatalogTopic(slug: string): Promise<CatalogTopic> {
  const res = await fetch(buildApiUrl(`/api/catalog/${encodeURIComponent(slug)}`));
  const payload = (await res.json().catch(() => null)) as { topic?: CatalogTopic } | null;
  if (!res.ok || !payload?.topic) {
    throw new Error(`Catalog topic "${slug}" not found.`);
  }
  return payload.topic;
}

export async function generateCatalogVisualizer(
  slug: string,
  language: CodeLanguage = 'python'
): Promise<{ config: VisualizerConfig; mode: string }> {
  const res = await fetch(buildApiUrl(`/api/catalog/${encodeURIComponent(slug)}/generate`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language }),
  });
  const payload = (await res.json().catch(() => null)) as
    | { config?: unknown; mode?: string; message?: string }
    | null;
  if (!res.ok || !payload?.config) {
    throw new Error(payload?.message ?? `Catalog generation failed (HTTP ${res.status}).`);
  }
  return {
    config: parseConfig(payload.config),
    mode: payload.mode ?? 'fallback',
  };
}

export async function fetchPracticeProblems(
  filters: CatalogQueryFilters = {}
): Promise<CatalogPracticeQuestion[]> {
  const res = await fetch(
    buildApiUrl(`/api/practice/problems${buildFilterQuery(filters)}`)
  );
  const payload = (await res.json().catch(() => null)) as
    | { problems?: CatalogPracticeQuestion[] }
    | null;
  if (!res.ok || !Array.isArray(payload?.problems)) {
    throw new Error(`Failed to fetch practice problems (HTTP ${res.status}).`);
  }
  return payload.problems;
}

export async function fetchPracticeSummary(): Promise<PracticeSummaryResponse> {
  const res = await fetch(buildApiUrl('/api/practice/summary'));
  const payload = (await res.json().catch(() => null)) as PracticeSummaryResponse | null;
  if (!res.ok || typeof payload?.totalProblems !== 'number') {
    throw new Error(`Failed to fetch practice summary (HTTP ${res.status}).`);
  }
  return payload;
}
