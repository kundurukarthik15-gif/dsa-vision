import {
  AnalysisSchema,
  type CodeAnalysis,
  type SupportedCodeLanguage,
} from '@shared/analysisSchema.ts';
import { buildApiUrl } from './httpClient';

export type {
  CodeAnalysis,
  ConfirmedError,
  SuspectedIssue,
  SupportedCodeLanguage,
} from '@shared/analysisSchema.ts';

export interface AssistantStepContext {
  index: number;
  totalSteps: number;
  line: number;
  title: string;
  explanation: string;
  vars: Record<string, number | null>;
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantChatResponse {
  reply: string;
  mode: 'llm' | 'deterministic';
  referencedLines: number[];
}

export async function analyzeCodeSnippet(input: {
  code: string;
  language: SupportedCodeLanguage;
}): Promise<CodeAnalysis> {
  const response = await fetch(buildApiUrl('/api/analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const payload = (await response.json().catch(() => null)) as
    | { analysis?: unknown; message?: string; error?: string }
    | null;

  if (!response.ok) {
    throw new Error(
      payload?.message ??
        payload?.error ??
        `Analysis request failed with HTTP ${response.status}.`
    );
  }

  if (!payload || !payload.analysis) {
    throw new Error('Analysis response did not include analysis data.');
  }

  return AnalysisSchema.parse(payload.analysis);
}

export async function sendCoDeveloperMessage(input: {
  code: string;
  language: SupportedCodeLanguage;
  question: string;
  history?: AssistantChatMessage[];
  analysis?: CodeAnalysis;
  currentStep?: AssistantStepContext;
}): Promise<AssistantChatResponse> {
  const response = await fetch(buildApiUrl('/api/assistant/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const payload = (await response.json().catch(() => null)) as
    | (Partial<AssistantChatResponse> & { message?: string; error?: string })
    | null;

  if (!response.ok) {
    throw new Error(
      payload?.message ??
        payload?.error ??
        `Co-Developer request failed with HTTP ${response.status}.`
    );
  }

  if (!payload || typeof payload.reply !== 'string') {
    throw new Error('Co-Developer response did not include a reply.');
  }

  return {
    reply: payload.reply,
    mode: payload.mode === 'llm' ? 'llm' : 'deterministic',
    referencedLines: Array.isArray(payload.referencedLines)
      ? payload.referencedLines
      : [],
  };
}
