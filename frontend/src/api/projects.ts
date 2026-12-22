import type { VisualizerConfig } from '../lib/types/visualizer';
import type { CodeAnalysis, SupportedCodeLanguage } from './assistant';
import { authorizedJsonRequest } from './httpClient';

export interface ProjectRecord {
  id: string;
  title: string;
  language: SupportedCodeLanguage;
  code: string;
  instructions: string | null;
  latest_analysis: CodeAnalysis | null;
  latest_config: VisualizerConfig | null;
  visualizer_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExecutionRunRecord {
  id: string;
  project_id: string | null;
  title: string;
  algorithm: string;
  template: string;
  language: SupportedCodeLanguage;
  source_code: string;
  instructions: string | null;
  verification_source: string | null;
  config: VisualizerConfig;
  analysis: CodeAnalysis | null;
  created_at: string;
}

export interface SaveProjectInput {
  title: string;
  language: SupportedCodeLanguage;
  code: string;
  instructions?: string | null;
  latest_analysis?: CodeAnalysis | null;
  latest_config?: VisualizerConfig | null;
  visualizer_id?: string | null;
}

export interface SaveExecutionRunInput {
  project_id?: string | null;
  title: string;
  algorithm: string;
  template: string;
  language: SupportedCodeLanguage;
  source_code: string;
  instructions?: string | null;
  verification_source?: string | null;
  config: VisualizerConfig;
  analysis?: CodeAnalysis | null;
}

export async function fetchProjects(accessToken: string): Promise<ProjectRecord[]> {
  const payload = await authorizedJsonRequest<{ projects?: ProjectRecord[] }>(
    '/api/projects',
    accessToken
  );
  return Array.isArray(payload.projects) ? payload.projects : [];
}

export async function createProject(
  accessToken: string,
  input: SaveProjectInput
): Promise<ProjectRecord> {
  const payload = await authorizedJsonRequest<{ project: ProjectRecord }>(
    '/api/projects',
    accessToken,
    {
      method: 'POST',
      body: input,
    }
  );
  return payload.project;
}

export async function updateProject(
  accessToken: string,
  id: string,
  input: Partial<SaveProjectInput>
): Promise<ProjectRecord> {
  const payload = await authorizedJsonRequest<{ project: ProjectRecord }>(
    `/api/projects/${encodeURIComponent(id)}`,
    accessToken,
    {
      method: 'PATCH',
      body: input,
    }
  );
  return payload.project;
}

export async function deleteProject(
  accessToken: string,
  id: string
): Promise<void> {
  await authorizedJsonRequest<{ deleted: boolean; id: string }>(
    `/api/projects/${encodeURIComponent(id)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

export async function fetchExecutionRuns(
  accessToken: string,
  projectId?: string
): Promise<ExecutionRunRecord[]> {
  const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
  const payload = await authorizedJsonRequest<{ runs?: ExecutionRunRecord[] }>(
    `/api/execution-runs${qs}`,
    accessToken
  );
  return Array.isArray(payload.runs) ? payload.runs : [];
}

export async function createExecutionRun(
  accessToken: string,
  input: SaveExecutionRunInput
): Promise<ExecutionRunRecord> {
  const payload = await authorizedJsonRequest<{ run: ExecutionRunRecord }>(
    '/api/execution-runs',
    accessToken,
    {
      method: 'POST',
      body: input,
    }
  );
  return payload.run;
}

export async function deleteExecutionRun(
  accessToken: string,
  id: string
): Promise<void> {
  await authorizedJsonRequest<{ deleted: boolean; id: string }>(
    `/api/execution-runs/${encodeURIComponent(id)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
