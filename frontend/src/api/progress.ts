import { authorizedJsonRequest } from './httpClient';

export type ProgressStatus = 'not_started' | 'in_progress' | 'completed';

export interface ProgressProblemSummary {
  id: string;
  slug: string;
  title: string;
  category: string;
}

export interface UserProgressRow {
  id: string;
  user_id: string;
  problem_id: string;
  status: ProgressStatus;
  last_step_index: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProgressWithProblem extends UserProgressRow {
  problem: ProgressProblemSummary;
}

export interface ProgressListResponse {
  progress: UserProgressWithProblem[];
}

export interface SaveProgressInput {
  status: ProgressStatus;
  last_step_index: number;
  reset?: boolean;
}

export interface SaveProgressResponse {
  progress: UserProgressRow;
}

export async function fetchUserProgress(
  accessToken: string,
  signal?: AbortSignal
): Promise<UserProgressWithProblem[]> {
  const response = await authorizedJsonRequest<ProgressListResponse>(
    '/api/progress',
    accessToken,
    {
      method: 'GET',
      signal,
    }
  );
  return response.progress;
}

export async function saveProblemProgress(
  accessToken: string,
  slug: string,
  input: SaveProgressInput,
  signal?: AbortSignal
): Promise<UserProgressRow> {
  const trimmedSlug = slug.trim();
  if (!trimmedSlug) {
    throw new Error('Problem slug is required.');
  }

  const response = await authorizedJsonRequest<SaveProgressResponse>(
    `/api/progress/${encodeURIComponent(trimmedSlug)}`,
    accessToken,
    {
      method: 'PUT',
      body: {
        status: input.status,
        last_step_index: input.last_step_index,
        ...(input.reset !== undefined ? { reset: input.reset } : {}),
      },
      signal,
    }
  );
  return response.progress;
}
