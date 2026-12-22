import { z } from 'zod';

export const TemplateTypeSchema = z.enum([
  'array-scan',
  'sort',
  'search',
  'two-pointer',
  'recursion',
  'recursion-tree',
  'dp-table',
  'grid',
  'linked-list',
  'graph',
  'tree',
  'generic',
]);

export const VerificationSourceSchema = z.enum([
  'deterministic',
  'execution',
  'llm-validated',
  'llm-repaired',
]);

export const VerificationSchema = z.object({
  source: VerificationSourceSchema,
  verified: z.boolean(),
  note: z.string().max(120).optional(),
});

export const ColorSchema = z.enum(['amber', 'sky', 'emerald', 'rose', 'indigo', 'slate']);
export const WatchRoleSchema = z.enum(['current', 'running', 'best', 'index', 'custom']);
export const EventTypeSchema = z.enum([
  'init', 'loop', 'reset', 'add', 'new-max', 'compare',
  'check-true', 'check-false', 'done', 'swap',
]);

export const CodeLineSchema = z.object({
  line: z.number().int().positive(),
  indent: z.number().int().min(0).max(10),
  html: z.string().max(500),
});

export const WatchVarSchema = z.object({
  name: z.string().min(1).max(30),
  sublabel: z.string().max(30),
  color: ColorSchema,
  role: WatchRoleSchema,
});

export const BadgeSchema = z.object({
  text: z.string().max(60),
  color: ColorSchema,
});

export const PointerSchema = z.object({
  name: z.string().min(1).max(20),
  index: z.number().int(),
  color: ColorSchema,
});

export const HighlightKindSchema = z.enum([
  'default',
  'compare',
  'swap',
  'sorted',
  'current',
  'found',
  'insert',
  'delete',
  'visited',
  'frontier',
  'path',
]);

export const GridHighlightSchema = z.enum([
  'current',
  'conflict',
  'placed',
  'safe',
  'found',
  'dim',
  'compare',
  'prev',
  'dependency',
  'result',
]);

export const GridStateSchema = z.object({
  rows: z.number().int().positive().max(20),
  cols: z.number().int().positive().max(20),
  cells: z.array(z.array(z.string().nullable())).max(20),
  hl: z.record(z.string(), GridHighlightSchema).optional(),
  label: z.string().max(80).optional(),
  rowHeaders: z.array(z.string().max(40)).max(20).optional(),
  colHeaders: z.array(z.string().max(40)).max(20).optional(),
});

export const LinkedListNodeSchema = z.object({
  id: z.string().min(1).max(40),
  value: z.union([z.string().max(40), z.number()]),
  nextId: z.string().max(40).nullable().optional(),
  hl: HighlightKindSchema.optional(),
});

export const LinkedListPointerSchema = z.object({
  name: z.string().min(1).max(20),
  nodeId: z.string().max(40).nullable(),
  color: ColorSchema.optional(),
});

export const LinkedListStateSchema = z.object({
  nodes: z.array(LinkedListNodeSchema).max(30),
  headId: z.string().max(40).nullable().optional(),
  pointers: z.array(LinkedListPointerSchema).max(8).optional(),
});

export const TreeNodeStateSchema = z.object({
  id: z.string().min(1).max(40),
  value: z.union([z.string().max(40), z.number()]),
  leftId: z.string().max(40).nullable().optional(),
  rightId: z.string().max(40).nullable().optional(),
  hl: HighlightKindSchema.optional(),
});

export const TreeStateSchema = z.object({
  nodes: z.array(TreeNodeStateSchema).max(63),
  currentId: z.string().max(40).nullable().optional(),
  rootId: z.string().max(40).nullable().optional(),
  traversalOrder: z.array(z.union([z.string().max(40), z.number()])).max(63).optional(),
});

export const GraphNodeStateSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(40),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
  hl: HighlightKindSchema.optional(),
});

export const GraphEdgeStateSchema = z.object({
  from: z.string().min(1).max(40),
  to: z.string().min(1).max(40),
  weight: z.number().finite().optional(),
  hl: HighlightKindSchema.optional(),
  directed: z.boolean().optional(),
});

export const GraphStateSchema = z.object({
  nodes: z.array(GraphNodeStateSchema).max(30),
  edges: z.array(GraphEdgeStateSchema).max(90),
  visited: z.array(z.string().min(1).max(40)).max(30),
  frontier: z.array(z.string().min(1).max(40)).max(30),
  currentId: z.string().max(40).nullable().optional(),
  distances: z.record(z.string(), z.union([z.number().finite(), z.string().max(20)])).optional(),
});

export const RecursionTreeNodeSchema = z.object({
  id: z.string().min(1).max(40),
  parentId: z.string().max(40).nullable().optional(),
  label: z.string().min(1).max(60),
  status: z.enum(['active', 'returned', 'pruned']),
});

export const RecursionTreeStateSchema = z.object({
  nodes: z.array(RecursionTreeNodeSchema).max(80),
});

export const ChartPointSchema = z.object({
  total: z.number(),
  res: z.number(),
  wasReset: z.boolean().default(false),
  isNewMax: z.boolean().default(false),
});

