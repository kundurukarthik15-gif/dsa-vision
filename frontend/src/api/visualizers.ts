import { parseConfig, type VisualizerConfig } from '../lib/types/visualizer';
import type { CodeLanguage } from './generator';
import { ApiHttpError, authorizedJsonRequest, buildApiUrl } from './httpClient';

export interface SavedVisualizerSummary {
  id: string;
  title: string;
  algorithm: string;
  template: string;
  language: CodeLanguage;
  created_at: string;
}

export interface SaveVisualizerInput {
  code: string;
  language: CodeLanguage;
  config: VisualizerConfig;
  is_public?: boolean;
}

export interface SaveVisualizerResponse {
  id: string;
  url: string;
  embed: string;
  visualizer: SavedVisualizerSummary;
}

export interface MyVisualizersResponse {
  visualizers: SavedVisualizerSummary[];
}

export interface PublicVisualizerRecord {
  id: string;
  title: string;
  algorithm: string;
  template: string;
  language: CodeLanguage;
  config: VisualizerConfig;
  created_at: string;
}

export function matchSharedVisualizerId(pathname: string): string | null {
  const match = /^\/v\/([^/]+)\/?$/.exec(pathname.trim());
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function buildEmbedSnippet(id: string, origin?: string): string {
  const resolvedOrigin =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://<your-domain>');
  const normalizedOrigin = resolvedOrigin.replace(/\/+$/, '');
  return `<iframe src="${normalizedOrigin}/v/${id}" width="100%" height="720" style="border:1px solid #1f2937;border-radius:12px" title="DSA Vision Visualizer"></iframe>`;
}

export async function saveVisualizer(
  accessToken: string,
  input: SaveVisualizerInput
): Promise<SaveVisualizerResponse> {
  return authorizedJsonRequest<SaveVisualizerResponse>(
    '/api/visualizers',
    accessToken,
    {
      method: 'POST',
      body: input,
    }
  );
}

export async function fetchMyVisualizers(
  accessToken: string
): Promise<SavedVisualizerSummary[]> {
  const payload = await authorizedJsonRequest<MyVisualizersResponse>(
    '/api/visualizers/mine',
    accessToken
  );
  return payload.visualizers;
}

export async function deleteSavedVisualizer(
  accessToken: string,
  id: string
): Promise<void> {
  await authorizedJsonRequest<{ deleted: boolean; id: string }>(
    `/api/visualizers/${encodeURIComponent(id)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

export async function fetchPublicVisualizer(
  id: string
): Promise<PublicVisualizerRecord> {
  const response = await fetch(buildApiUrl(`/api/visualizers/${encodeURIComponent(id)}`));
  const payload = (await response.json().catch(() => null)) as
    | (Partial<PublicVisualizerRecord> & { message?: string; error?: string })
    | null;

  if (!response.ok) {
    throw new ApiHttpError(
      response.status,
      payload?.message ?? payload?.error ?? `HTTP ${response.status}`
    );
  }

  if (!payload || !payload.id || !payload.config) {
    throw new ApiHttpError(500, 'Shared visualizer payload is incomplete.');
  }

  return {
    id: payload.id,
    title: payload.title ?? 'Shared Visualizer',
    algorithm: payload.algorithm ?? 'algorithm',
    template: payload.template ?? 'array-scan',
    language: payload.language ?? 'python',
    config: parseConfig(payload.config),
    created_at: payload.created_at ?? '',
  };
}
