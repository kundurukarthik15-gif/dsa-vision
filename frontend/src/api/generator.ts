import { parseConfig, type VisualizerConfig } from '../lib/types/visualizer';
import { buildApiUrl } from './httpClient';

export type CodeLanguage = 'python' | 'javascript';
export type LlmProvider =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'grok'
  | 'groq'
  | 'deepseek'
  | 'fallback';

export interface GenerateVisualizerRequest {
  code: string;
  language: CodeLanguage;
  provider?: LlmProvider;
  instructions?: string;
}

export interface GenerateVisualizerResponse {
  config: VisualizerConfig;
}

export interface GeneratorStatusResponse {
  llmEnabled: boolean;
  provider: LlmProvider | null;
  availableProviders: LlmProvider[];
  fallbacks: string[];
}

export async function fetchGeneratorStatus(): Promise<GeneratorStatusResponse | null> {
  try {
    const response = await fetch(buildApiUrl('/api/generator/status'));
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => null)) as
      | Partial<GeneratorStatusResponse>
      | null;
    if (!payload || typeof payload.llmEnabled !== 'boolean') {
      return null;
    }
    return {
      llmEnabled: payload.llmEnabled,
      provider: payload.provider ?? null,
      availableProviders: Array.isArray(payload.availableProviders)
        ? payload.availableProviders
        : [],
      fallbacks: Array.isArray(payload.fallbacks) ? payload.fallbacks : [],
    };
  } catch {
    return null;
  }
}

export async function generateVisualizerFromCode(
  input: GenerateVisualizerRequest
): Promise<VisualizerConfig> {
  const response = await fetch(buildApiUrl('/api/generator/generate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const payload = (await response.json().catch(() => null)) as
    | { config?: unknown; message?: string; error?: string }
    | null;

  if (!response.ok) {
    throw new Error(
      payload?.message ??
        payload?.error ??
        `Generator request failed with HTTP ${response.status}.`
    );
  }

  if (!payload || !payload.config) {
    throw new Error('Generator response did not include a visualizer config.');
  }

  return parseConfig(payload.config);
}
