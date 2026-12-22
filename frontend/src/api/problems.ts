import { supabase } from '../lib/supabase';
import type { ProgressProblemSummary } from './progress';

/**
 * Fetches published problems from `public.problems` under the public
 * `problems_select_published` RLS policy (`is_published = true`).
 */
export async function fetchPublishedProblems(): Promise<ProgressProblemSummary[]> {
  if (typeof supabase?.from !== 'function') {
    return [];
  }

  const { data, error } = await supabase
    .from('problems')
    .select('id, slug, title, category')
    .eq('is_published', true)
    .order('title', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Failed to load published problems.');
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return data
    .filter(
      (row): row is ProgressProblemSummary =>
        Boolean(row) &&
        typeof row.id === 'string' &&
        typeof row.slug === 'string' &&
        typeof row.title === 'string' &&
        typeof row.category === 'string'
    )
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
    }));
}
