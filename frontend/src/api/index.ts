export {
  fetchTraces,
  fetchTraceById,
  generateCustomLinearSearchTrace,
  type TraceMetadata,
  type TracesResponse,
  type TraceResponse,
  type ApiErrorResponse,
  type CustomLinearSearchInput,
} from './traces';

export { useTraces, type UseTracesResult } from './useTraces';
export { useTrace, type UseTraceResult } from './useTrace';

export { ApiHttpError, authorizedJsonRequest } from './httpClient';
export {
  fetchMyProfile,
  updateMyDisplayName,
  type UserRole,
  type UserProfile,
  type MeResponse,
  type UpdateProfileResponse,
} from './profile';
export {
  fetchUserProgress,
  saveProblemProgress,
  type ProgressStatus,
  type ProgressProblemSummary,
  type UserProgressRow,
  type UserProgressWithProblem,
  type SaveProgressInput,
} from './progress';
export {
  fetchGeneratorStatus,
  generateVisualizerFromCode,
  type CodeLanguage,
  type LlmProvider,
  type GeneratorStatusResponse,
  type GenerateVisualizerRequest,
  type GenerateVisualizerResponse,
} from './generator';
export {
  matchSharedVisualizerId,
  buildEmbedSnippet,
  saveVisualizer,
  fetchMyVisualizers,
  deleteSavedVisualizer,
  fetchPublicVisualizer,
  type SavedVisualizerSummary,
  type SaveVisualizerInput,
  type SaveVisualizerResponse,
  type PublicVisualizerRecord,
} from './visualizers';
export {
  fetchCatalog,
  fetchCatalogTopic,
  generateCatalogVisualizer,
  fetchPracticeProblems,
  fetchPracticeSummary,
  type CatalogDifficulty,
  type CatalogCategory,
  type CatalogTopic,
  type CatalogPracticeQuestion,
  type CatalogResponse,
  type PracticeSummaryResponse,
  type CatalogQueryFilters,
} from './catalog';
export {
  fetchProjects,
  createProject,
  updateProject,
  deleteProject,
  fetchExecutionRuns,
  createExecutionRun,
  deleteExecutionRun,
  type ProjectRecord,
  type ExecutionRunRecord,
  type SaveProjectInput,
  type SaveExecutionRunInput,
} from './projects';
export {
  analyzeCodeSnippet,
  sendCoDeveloperMessage,
  type CodeAnalysis,
  type ConfirmedError,
  type SuspectedIssue,
  type SupportedCodeLanguage,
  type AssistantStepContext,
  type AssistantChatMessage,
  type AssistantChatResponse,
} from './assistant';
