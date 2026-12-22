// Canonical VEP Schema & Validation Helpers
export * from './vep.js';

// Trace Generator Interfaces & Helpers
export * from './generators/types.js';

// Generator Implementations
export * from './generators/linearSearch.js';
export * from './generators/bubbleSort.js';
export * from './generators/binarySearch.js';
export * from './generators/bstInsertion.js';
export * from './generators/graphBfs.js';

// Algorithm Registry
export * from './generators/registry.js';

// Declarative Template Visualizer Config Schema
export {
  VisualizerConfigSchema,
  TemplateTypeSchema,
  HighlightKindSchema,
  GridHighlightSchema,
  GridStateSchema,
  LinkedListStateSchema,
  TreeStateSchema,
  GraphStateSchema,
  RecursionTreeStateSchema,
  parseConfig,
  getActivePreset,
  type VisualizerConfig,
  type Step,
  type TemplateType,
  type HighlightKind,
  type GridHighlight,
  type GridState,
  type LinkedListNode,
  type LinkedListState,
  type TreeNodeState,
  type TreeState,
  type GraphNodeState,
  type GraphEdgeState,
  type GraphState,
  type RecursionTreeNode,
  type RecursionTreeState,
  type Verification,
  type VerificationSource,
} from './visualizerConfig.js';

// Universal Trace Invariant Validator
export {
  validateTraceInvariants,
  assertValidTrace,
  type TraceValidationResult,
} from './traceValidator.js';

// Code Analysis & Co-Developer Schemas
export {
  AnalysisSchema,
  SupportedCodeLanguageSchema,
  ConfirmedErrorSchema,
  SuspectedIssueSchema,
  type CodeAnalysis,
  type ConfirmedError,
  type SuspectedIssue,
  type SupportedCodeLanguage,
} from './analysisSchema.js';