export const StepSchema = z.object({
  line: z.number().int().positive(),
  title: z.string().max(80),
  explanation: z.string().max(600),
  badge: BadgeSchema.optional(),
  vars: z.record(z.string(), z.union([z.number(), z.null()])),
  varDeltas: z.record(z.string(), z.string().max(40)).optional(),
  currentIndex: z.number().int().nullable(),
  activeRange: z.tuple([z.number().int(), z.number().int()]).nullable(),
  bestRange: z.tuple([z.number().int(), z.number().int()]).nullable(),
  chartPoint: ChartPointSchema.optional(),
  eventType: EventTypeSchema,
  pointers: z.array(PointerSchema).max(6).optional(),
  discardedRanges: z.array(z.tuple([z.number().int(), z.number().int()])).max(20).optional(),
  swapPair: z.tuple([z.number().int(), z.number().int()]).optional(),
  sortedRange: z.tuple([z.number().int(), z.number().int()]).optional(),
  output: z.array(z.string().max(120)).max(20).optional(),
  stack: z.array(z.string().max(120)).max(25).optional(),
  hl: z.record(z.string(), HighlightKindSchema).optional(),
  array: z.array(z.number()).max(50).optional(),
  grid: GridStateSchema.nullable().optional(),
  linkedList: LinkedListStateSchema.nullable().optional(),
  treeState: TreeStateSchema.nullable().optional(),
  graphState: GraphStateSchema.nullable().optional(),
  recursionTree: RecursionTreeStateSchema.nullable().optional(),
});

export const PresetSchema = z.object({
  name: z.string().max(40),
  array: z.array(z.number()).max(50),
  steps: z.array(StepSchema).min(1).max(200).optional(),
});

export const ChartSeriesSchema = z.object({
  name: z.string().max(30),
  variable: z.string().max(30),
  color: z.string().max(30),
  dashed: z.boolean().optional(),
});

export const ChartSchema = z.object({
  enabled: z.boolean(),
  series: z.array(ChartSeriesSchema).max(5),
  xAxisLabel: z.string().max(30),
});

export const LabelsSchema = z.object({
  runningLabel: z.string().max(40),
  bestLabel: z.string().max(40),
  bestBadgeText: z.string().max(20),
});

export const VisualizerConfigSchema = z.object({
  meta: z.object({
    title: z.string().max(120),
    algorithm: z.string().max(80),
    functionName: z.string().max(60),
    language: z.enum(['python', 'javascript']),
    timeComplexity: z.string().max(30),
    spaceComplexity: z.string().max(30),
    template: TemplateTypeSchema,
    requestedInstructions: z.string().max(300).optional(),
    verification: VerificationSchema.optional(),
  }),
  code: z.array(CodeLineSchema).min(1).max(100),
  watchVars: z.array(WatchVarSchema).min(1).max(6),
  inputArray: z.array(z.number()).max(50).optional(),
  presets: z.array(PresetSchema).max(6).optional(),
  defaultPreset: z.number().int().min(0).optional(),
  chart: ChartSchema.optional(),
  labels: LabelsSchema.optional(),
  steps: z.array(StepSchema).min(1).max(300).optional(),
});

export type VisualizerConfig = z.infer<typeof VisualizerConfigSchema>;
export type Step = z.infer<typeof StepSchema>;
export type WatchVar = z.infer<typeof WatchVarSchema>;
export type CodeLine = z.infer<typeof CodeLineSchema>;
export type Preset = z.infer<typeof PresetSchema>;
export type TemplateType = z.infer<typeof TemplateTypeSchema>;
export type Color = z.infer<typeof ColorSchema>;
export type EventType = z.infer<typeof EventTypeSchema>;
export type ChartPoint = z.infer<typeof ChartPointSchema>;
export type Pointer = z.infer<typeof PointerSchema>;
export type HighlightKind = z.infer<typeof HighlightKindSchema>;
export type GridHighlight = z.infer<typeof GridHighlightSchema>;
export type GridState = z.infer<typeof GridStateSchema>;
export type LinkedListNode = z.infer<typeof LinkedListNodeSchema>;
export type LinkedListState = z.infer<typeof LinkedListStateSchema>;
export type TreeNodeState = z.infer<typeof TreeNodeStateSchema>;
export type TreeState = z.infer<typeof TreeStateSchema>;
export type GraphNodeState = z.infer<typeof GraphNodeStateSchema>;
export type GraphEdgeState = z.infer<typeof GraphEdgeStateSchema>;
export type GraphState = z.infer<typeof GraphStateSchema>;
export type RecursionTreeNode = z.infer<typeof RecursionTreeNodeSchema>;
export type RecursionTreeState = z.infer<typeof RecursionTreeStateSchema>;
export type VerificationSource = z.infer<typeof VerificationSourceSchema>;
export type Verification = z.infer<typeof VerificationSchema>;

export function parseConfig(raw: unknown): VisualizerConfig {
  return VisualizerConfigSchema.parse(raw);
}

export function getActivePreset(config: VisualizerConfig, presetIndex?: number) {
  const idx = presetIndex ?? config.defaultPreset ?? 0;
  const preset = config.presets?.[idx];
  return {
    array: preset?.array ?? config.inputArray ?? [],
    steps: preset?.steps ?? config.steps ?? [],
  };
}
