import type { CodeAnalysis, SupportedCodeLanguage } from '../api/assistant';
import type { VisualizerConfig } from '../lib/types/visualizer';

export const LOCAL_PROJECTS_KEY = 'dsa_vision_local_projects';
export const LOCAL_RUNS_KEY = 'dsa_vision_local_runs';
export const LOCAL_VISUALIZERS_KEY = 'dsa_vision_local_visualizers';
const MAX_LOCAL_ITEMS = 50;

export interface LocalProjectRecord {
  id: string;
  name: string;
  language: SupportedCodeLanguage;
  sourceCode: string;
  instructions: string | null;
  analysis: CodeAnalysis | null;
  config: VisualizerConfig | null;
  visualizerId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalExecutionRunRecord {
  id: string;
  projectId: string | null;
  title: string;
  algorithm: string;
  template: string;
  language: SupportedCodeLanguage;
  sourceCode: string;
  instructions: string | null;
  verificationSource: string | null;
  config: VisualizerConfig;
  analysis: CodeAnalysis | null;
  createdAt: string;
}

export interface LocalVisualizerRecord {
  id: string;
  title: string;
  algorithm: string;
  template: string;
  language: SupportedCodeLanguage;
  sourceCode: string;
  config: VisualizerConfig;
  createdAt: string;
}

export interface SaveLocalProjectInput {
  name: string;
  language: SupportedCodeLanguage;
  sourceCode: string;
  instructions?: string | null;
  analysis?: CodeAnalysis | null;
  config?: VisualizerConfig | null;
  visualizerId?: string | null;
}

export interface SaveLocalRunInput {
  projectId?: string | null;
  title: string;
  algorithm: string;
  template: string;
  language: SupportedCodeLanguage;
  sourceCode: string;
  instructions?: string | null;
  verificationSource?: string | null;
  config: VisualizerConfig;
  analysis?: CodeAnalysis | null;
}

export interface SaveLocalVisualizerInput {
  title: string;
  algorithm: string;
  template: string;
  language: SupportedCodeLanguage;
  sourceCode: string;
  config: VisualizerConfig;
}

const memoryFallbackStore = new Map<string, string>();

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const storage = (globalThis as { localStorage?: Storage }).localStorage;
      if (storage && typeof storage.getItem === 'function') {
        return storage;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function readRawList<T>(key: string): T[] {
  const storage = getStorage();
  try {
    const raw = storage ? storage.getItem(key) : memoryFallbackStore.get(key) ?? null;
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeRawList<T>(key: string, items: T[]): void {
  const capped = items.slice(0, MAX_LOCAL_ITEMS);
  const serialized = JSON.stringify(capped);
  const storage = getStorage();
  try {
    if (storage) {
      storage.setItem(key, serialized);
      return;
    }
  } catch {
    // Fall back to in-memory store if storage quota or security blocks localStorage.
  }
  memoryFallbackStore.set(key, serialized);
}

function createLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadLocalProjects(): LocalProjectRecord[] {
  return readRawList<LocalProjectRecord>(LOCAL_PROJECTS_KEY);
}

export function saveLocalProject(input: SaveLocalProjectInput): LocalProjectRecord {
  const now = new Date().toISOString();
  const next: LocalProjectRecord = {
    id: createLocalId('proj'),
    name: input.name.trim() || 'Untitled Project',
    language: input.language,
    sourceCode: input.sourceCode,
    instructions: input.instructions ?? null,
    analysis: input.analysis ?? null,
    config: input.config ?? null,
    visualizerId: input.visualizerId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  const existing = loadLocalProjects();
  writeRawList(LOCAL_PROJECTS_KEY, [next, ...existing]);
  return next;
}

export function updateLocalProject(
  id: string,
  patch: Partial<SaveLocalProjectInput>
): LocalProjectRecord | null {
  const existing = loadLocalProjects();
  const index = existing.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const current = existing[index];
  const updated: LocalProjectRecord = {
    ...current,
    name: patch.name !== undefined ? patch.name.trim() || current.name : current.name,
    language: patch.language ?? current.language,
    sourceCode: patch.sourceCode ?? current.sourceCode,
    instructions:
      patch.instructions !== undefined ? patch.instructions : current.instructions,
    analysis: patch.analysis !== undefined ? patch.analysis : current.analysis,
    config: patch.config !== undefined ? patch.config : current.config,
    visualizerId:
      patch.visualizerId !== undefined ? patch.visualizerId : current.visualizerId,
    updatedAt: new Date().toISOString(),
  };
  const nextList = [updated, ...existing.filter((item) => item.id !== id)];
  writeRawList(LOCAL_PROJECTS_KEY, nextList);
  return updated;
}

export function deleteLocalProject(id: string): LocalProjectRecord[] {
  const nextList = loadLocalProjects().filter((item) => item.id !== id);
  writeRawList(LOCAL_PROJECTS_KEY, nextList);
  return nextList;
}

export function loadLocalRuns(): LocalExecutionRunRecord[] {
  return readRawList<LocalExecutionRunRecord>(LOCAL_RUNS_KEY);
}

export function saveLocalRun(input: SaveLocalRunInput): LocalExecutionRunRecord {
  const next: LocalExecutionRunRecord = {
    id: createLocalId('run'),
    projectId: input.projectId ?? null,
    title: input.title.trim() || input.algorithm,
    algorithm: input.algorithm,
    template: input.template,
    language: input.language,
    sourceCode: input.sourceCode,
    instructions: input.instructions ?? null,
    verificationSource: input.verificationSource ?? null,
    config: input.config,
    analysis: input.analysis ?? null,
    createdAt: new Date().toISOString(),
  };
  const existing = loadLocalRuns();
  writeRawList(LOCAL_RUNS_KEY, [next, ...existing]);
  return next;
}

export function deleteLocalRun(id: string): LocalExecutionRunRecord[] {
  const nextList = loadLocalRuns().filter((item) => item.id !== id);
  writeRawList(LOCAL_RUNS_KEY, nextList);
  return nextList;
}

export function loadLocalVisualizers(): LocalVisualizerRecord[] {
  return readRawList<LocalVisualizerRecord>(LOCAL_VISUALIZERS_KEY);
}

export function saveLocalVisualizer(
  input: SaveLocalVisualizerInput
): LocalVisualizerRecord {
  const next: LocalVisualizerRecord = {
    id: createLocalId('viz'),
    title: input.title.trim() || input.algorithm,
    algorithm: input.algorithm,
    template: input.template,
    language: input.language,
    sourceCode: input.sourceCode,
    config: input.config,
    createdAt: new Date().toISOString(),
  };
  const existing = loadLocalVisualizers();
  writeRawList(LOCAL_VISUALIZERS_KEY, [next, ...existing]);
  return next;
}

export function deleteLocalVisualizer(id: string): LocalVisualizerRecord[] {
  const nextList = loadLocalVisualizers().filter((item) => item.id !== id);
  writeRawList(LOCAL_VISUALIZERS_KEY, nextList);
  return nextList;
}

export function resetLocalWorkspaceMemoryStore(): void {
  memoryFallbackStore.clear();
}
