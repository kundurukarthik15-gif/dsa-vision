import {
  VisualizerConfigSchema,
  type CodeLine,
  type Color,
  type GridHighlight,
  type GridState,
  type HighlightKind,
  type Pointer,
  type Step,
  type VerificationSource,
  type VisualizerConfig,
} from "../../../shared/visualizerConfig.js";
import { validateTraceInvariants } from "../../../shared/traceValidator.js";
import { traceCodeExecution } from "./executionTracer.js";
import {
  buildCoinChangeConfig,
  buildDpTableConfig,
  buildGraphConfig,
  buildHeapConfig,
  buildLinkedListConfig,
  buildLisConfig,
  buildMergeSortConfig,
  buildQuickSortConfig,
  buildRecursionTreeConfig,
  buildStackQueueConfig,
  buildTopologicalSortConfig,
  buildTreeConfig,
  type BuilderContext,
} from "./templateBuilders.js";

export const TRACE_PROMPT = `You generate a VisualizerConfig JSON for an algorithm visualizer.
Return ONLY valid JSON (no markdown). Choose the best meta.template:
"array-scan" | "sort" | "search" | "two-pointer" | "recursion" | "recursion-tree" | "dp-table" | "grid" | "linked-list" | "graph" | "tree" | "generic".
Schema fields:
meta: { title, algorithm, functionName, language, timeComplexity, spaceComplexity, template }
code: [{ line, indent, html }]
watchVars: [{ name, sublabel, color: "amber"|"sky"|"emerald"|"rose"|"indigo"|"slate", role: "current"|"running"|"best"|"index"|"custom" }]
inputArray: number[]
chart?: { enabled: boolean, series: [{ name, variable, color, dashed? }], xAxisLabel: string }
labels?: { runningLabel, bestLabel, bestBadgeText }
steps: [{ line, title, explanation, badge?: { text, color }, vars: { <watchVar>: number|null }, varDeltas?: { <name>: string }, currentIndex: number|null, activeRange: [number,number]|null, bestRange: [number,number]|null, pointers?: [{ name, index, color }], discardedRanges?: [[number,number]], swapPair?: [number,number], sortedRange?: [number,number], output?: string[], stack?: string[], grid?: { rows: number, cols: number, cells: (string|null)[][], hl?: { "r,c": "current"|"conflict"|"placed"|"safe"|"found"|"dim"|"compare"|"prev"|"dependency"|"result" }, label?: string, rowHeaders?: string[], colHeaders?: string[] }, linkedList?: { headId?: string|null, nodes: [{ id: string, value: string|number, nextId?: string|null, hl?: HighlightKind }], pointers?: [{ name: string, nodeId: string|null, color?: Color }] }, treeState?: { rootId?: string|null, currentId?: string|null, traversalOrder?: (string|number)[], nodes: [{ id: string, value: string|number, leftId?: string|null, rightId?: string|null, hl?: HighlightKind }] }, graphState?: { currentId?: string|null, nodes: [{ id: string, label: string, x?: number, y?: number, hl?: HighlightKind }], edges: [{ from: string, to: string, weight?: number, hl?: HighlightKind, directed?: boolean }], visited: string[], frontier: string[], distances?: Record<string, number|string> }, recursionTree?: { nodes: [{ id: string, parentId?: string|null, label: string, status: "active"|"returned"|"pruned" }] }, hl?: { "<index>": HighlightKind }, array?: number[], chartPoint?: { total, res, wasReset, isNewMax }, eventType: "init"|"loop"|"reset"|"add"|"new-max"|"compare"|"check-true"|"check-false"|"swap"|"done" }]
Guidelines:
- For sort: set template="sort", emit swapPair, sortedRange, hl, and array snapshot on swaps.
- For binary/linear search: set template="search", emit pointers (lo, mid, hi) and discardedRanges.
- For two-pointer/sliding-window: set template="two-pointer", emit pointers (left, right) and activeRange.
- For array-scan: set template="array-scan", emit activeRange, bestRange, and chartPoint.
- For linked-list (reverse, cycle, traversal, insert, delete): set template="linked-list", inputArray: [], omit chart, populate step.linkedList on every step.
- For trees / BST (insert, search, inorder/preorder/postorder/level-order): set template="tree", inputArray: [], omit chart, populate step.treeState on every step.
- For graphs (BFS, DFS, Dijkstra, topological sort): set template="graph", inputArray: [], omit chart, populate step.graphState on every step.
- For recursion trees (Fibonacci, merge sort, subsets): set template="recursion-tree", inputArray: [], omit chart, populate both step.stack and step.recursionTree.
- For DP tables (Knapsack, LCS, tabulation): set template="dp-table", inputArray: [], omit chart, populate step.grid with cells, rowHeaders, colHeaders, and hl ("current"|"prev"|"dependency"|"result").
- For 2D grids/chessboards (e.g. N-Queens): set template="grid", inputArray: [], omit chart, populate step.grid (and stack if backtracking).
- For non-grid recursion without tree: set template="recursion", inputArray: [], omit chart, populate stack.
- For code[]: strip all leading spaces from html and set indent to logical nesting level (0..5). Empty lines must have indent: 0 and html: "".
Generate 12-60 steps. Line numbers must match the pasted code. Use <code> tags in explanations.`;

export type SupportedLanguage = "python" | "javascript";
export type LlmProvider =
  | "gemini"
  | "openai"
  | "anthropic"
  | "grok"
  | "groq"
  | "deepseek";

export const LLM_PROVIDERS: readonly LlmProvider[] = [
  "gemini",
  "openai",
  "anthropic",
  "grok",
  "groq",
  "deepseek",
] as const;

export class GeneratorValidationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "GeneratorValidationError";
    this.statusCode = statusCode;
  }
}

export class TraceInvariantError extends GeneratorValidationError {
  errors: string[];

  constructor(message: string, errors: string[] = []) {
    super(message, 422);
    this.name = "TraceInvariantError";
    this.errors = errors;
  }
}

export class ProviderTransientError extends GeneratorValidationError {
  constructor(message: string) {
    super(message, 503);
    this.name = "ProviderTransientError";
  }
}

export const TRACE_REPAIR_PROMPT = `The previous VisualizerConfig JSON failed mathematical or structural trace invariant validation.
Fix ALL reported invariant errors carefully (exact variable values, bounds, array states, swaps, pointer order, grid dimensions, conflict-free N-Queens boards, and counts) while preserving the exact VisualizerConfig schema.
Return ONLY the corrected valid JSON (no markdown fences).`;

export interface GenerateVisualizerInput {
  code: string;
  language: SupportedLanguage;
  provider?: LlmProvider | "fallback";
  instructions?: string;
}

function buildTraceSystemPrompt(instructions?: string): string {
  const trimmed = instructions?.trim();
  if (!trimmed) return TRACE_PROMPT;
  return `${TRACE_PROMPT}\n\nUSER VISUALIZATION PREFERENCES (follow if safe and compatible with schema):\n${trimmed.slice(0, 300)}`;
}

function attachRequestedInstructions(
  config: VisualizerConfig,
  instructions?: string
): VisualizerConfig {
  const trimmed = instructions?.trim();
  if (!trimmed) return config;
  return {
    ...config,
    meta: {
      ...config.meta,
      requestedInstructions: trimmed.slice(0, 300),
    },
  };
}

function withVerification(
  config: VisualizerConfig,
  source: VerificationSource,
  note?: string
): VisualizerConfig {
  return {
    ...config,
    meta: {
      ...config.meta,
      verification: {
        source,
        verified: true,
        ...(note ? { note: note.slice(0, 120) } : {}),
      },
    },
  };
}

export interface GeneratorDependencies {
  env?: NodeJS.ProcessEnv;
  fetchFn?: typeof fetch;
}

export interface GenerateVisualizerResult {
  config: VisualizerConfig;
  mode: "llm" | "fallback" | "execution";
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const ALLOWED_SPAN_CLASSES = new Set([
  "text-purple-400",
  "text-sky-400",
  "text-sky-300",
  "text-teal-300",
  "text-emerald-300",
  "text-amber-300",
  "text-slate-500",
  "text-slate-300",
  "text-indigo-300",
  "text-rose-300",
]);

function sanitizeInlineHtml(
  input: string,
  allowedTags: ReadonlySet<string>
): string {
  const withoutDangerous = input
    .replace(/<(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(script|style|iframe|object|embed)[^>]*>/gi, "");

  return withoutDangerous.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, tagRaw: string, attrsRaw: string) => {
    const tag = tagRaw.toLowerCase();
    if (!allowedTags.has(tag)) {
      return escapeHtml(full);
    }
    if (full.startsWith("</")) {
      return `</${tag}>`;
    }
    if (tag === "span") {
      const classMatch = attrsRaw.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const rawClasses = (classMatch?.[1] ?? classMatch?.[2] ?? "")
        .split(/\s+/)
        .filter((cls) => ALLOWED_SPAN_CLASSES.has(cls));
      return rawClasses.length > 0 ? `<span class="${rawClasses.join(" ")}">` : "<span>";
    }
    return `<${tag}>`;
  });
}

function sanitizeConfigHtml(config: VisualizerConfig): VisualizerConfig {
  return {
    ...config,
    code: config.code.map((line) => ({
      ...line,
      html: sanitizeInlineHtml(line.html, new Set(["span", "code"])),
    })),
    steps: config.steps?.map((step) => ({
      ...step,
      explanation: sanitizeInlineHtml(
        step.explanation,
        new Set(["code", "strong", "b", "em", "span"])
      ),
    })),
    presets: config.presets?.map((preset) => ({
      ...preset,
      steps: preset.steps?.map((step) => ({
        ...step,
        explanation: sanitizeInlineHtml(
          step.explanation,
          new Set(["code", "strong", "b", "em", "span"])
        ),
      })),
    })),
  };
}

const PYTHON_KEYWORDS = new Set([
  "def",
  "return",
  "if",
  "else",
  "elif",
  "for",
  "while",
  "break",
  "continue",
  "nonlocal",
  "global",
  "in",
  "and",
  "or",
  "not",
  "True",
  "False",
  "None",
  "class",
  "self",
  "max",
  "min",
  "len",
  "range",
  "set",
  "int",
  "float",
  "List",
]);

const JS_KEYWORDS = new Set([
  "function",
  "const",
  "let",
  "var",
  "return",
  "if",
  "else",
  "for",
  "while",
  "of",
  "in",
  "true",
  "false",
  "null",
  "undefined",
  "Math",
  "max",
  "min",
  "length",
  "Infinity",
]);

function highlightLineTokens(trimmed: string, language: SupportedLanguage): string {
  if (trimmed === "") {
    return " ";
  }

  const commentMarker = language === "python" ? "#" : "//";
  const commentIdx = trimmed.indexOf(commentMarker);
  const codePart = commentIdx >= 0 ? trimmed.slice(0, commentIdx) : trimmed;
  const commentPart = commentIdx >= 0 ? trimmed.slice(commentIdx) : "";
  const keywords = language === "python" ? PYTHON_KEYWORDS : JS_KEYWORDS;

  const tokenRegex = /([A-Za-z_]\w*|-?\d+(?:\.\d+)?)/g;
  let result = "";
  let lastIndex = 0;

  for (const match of codePart.matchAll(tokenRegex)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      result += escapeHtml(codePart.slice(lastIndex, start));
    }
    if (keywords.has(token)) {
      const colorClass =
        token === "def" ||
          token === "function" ||
          token === "return" ||
          token === "if" ||
          token === "else" ||
          token === "elif" ||
          token === "for" ||
          token === "while" ||
          token === "const" ||
          token === "let" ||
          token === "var"
          ? "text-purple-400"
          : "text-sky-400";
      result += `<span class="${colorClass}">${escapeHtml(token)}</span>`;
    } else if (/^-?\d/.test(token)) {
      result += `<span class="text-amber-300">${escapeHtml(token)}</span>`;
    } else {
      result += escapeHtml(token);
    }
    lastIndex = start + token.length;
  }

  if (lastIndex < codePart.length) {
    result += escapeHtml(codePart.slice(lastIndex));
  }

  if (commentPart !== "") {
    result += `<span class="text-slate-500">${escapeHtml(commentPart)}</span>`;
  }

  return result;
}

export function formatCodeLines(
  rawCode: string,
  language: SupportedLanguage
): CodeLine[] {
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n");
  while (rawLines.length > 0 && rawLines[rawLines.length - 1]?.trim() === "") {
    rawLines.pop();
  }

  const normalized = rawLines.map((line) => line.replace(/\t/g, "    "));
  const nonEmptyIndents = normalized
    .filter((line) => line.trim() !== "")
    .map((line) => line.match(/^ */)?.[0].length ?? 0);
  const minLineIndent = nonEmptyIndents.length > 0 ? Math.min(...nonEmptyIndents) : 0;
  const shiftedIndents = nonEmptyIndents.map((n) => Math.max(0, n - minLineIndent));
  const nonZeroIndents = shiftedIndents.filter((n) => n > 0);
  const indentUnit = nonZeroIndents.length > 0 ? Math.min(...nonZeroIndents) : 4;

  return normalized.slice(0, 100).map((line, index) => {
    const trimmed = line.trim();
    if (trimmed === "") {
      return {
        line: index + 1,
        indent: 0,
        html: "",
      };
    }
    const spaces = Math.max(0, (line.match(/^ */)?.[0].length ?? 0) - minLineIndent);
    const indent = Math.min(5, Math.round(spaces / Math.max(1, indentUnit)));
    return {
      line: index + 1,
      indent,
      html: highlightLineTokens(trimmed, language),
    };
  });
}

function extractFunctionName(rawCode: string, language: SupportedLanguage): string {
  if (language === "python") {
    const match = rawCode.match(/def\s+([A-Za-z_]\w*)\s*\(/);
    if (match?.[1]) return match[1];
  } else {
    const fnMatch = rawCode.match(/function\s+([A-Za-z_]\w*)\s*\(/);
    if (fnMatch?.[1]) return fnMatch[1];
    const arrowMatch = rawCode.match(/(?:const|let|var)\s+([A-Za-z_]\w*)\s*=/);
    if (arrowMatch?.[1]) return arrowMatch[1];
  }
  return "solve";
}

function extractInlineArray(rawCode: string, fallback: number[]): number[] {
  const commentArrayMatch = rawCode.match(
    /(?:#|\/\/)\s*(?:input|nums|arr|array)\s*[:=]\s*\[([^\]]+)\]/i
  );
  if (commentArrayMatch?.[1]) {
    const parsed = commentArrayMatch[1]
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((num) => Number.isFinite(num));
    if (parsed.length >= 3 && parsed.length <= 20) {
      return parsed;
    }
  }
  return fallback;
}

function extractInlineTarget(rawCode: string, fallback: number): number {
  const match = rawCode.match(/(?:#|\/\/)\s*target\s*[:=]\s*(-?\d+)/i);
  if (match?.[1]) {
    const num = Number(match[1]);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

function findNonEmptyLineNear(lines: string[], targetLine: number): number {
  const clamped = Math.max(1, Math.min(lines.length, targetLine));
  if ((lines[clamped - 1] ?? "").trim() !== "") return clamped;
  for (let offset = 1; offset < lines.length; offset += 1) {
    const down = clamped + offset;
    if (down <= lines.length && (lines[down - 1] ?? "").trim() !== "") return down;
    const up = clamped - offset;
    if (up >= 1 && (lines[up - 1] ?? "").trim() !== "") return up;
  }
  return 1;
}

function findLineNumber(
  lines: string[],
  predicate: (line: string, index: number) => boolean,
  fallback: number
): number {
  const index = lines.findIndex((line, idx) => line.trim() !== "" && predicate(line, idx));
  return index >= 0 ? index + 1 : findNonEmptyLineNear(lines, fallback);
}

function findLastLineNumber(
  lines: string[],
  predicate: (line: string, index: number) => boolean,
  fallback: number
): number {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const ln = lines[i] ?? "";
    if (ln.trim() !== "" && predicate(ln, i)) {
      return i + 1;
    }
  }
  return findNonEmptyLineNear(lines, fallback);
}

type PatternKind =
  | "n-queens"
  | "linked-list"
  | "heap"
  | "tree"
  | "topological-sort"
  | "graph"
  | "coin-change"
  | "lis-dp"
  | "dp-table"
  | "stack-queue"
  | "merge-sort"
  | "quick-sort"
  | "selection-sort"
  | "insertion-sort"
  | "bubble-sort"
  | "binary-search"
  | "linear-search"
  | "palindrome"
  | "two-sum"
  | "two-sum-brute"
  | "sliding-window"
  | "kadane"
  | "min-element"
  | "max-element"
  | "running-sum"
  | "recursion-math"
  | "grid-traversal";

function detectPattern(code: string): PatternKind | null {
  const lower = code.toLowerCase();

  if (
    lower.includes("totalnqueens") ||
    lower.includes("solvenqueens") ||
    lower.includes("n_queens") ||
    lower.includes("nqueens") ||
    ((lower.includes("diag1") || lower.includes("diag")) &&
      lower.includes("cols") &&
      /(?:def|function)\s+\w*\s*\(/.test(lower))
  ) {
    return "n-queens";
  }

  if (
    lower.includes("listnode") ||
    lower.includes("linkedlist") ||
    lower.includes("linked_list") ||
    lower.includes("reverselist") ||
    lower.includes("reverse_list") ||
    lower.includes("hascycle") ||
    lower.includes("detectcycle") ||
    (/\.next\b/.test(lower) && /\bhead\b/.test(lower))
  ) {
    return "linked-list";
  }

  if (
    lower.includes("heapify") ||
    lower.includes("buildheap") ||
    lower.includes("maxheap") ||
    lower.includes("minheap")
  ) {
    return "heap";
  }

  if (
    lower.includes("treenode") ||
    lower.includes("searchbst") ||
    lower.includes("insertintobst") ||
    lower.includes("insertbst") ||
    lower.includes("inorder") ||
    lower.includes("preorder") ||
    lower.includes("postorder") ||
    lower.includes("levelorder") ||
    lower.includes("level_order") ||
    (/\.left\b/.test(lower) && /\.right\b/.test(lower) && /\broot\b/.test(lower))
  ) {
    return "tree";
  }

  if (
    lower.includes("topological") ||
    lower.includes("toposort") ||
    lower.includes("topo_sort") ||
    lower.includes("indegree") ||
    lower.includes("in_degree") ||
    lower.includes("kahn")
  ) {
    return "topological-sort";
  }

  if (
    lower.includes("dijkstra") ||
    /\bbfs\s*\(/.test(lower) ||
    /\bdfs\s*\(/.test(lower) ||
    lower.includes("shortestpath") ||
    lower.includes("shortest_path") ||
    ((lower.includes("graph") || lower.includes("adj")) &&
      (lower.includes("queue") || lower.includes("visited") || lower.includes("heap")))
  ) {
    return "graph";
  }

  if (lower.includes("coinchange") || lower.includes("coin_change")) {
    return "coin-change";
  }

  if (lower.includes("lengthoflis") || lower.includes("longestincreasing") || lower.includes("lis_dp")) {
    return "lis-dp";
  }

  if (
    lower.includes("knapsack") ||
    lower.includes("longestcommonsubsequence") ||
    lower.includes("longest_common") ||
    /\blcs\s*\(/.test(lower) ||
    lower.includes("prefixsum2d") ||
    lower.includes("prefix_sum_2d") ||
    ((lower.includes("fibdp") || lower.includes("fib_dp") || lower.includes("tabulat")) &&
      lower.includes("dp")) ||
    (lower.includes("dp") && /\[\s*r\s*\]\[\s*c\s*\]|\[\s*i\s*\]\[\s*j\s*\]|\[\s*i\s*-\s*1\s*\]/.test(lower))
  ) {
    return "dp-table";
  }

  if (
    lower.includes("isvalid") ||
    lower.includes("validparentheses") ||
    lower.includes("valid_parentheses") ||
    lower.includes("nextgreater") ||
    lower.includes("next_greater") ||
    lower.includes("dailytemperatures") ||
    lower.includes("daily_temperatures") ||
    lower.includes("minstack") ||
    lower.includes("min_stack") ||
    (lower.includes("stack") && /\bpush\b|\bappend\b/.test(lower) && /\bpop\b/.test(lower))
  ) {
    return "stack-queue";
  }

  if (
    lower.includes("mergesort") ||
    lower.includes("merge_sort") ||
    (lower.includes("merge(") && /\bmid\b/.test(lower) && /\bsort/.test(lower))
  ) {
    return "merge-sort";
  }

  if (
    lower.includes("quicksort") ||
    lower.includes("quick_sort") ||
    (lower.includes("partition") && lower.includes("pivot"))
  ) {
    return "quick-sort";
  }

  if (
    lower.includes("selectionsort") ||
    lower.includes("selection_sort") ||
    (/\bmin_idx\b|\bminidx\b|\bminindex\b/.test(lower) && /\bfor\b/.test(lower))
  ) {
    return "selection-sort";
  }

  if (
    lower.includes("insertionsort") ||
    lower.includes("insertion_sort") ||
    (/\b(?:key|curr|cur|val|temp)\b/.test(lower) && /\bj\s*-=\s*1|\bj--/.test(lower) && /\bwhile\b/.test(lower))
  ) {
    return "insertion-sort";
  }

  if (
    lower.includes("bubblesort") ||
    lower.includes("bubble_sort") ||
    (/\[\s*j\s*\+\s*1\s*\]/.test(lower) && /\bfor\b/.test(lower))
  ) {
    return "bubble-sort";
  }

  if (
    lower.includes("binarysearch") ||
    lower.includes("binary_search") ||
    (/\bmid\b/.test(lower) &&
      (/\blo\b|\blow\b|\bleft\b/.test(lower) && /\bhi\b|\bhigh\b|\bright\b/.test(lower)) &&
      /\/\/\s*2|>>\s*1|math\.floor/.test(lower))
  ) {
    return "binary-search";
  }

  if (
    lower.includes("linearsearch") ||
    lower.includes("linear_search") ||
    (/\btarget\b/.test(lower) && /\bfor\b/.test(lower) && /\[\s*i\s*\]\s*===?\s*target/.test(lower))
  ) {
    return "linear-search";
  }

  if (
    lower.includes("palindrome") ||
    (/\bleft\b/.test(lower) &&
      /\bright\b/.test(lower) &&
      /\[\s*left\s*\]\s*!={1,2}\s*.*\[\s*right\s*\]/.test(lower))
  ) {
    return "palindrome";
  }

  if (
    (/\bleft\b/.test(lower) && /\bright\b/.test(lower)) &&
    (lower.includes("twosum") ||
      lower.includes("two_sum") ||
      /\[\s*left\s*\].*\+\s*.*\[\s*right\s*\]|\[\s*right\s*\].*\+\s*.*\[\s*left\s*\]/.test(lower))
  ) {
    return "two-sum";
  }

  if (
    (lower.includes("twosum") || lower.includes("two_sum")) &&
    /\bfor\b/.test(lower) &&
    /\[\s*i\s*\].*\+\s*.*\[\s*j\s*\]/.test(lower)
  ) {
    return "two-sum-brute";
  }

  if (
    lower.includes("slidingwindow") ||
    lower.includes("sliding_window") ||
    lower.includes("windowsum") ||
    lower.includes("window_sum") ||
    lower.includes("maxsumsubarray") ||
    lower.includes("max_sum_subarray") ||
    (/\[\s*i\s*-\s*k\s*\]/.test(lower) && /\bfor\b/.test(lower))
  ) {
    return "sliding-window";
  }

  if (
    lower.includes("maxsubarray") ||
    lower.includes("kadane") ||
    (/(?:total|curr|current|sum)\s*<\s*0/.test(lower) &&
      /(?:max|res|best|ans)/.test(lower))
  ) {
    return "kadane";
  }

  if (
    lower.includes("minelement") ||
    lower.includes("min_element") ||
    lower.includes("findmin") ||
    lower.includes("find_min")
  ) {
    return "min-element";
  }

  if (
    lower.includes("maxelement") ||
    lower.includes("max_element") ||
    lower.includes("findmax") ||
    lower.includes("find_max") ||
    (/\[\s*0\s*\]|-\s*inf|-infinity/.test(lower) &&
      /(?:>|math\.max|\bmax\s*\()/.test(lower) &&
      /(?:for\s+|while\s+)/.test(lower))
  ) {
    return "max-element";
  }

  if (
    lower.includes("gridtraversal") ||
    lower.includes("traversegrid") ||
    (/\bgrid\b|\bmatrix\b/.test(lower) && /\[\s*r\s*\]\[\s*c\s*\]|\[\s*i\s*\]\[\s*j\s*\]/.test(lower))
  ) {
    return "grid-traversal";
  }

  if (
    lower.includes("fibonacci") ||
    /\bfib\s*\(/.test(lower) ||
    lower.includes("factorial")
  ) {
    return "recursion-math";
  }

  if (
    lower.includes("runningsum") ||
    lower.includes("running_sum") ||
    lower.includes("prefixsum") ||
    lower.includes("prefix_sum") ||
    (/\b(?:total|sum|prefix|acc)\s*(?:\+=\s*(?!1\b)|=\s*(?:total|sum|prefix|acc)\s*\+)/i.test(code) &&
      /(?:for\s+|while\s+)/.test(lower))
  ) {
    return "running-sum";
  }

  return null;
}

function buildKadaneConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [-2, 1, -3, 4, -1, 2, 1, -5, 4]);

  const firstLine = 1;
  const maxLineIdx = code.length;
  const totalInitLine = findLineNumber(
    rawLines,
    (l) => /\b(total|curr\w*|sum)\s*=\s*0\b/.test(l),
    Math.min(2, maxLineIdx)
  );
  const resInitLine = findLineNumber(
    rawLines,
    (l) => /\b(res|best|max\w*|ans)\s*=/.test(l),
    Math.min(totalInitLine + 1, maxLineIdx)
  );
  const loopLine = findLineNumber(
    rawLines,
    (l) => /\b(for|while)\b/.test(l),
    Math.min(resInitLine + 1, maxLineIdx)
  );
  const resetCondLine = findLineNumber(
    rawLines,
    (l) => /\bif\b.*<\s*0/.test(l),
    Math.min(loopLine + 1, maxLineIdx)
  );
  const resetBodyLine = findLineNumber(
    rawLines,
    (l, idx) => /\b(total|curr\w*|sum)\s*=\s*0\b/.test(l) && idx + 1 > loopLine,
    Math.min(resetCondLine + 1, maxLineIdx)
  );
  const addLine = findLineNumber(
    rawLines,
    (l, idx) => (/\+=|\b(total|curr\w*|sum)\s*=.*\+/.test(l)) && idx + 1 >= loopLine,
    Math.min(resetBodyLine + 1, maxLineIdx)
  );
  const maxUpdateLine = findLineNumber(
    rawLines,
    (l, idx) => /\b(res|best|max\w*|ans)\s*=.*\b(max|Math\.max)\b|>/.test(l) && idx + 1 >= loopLine,
    Math.min(addLine + 1, maxLineIdx)
  );
  const returnLine = findLastLineNumber(
    rawLines,
    (l) => /\breturn\b/.test(l),
    maxLineIdx
  );

  const steps: Step[] = [
    {
      line: Math.max(firstLine, totalInitLine),
      title: "Initialize Running Sum",
      explanation: `Start with <code>total = 0</code> and prepare to scan <code>nums</code> (${nums.length} elements).`,
      badge: { text: "INIT", color: "slate" },
      vars: { n: null, total: 0, res: null },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      eventType: "init",
    },
    {
      line: resInitLine,
      title: "Initialize Best Answer",
      explanation: `Set <code>res = ${nums[0]}</code> (first element baseline so negative-only arrays work too).`,
      badge: { text: "INIT BEST", color: "emerald" },
      vars: { n: null, total: 0, res: nums[0] },
      varDeltas: { res: `= ${nums[0]}` },
      currentIndex: null,
      activeRange: null,
      bestRange: [0, 0],
      eventType: "init",
    },
  ];

  let total = 0;
  let res = nums[0];
  let windowStart = 0;
  let bestRange: [number, number] = [0, 0];

  nums.forEach((n, idx) => {
    steps.push({
      line: loopLine,
      title: `Visit Index ${idx}`,
      explanation: `Loop reads <code>n = ${n}</code> at index <code>${idx}</code>.`,
      badge: { text: `i = ${idx}`, color: "amber" },
      vars: { n, total, res },
      currentIndex: idx,
      activeRange: total > 0 ? [windowStart, idx - 1] : null,
      bestRange,
      eventType: "loop",
    });

    let wasReset = false;
    if (total < 0) {
      wasReset = true;
      steps.push({
        line: resetCondLine,
        title: "Negative Prefix Check",
        explanation: `Previous <code>total = ${total}</code> is negative, so carrying it forward hurts future sums.`,
        badge: { text: "total < 0", color: "rose" },
        vars: { n, total, res },
        currentIndex: idx,
        activeRange: [windowStart, Math.max(windowStart, idx - 1)],
        bestRange,
        eventType: "check-true",
      });

      const prevTotal = total;
      total = 0;
      windowStart = idx;
      steps.push({
        line: resetBodyLine,
        title: "Reset Running Window",
        explanation: `Reset <code>total</code> from <code>${prevTotal}</code> to <code>0</code> and start a fresh window at index <code>${idx}</code>.`,
        badge: { text: "RESET", color: "rose" },
        vars: { n, total, res },
        varDeltas: { total: `${prevTotal} → 0` },
        currentIndex: idx,
        activeRange: null,
        bestRange,
        eventType: "reset",
      });
    } else if (idx > 0) {
      steps.push({
        line: resetCondLine,
        title: "Keep Current Prefix",
        explanation: `Since <code>total = ${total} >= 0</code>, keeping the current prefix helps or stays neutral.`,
        badge: { text: "total >= 0", color: "sky" },
        vars: { n, total, res },
        currentIndex: idx,
        activeRange: [windowStart, idx - 1],
        bestRange,
        eventType: "check-false",
      });
    }

    const beforeAdd = total;
    total += n;
    if (wasReset || idx === 0) {
      windowStart = idx;
    }

    const isNewMax = total > res;
    steps.push({
      line: addLine,
      title: "Extend Subarray Sum",
      explanation: `Add <code>n = ${n}</code> to <code>total</code>: <code>${beforeAdd} + (${n}) = ${total}</code>.`,
      badge: { text: `+${n >= 0 ? n : `(${n})`}`, color: "sky" },
      vars: { n, total, res },
      varDeltas: { total: `${beforeAdd} → ${total}` },
      currentIndex: idx,
      activeRange: [windowStart, idx],
      bestRange,
      eventType: "add",
    });

    const prevRes = res;
    if (isNewMax) {
      res = total;
      bestRange = [windowStart, idx];
      steps.push({
        line: maxUpdateLine,
        title: "New Maximum Found",
        explanation: `<code>total = ${total}</code> beats previous best <code>${prevRes}</code>! Update <code>res = ${res}</code> over indices <code>[${bestRange[0]}..${bestRange[1]}]</code>.`,
        badge: { text: `NEW BEST ${res}`, color: "emerald" },
        vars: { n, total, res },
        varDeltas: { res: `${prevRes} → ${res}` },
        currentIndex: idx,
        activeRange: [windowStart, idx],
        bestRange,
        chartPoint: { total, res, wasReset, isNewMax: true },
        eventType: "new-max",
      });
    } else {
      steps.push({
        line: maxUpdateLine,
        title: "Compare Against Best",
        explanation: `Compare <code>total = ${total}</code> with <code>res = ${res}</code>. Best remains <code>${res}</code>.`,
        badge: { text: `BEST ${res}`, color: "slate" },
        vars: { n, total, res },
        currentIndex: idx,
        activeRange: [windowStart, idx],
        bestRange,
        chartPoint: { total, res, wasReset, isNewMax: false },
        eventType: "compare",
      });
    }
  });

  steps.push({
    line: returnLine,
    title: "Return Maximum Subarray Sum",
    explanation: `Scan complete! Return <code>res = ${res}</code> from subarray indices <code>[${bestRange[0]}..${bestRange[1]}]</code>.`,
    badge: { text: `DONE · ${res}`, color: "emerald" },
    vars: { n: null, total, res },
    currentIndex: null,
    activeRange: null,
    bestRange,
    eventType: "done",
  });

  return {
    meta: {
      title: "Kadane's Algorithm Visualizer",
      algorithm: "kadane-max-subarray",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "array-scan",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "current elem", color: "amber", role: "current" },
      { name: "total", sublabel: "running sum", color: "sky", role: "running" },
      { name: "res", sublabel: "best sum", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    chart: {
      enabled: true,
      series: [
        { name: "total (running)", variable: "total", color: "#38bdf8" },
        { name: "res (best)", variable: "res", color: "#10b981", dashed: true },
      ],
      xAxisLabel: "array index",
    },
    labels: {
      runningLabel: "Active Subarray",
      bestLabel: "Best Subarray",
      bestBadgeText: "BEST",
    },
    steps,
  };
}

function buildMaxElementConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [3, 7, 2, 9, 4, 8, 1]);

  const maxLineIdx = code.length;
  const initLine = findLineNumber(
    rawLines,
    (l) => /\b(res|best|max\w*|ans)\s*=/.test(l),
    Math.min(2, maxLineIdx)
  );
  const loopLine = findLineNumber(
    rawLines,
    (l) => /\b(for|while)\b/.test(l),
    Math.min(initLine + 1, maxLineIdx)
  );
  const compareLine = findLineNumber(
    rawLines,
    (l, idx) => />|\bmax\b|Math\.max/.test(l) && idx + 1 >= loopLine,
    Math.min(loopLine + 1, maxLineIdx)
  );
  const updateLine = findLineNumber(
    rawLines,
    (l, idx) => /\b(res|best|max\w*|ans)\s*=/.test(l) && idx + 1 >= compareLine,
    compareLine
  );
  const returnLine = findLastLineNumber(
    rawLines,
    (l) => /\breturn\b/.test(l),
    maxLineIdx
  );

  let best = nums[0];
  let bestIdx = 0;

  const steps: Step[] = [
    {
      line: initLine,
      title: "Initialize Maximum",
      explanation: `Initialize <code>best = ${best}</code> from index <code>0</code>.`,
      badge: { text: `INIT ${best}`, color: "emerald" },
      vars: { n: nums[0], total: nums[0], res: best },
      varDeltas: { res: `= ${best}` },
      currentIndex: 0,
      activeRange: [0, 0],
      bestRange: [0, 0],
      eventType: "init",
    },
  ];

  nums.forEach((n, idx) => {
    steps.push({
      line: loopLine,
      title: `Inspect Index ${idx}`,
      explanation: `Read element <code>n = ${n}</code> at index <code>${idx}</code>.`,
      badge: { text: `i = ${idx}`, color: "amber" },
      vars: { n, total: n, res: best },
      currentIndex: idx,
      activeRange: [idx, idx],
      bestRange: [bestIdx, bestIdx],
      eventType: "loop",
    });

    if (n > best) {
      const prev = best;
      best = n;
      bestIdx = idx;
      steps.push({
        line: updateLine,
        title: "Update Maximum",
        explanation: `<code>${n} &gt; ${prev}</code> is true, so update <code>res = ${best}</code> at index <code>${idx}</code>.`,
        badge: { text: `NEW MAX ${best}`, color: "emerald" },
        vars: { n, total: n, res: best },
        varDeltas: { res: `${prev} → ${best}` },
        currentIndex: idx,
        activeRange: [idx, idx],
        bestRange: [bestIdx, bestIdx],
        chartPoint: { total: n, res: best, wasReset: false, isNewMax: true },
        eventType: "new-max",
      });
    } else {
      steps.push({
        line: compareLine,
        title: "Keep Existing Maximum",
        explanation: `<code>${n} &lt;= ${best}</code>, so <code>res</code> stays <code>${best}</code>.`,
        badge: { text: `KEEP ${best}`, color: "slate" },
        vars: { n, total: n, res: best },
        currentIndex: idx,
        activeRange: [idx, idx],
        bestRange: [bestIdx, bestIdx],
        chartPoint: { total: n, res: best, wasReset: false, isNewMax: false },
        eventType: "compare",
      });
    }
  });

  steps.push({
    line: returnLine,
    title: "Return Maximum Element",
    explanation: `Array scan finished. Maximum value is <code>${best}</code> at index <code>${bestIdx}</code>.`,
    badge: { text: `DONE · ${best}`, color: "emerald" },
    vars: { n: null, total: null, res: best },
    currentIndex: null,
    activeRange: null,
    bestRange: [bestIdx, bestIdx],
    eventType: "done",
  });

  return {
    meta: {
      title: "Maximum Element Visualizer",
      algorithm: "max-element",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "array-scan",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "current elem", color: "amber", role: "current" },
      { name: "total", sublabel: "candidate", color: "sky", role: "running" },
      { name: "res", sublabel: "best max", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    chart: {
      enabled: true,
      series: [
        { name: "current element", variable: "total", color: "#38bdf8" },
        { name: "best max", variable: "res", color: "#10b981", dashed: true },
      ],
      xAxisLabel: "array index",
    },
    labels: {
      runningLabel: "Inspecting",
      bestLabel: "Current Max",
      bestBadgeText: "MAX",
    },
    steps,
  };
}

function buildRunningSumConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [2, 4, -1, 5, 3, -2, 6]);

  const maxLineIdx = code.length;
  const initLine = findLineNumber(
    rawLines,
    (l) => /\b(total|sum|running\w*|prefix\w*|res)\s*=/.test(l),
    Math.min(2, maxLineIdx)
  );
  const loopLine = findLineNumber(
    rawLines,
    (l) => /\b(for|while)\b/.test(l),
    Math.min(initLine + 1, maxLineIdx)
  );
  const addLine = findLineNumber(
    rawLines,
    (l, idx) => /\+=|=\s*[A-Za-z_]\w*\s*\+/.test(l) && idx + 1 >= loopLine,
    Math.min(loopLine + 1, maxLineIdx)
  );
  const returnLine = findLastLineNumber(
    rawLines,
    (l) => /\breturn\b/.test(l),
    maxLineIdx
  );

  let total = 0;
  let peak = nums[0];
  let peakEnd = 0;

  const steps: Step[] = [
    {
      line: initLine,
      title: "Initialize Running Sum",
      explanation: `Initialize accumulator <code>total = 0</code> before scanning ${nums.length} elements.`,
      badge: { text: "INIT", color: "slate" },
      vars: { n: null, total: 0, res: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      eventType: "init",
    },
  ];

  nums.forEach((n, idx) => {
    steps.push({
      line: loopLine,
      title: `Visit Index ${idx}`,
      explanation: `Read <code>n = ${n}</code> at index <code>${idx}</code>.`,
      badge: { text: `i = ${idx}`, color: "amber" },
      vars: { n, total, res: peak },
      currentIndex: idx,
      activeRange: idx > 0 ? [0, idx - 1] : null,
      bestRange: [0, peakEnd],
      eventType: "loop",
    });

    const prevTotal = total;
    total += n;
    const isNewPeak = idx === 0 || total > peak;
    if (isNewPeak) {
      peak = total;
      peakEnd = idx;
    }

    steps.push({
      line: addLine,
      title: "Accumulate Running Sum",
      explanation: `Add <code>${n}</code> to running sum: <code>${prevTotal} + (${n}) = ${total}</code>.`,
      badge: {
        text: isNewPeak ? `PEAK ${total}` : `SUM ${total}`,
        color: isNewPeak ? "emerald" : "sky",
      },
      vars: { n, total, res: peak },
      varDeltas: { total: `${prevTotal} → ${total}` },
      currentIndex: idx,
      activeRange: [0, idx],
      bestRange: [0, peakEnd],
      chartPoint: { total, res: peak, wasReset: false, isNewMax: isNewPeak },
      eventType: isNewPeak ? "new-max" : "add",
    });
  });

  steps.push({
    line: returnLine,
    title: "Prefix Scan Complete",
    explanation: `Finished scanning array. Final running sum is <code>${total}</code> (peak prefix <code>${peak}</code>).`,
    badge: { text: `DONE · ${total}`, color: "emerald" },
    vars: { n: null, total, res: peak },
    currentIndex: null,
    activeRange: [0, nums.length - 1],
    bestRange: [0, peakEnd],
    eventType: "done",
  });

  return {
    meta: {
      title: "Running Sum Visualizer",
      algorithm: "running-sum",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "array-scan",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "current elem", color: "amber", role: "current" },
      { name: "total", sublabel: "running sum", color: "sky", role: "running" },
      { name: "res", sublabel: "peak sum", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    chart: {
      enabled: true,
      series: [
        { name: "running sum", variable: "total", color: "#38bdf8" },
        { name: "peak prefix", variable: "res", color: "#10b981", dashed: true },
      ],
      xAxisLabel: "array index",
    },
    labels: {
      runningLabel: "Prefix Window",
      bestLabel: "Peak Prefix",
      bestBadgeText: "PEAK",
    },
    steps,
  };
}

function buildBubbleSortConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const initial = extractInlineArray(rawCode, [5, 1, 4, 2, 8]);
  const arr = [...initial];
  const n = arr.length;
  const maxLineIdx = code.length;

  const initLine = findLineNumber(
    rawLines,
    (l) => /\bn\s*=|const\s+n\b|let\s+n\b/.test(l),
    Math.min(2, maxLineIdx)
  );
  const outerLine = findLineNumber(
    rawLines,
    (l) => /\bfor\b.*\bi\b/.test(l),
    Math.min(initLine + 1, maxLineIdx)
  );
  const innerLine = findLineNumber(
    rawLines,
    (l, idx) => /\bfor\b.*\bj\b/.test(l) && idx + 1 > outerLine,
    Math.min(outerLine + 1, maxLineIdx)
  );
  const compareLine = findLineNumber(
    rawLines,
    (l, idx) => /\bif\b.*>/.test(l) && idx + 1 >= innerLine,
    Math.min(innerLine + 1, maxLineIdx)
  );
  const swapLine = findLineNumber(
    rawLines,
    (l, idx) => idx + 1 > compareLine && (/=.*,|tmp|temp|\[j\]\s*=/.test(l)),
    Math.min(compareLine + 1, maxLineIdx)
  );
  const returnLine = findLastLineNumber(
    rawLines,
    (l) => /\breturn\b/.test(l),
    maxLineIdx
  );

  let swaps = 0;
  const steps: Step[] = [
    {
      line: initLine,
      title: "Initialize Bubble Sort",
      explanation: `Prepare to sort ${n} elements: <code>[${arr.join(", ")}]</code>.`,
      badge: { text: "INIT", color: "slate" },
      vars: { i: null, j: null, swaps: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      array: [...arr],
      eventType: "init",
    },
  ];

  for (let i = 0; i < n - 1; i += 1) {
    const sortedStart = n - i;
    const sortedRange: [number, number] | undefined =
      i > 0 ? [sortedStart, n - 1] : undefined;

    for (let j = 0; j < n - 1 - i; j += 1) {
      steps.push({
        line: compareLine,
        title: `Pass ${i + 1}: Compare [${j}] and [${j + 1}]`,
        explanation: `Compare <code>arr[${j}] = ${arr[j]}</code> with <code>arr[${j + 1}] = ${arr[j + 1]}</code>.`,
        badge: { text: `${arr[j]} vs ${arr[j + 1]}`, color: "amber" },
        vars: { i, j, swaps },
        currentIndex: j,
        activeRange: [j, j + 1],
        bestRange: sortedRange ?? null,
        sortedRange,
        hl: { [String(j)]: "compare", [String(j + 1)]: "compare" },
        array: [...arr],
        eventType: "compare",
      });

      if (arr[j]! > arr[j + 1]!) {
        const leftVal = arr[j]!;
        const rightVal = arr[j + 1]!;
        arr[j] = rightVal;
        arr[j + 1] = leftVal;
        swaps += 1;

        steps.push({
          line: swapLine,
          title: `Swap Indices ${j} and ${j + 1}`,
          explanation: `Since <code>${leftVal} &gt; ${rightVal}</code>, swap them so <code>${leftVal}</code> bubbles right.`,
          badge: { text: `SWAP #${swaps}`, color: "rose" },
          vars: { i, j, swaps },
          varDeltas: { swaps: `+1 (${swaps})` },
          currentIndex: j + 1,
          activeRange: [j, j + 1],
          bestRange: sortedRange ?? null,
          swapPair: [j, j + 1],
          sortedRange,
          hl: { [String(j)]: "swap", [String(j + 1)]: "swap" },
          array: [...arr],
          eventType: "swap",
        });
      }
    }

    const passSortedStart = n - 1 - i;
    steps.push({
      line: outerLine,
      title: `Pass ${i + 1} Complete`,
      explanation: `Element <code>${arr[passSortedStart]}</code> is now settled in its final sorted spot at index <code>${passSortedStart}</code>.`,
      badge: { text: `LOCKED [${passSortedStart}]`, color: "emerald" },
      vars: { i, j: null, swaps },
      currentIndex: passSortedStart,
      activeRange: null,
      bestRange: [passSortedStart, n - 1],
      sortedRange: [passSortedStart, n - 1],
      array: [...arr],
      eventType: "new-max",
    });
  }

  steps.push({
    line: returnLine,
    title: "Array Sorted",
    explanation: `Bubble Sort finished with <code>${swaps}</code> total swaps: <code>[${arr.join(", ")}]</code>.`,
    badge: { text: "SORTED", color: "emerald" },
    vars: { i: null, j: null, swaps },
    currentIndex: null,
    activeRange: null,
    bestRange: [0, n - 1],
    sortedRange: [0, n - 1],
    output: [`[${arr.join(", ")}]`],
    array: [...arr],
    eventType: "done",
  });

  return {
    meta: {
      title: "Bubble Sort Visualizer",
      algorithm: "bubble-sort",
      functionName,
      language,
      timeComplexity: "O(n²)",
      spaceComplexity: "O(1)",
      template: "sort",
    },
    code,
    watchVars: [
      { name: "i", sublabel: "outer pass", color: "sky", role: "index" },
      { name: "j", sublabel: "inner idx", color: "amber", role: "current" },
      { name: "swaps", sublabel: "total swaps", color: "rose", role: "custom" },
    ],
    inputArray: initial,
    steps,
  };
}

function buildBinarySearchConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const isSearchInsert =
    rawCode.toLowerCase().includes("searchinsert") ||
    rawCode.toLowerCase().includes("search_insert") ||
    /\breturn\s+(?:lo|low|left)\b/.test(rawCode);
  const nums = extractInlineArray(
    rawCode,
    isSearchInsert ? [1, 3, 5, 6] : [-3, 1, 4, 7, 9, 12, 15, 20, 24]
  );
  const target = extractInlineTarget(
    rawCode,
    isSearchInsert ? 4 : nums.includes(12) ? 12 : nums[Math.floor(nums.length * 0.65)] ?? 12
  );
  const maxLineIdx = code.length;

  const initLine = findLineNumber(
    rawLines,
    (l) => /\b(lo|low|left)\s*=/.test(l),
    Math.min(2, maxLineIdx)
  );
  const whileLine = findLineNumber(
    rawLines,
    (l) => /\bwhile\b/.test(l),
    Math.min(initLine + 1, maxLineIdx)
  );
  const midLine = findLineNumber(
    rawLines,
    (l, idx) => /\bmid\s*=/.test(l) && idx + 1 >= whileLine,
    Math.min(whileLine + 1, maxLineIdx)
  );
  const foundLine = findLineNumber(
    rawLines,
    (l, idx) => /\breturn\s+mid\b/.test(l) && idx + 1 >= midLine,
    Math.min(midLine + 1, maxLineIdx)
  );
  const moveRightLine = findLineNumber(
    rawLines,
    (l, idx) => /\b(lo|low|left)\s*=\s*mid/.test(l) && idx + 1 >= midLine,
    Math.min(foundLine + 1, maxLineIdx)
  );
  const moveLeftLine = findLineNumber(
    rawLines,
    (l, idx) => /\b(hi|high|right)\s*=\s*mid/.test(l) && idx + 1 >= midLine,
    Math.min(moveRightLine + 1, maxLineIdx)
  );
  const notFoundLine = findLastLineNumber(
    rawLines,
    (l) => /\breturn\b/.test(l),
    maxLineIdx
  );

  let lo = 0;
  let hi = nums.length - 1;
  const discarded: [number, number][] = [];

  const steps: Step[] = [
    {
      line: initLine,
      title: "Initialize Search Bounds",
      explanation: `Set <code>lo = 0</code>, <code>hi = ${hi}</code>, searching for <code>target = ${target}</code>.`,
      badge: { text: `TARGET ${target}`, color: "indigo" },
      vars: { lo, mid: null, hi, target },
      currentIndex: null,
      activeRange: [lo, hi],
      bestRange: null,
      pointers: [
        { name: "lo", index: lo, color: "sky" },
        { name: "hi", index: hi, color: "indigo" },
      ],
      discardedRanges: [],
      eventType: "init",
    },
  ];

  let foundIdx: number | null = null;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const midVal = nums[mid]!;

    steps.push({
      line: midLine,
      title: `Compute Midpoint [${mid}]`,
      explanation: `Check middle index <code>mid = (${lo} + ${hi}) // 2 = ${mid}</code>, where <code>nums[${mid}] = ${midVal}</code>.`,
      badge: { text: `mid = ${mid}`, color: "amber" },
      vars: { lo, mid, hi, target },
      currentIndex: mid,
      activeRange: [lo, hi],
      bestRange: null,
      pointers: [
        { name: "lo", index: lo, color: "sky" },
        { name: "mid", index: mid, color: "amber" },
        { name: "hi", index: hi, color: "indigo" },
      ],
      discardedRanges: [...discarded],
      eventType: "compare",
    });

    if (midVal === target) {
      foundIdx = mid;
      steps.push({
        line: foundLine,
        title: `Target Found at Index ${mid}`,
        explanation: `<code>nums[${mid}] == ${target}</code>! Return index <code>${mid}</code>.`,
        badge: { text: `FOUND [${mid}]`, color: "emerald" },
        vars: { lo, mid, hi, target },
        currentIndex: mid,
        activeRange: [mid, mid],
        bestRange: [mid, mid],
        pointers: [{ name: "mid", index: mid, color: "emerald" }],
        discardedRanges: [...discarded],
        hl: { [String(mid)]: "found" },
        output: [String(mid)],
        eventType: "done",
      });
      break;
    }

    if (midVal < target) {
      discarded.push([lo, mid]);
      const prevLo = lo;
      lo = mid + 1;
      steps.push({
        line: moveRightLine,
        title: "Discard Left Half",
        explanation: `<code>${midVal} &lt; ${target}</code>, so discard <code>[${prevLo}..${mid}]</code> and move <code>lo = ${lo}</code>.`,
        badge: { text: `lo → ${lo}`, color: "sky" },
        vars: { lo, mid, hi, target },
        varDeltas: { lo: `${prevLo} → ${lo}` },
        currentIndex: mid,
        activeRange: lo <= hi ? [lo, hi] : null,
        bestRange: null,
        pointers:
          lo <= hi
            ? [
              { name: "lo", index: lo, color: "sky" },
              { name: "hi", index: hi, color: "indigo" },
            ]
            : [],
        discardedRanges: [...discarded],
        eventType: "check-false",
      });
    } else {
      discarded.push([mid, hi]);
      const prevHi = hi;
      hi = mid - 1;
      steps.push({
        line: moveLeftLine,
        title: "Discard Right Half",
        explanation: `<code>${midVal} &gt; ${target}</code>, so discard <code>[${mid}..${prevHi}]</code> and move <code>hi = ${hi}</code>.`,
        badge: { text: `hi → ${hi}`, color: "indigo" },
        vars: { lo, mid, hi, target },
        varDeltas: { hi: `${prevHi} → ${hi}` },
        currentIndex: mid,
        activeRange: lo <= hi ? [lo, hi] : null,
        bestRange: null,
        pointers:
          lo <= hi
            ? [
              { name: "lo", index: lo, color: "sky" },
              { name: "hi", index: hi, color: "indigo" },
            ]
            : [],
        discardedRanges: [...discarded],
        eventType: "check-false",
      });
    }
  }

  if (foundIdx === null) {
    steps.push({
      line: notFoundLine,
      title: isSearchInsert ? `Insert Position = ${lo}` : "Target Not Found",
      explanation: isSearchInsert
        ? `Search range exhausted (<code>lo &gt; hi</code>). Target <code>${target}</code> inserts at index <code>lo = ${lo}</code>.`
        : `Search range exhausted (<code>lo &gt; hi</code>). Return <code>-1</code>.`,
      badge: {
        text: isSearchInsert ? `INSERT @ ${lo}` : "NOT FOUND · -1",
        color: isSearchInsert ? "emerald" : "rose",
      },
      vars: { lo, mid: null, hi, target },
      currentIndex: null,
      activeRange: null,
      bestRange: isSearchInsert && lo < nums.length ? [lo, lo] : null,
      pointers: [],
      discardedRanges: [[0, nums.length - 1]],
      output: [String(isSearchInsert ? lo : -1)],
      eventType: "done",
    });
  }

  return {
    meta: {
      title: isSearchInsert ? "Search Insert Position Visualizer" : "Binary Search Visualizer",
      algorithm: isSearchInsert ? "search-insert-position" : "binary-search",
      functionName,
      language,
      timeComplexity: "O(log n)",
      spaceComplexity: "O(1)",
      template: "search",
    },
    code,
    watchVars: [
      { name: "lo", sublabel: "left bound", color: "sky", role: "index" },
      { name: "mid", sublabel: "midpoint", color: "amber", role: "current" },
      { name: "hi", sublabel: "right bound", color: "indigo", role: "index" },
      { name: "target", sublabel: "goal value", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    steps,
  };
}

function buildTwoSumConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [1, 2, 4, 6, 8, 11, 15]);
  const fallbackTarget =
    nums.length >= 5 ? nums[1]! + nums[4]! : (nums[0] ?? 0) + (nums[nums.length - 1] ?? 0);
  const target = extractInlineTarget(rawCode, fallbackTarget);
  const maxLineIdx = code.length;

  const initLine = findLineNumber(
    rawLines,
    (l) => /\bleft\s*=/.test(l),
    Math.min(2, maxLineIdx)
  );
  const whileLine = findLineNumber(
    rawLines,
    (l) => /\bwhile\b/.test(l),
    Math.min(initLine + 1, maxLineIdx)
  );
  const sumLine = findLineNumber(
    rawLines,
    (l, idx) => /\bs\s*=|\bsum\s*=|\bcur\w*\s*=/.test(l) && idx + 1 >= whileLine,
    Math.min(whileLine + 1, maxLineIdx)
  );
  const foundLine = findLineNumber(
    rawLines,
    (l, idx) => /\breturn\b/.test(l) && idx + 1 > sumLine && idx + 1 < maxLineIdx,
    Math.min(sumLine + 2, maxLineIdx)
  );
  const incLeftLine = findLineNumber(
    rawLines,
    (l, idx) => /\bleft\s*\+=|\bleft\s*\+\+|\bleft\s*=/.test(l) && idx + 1 > sumLine,
    Math.min(foundLine + 2, maxLineIdx)
  );
  const decRightLine = findLineNumber(
    rawLines,
    (l, idx) => /\bright\s*-=|\bright\s*--|\bright\s*=/.test(l) && idx + 1 > incLeftLine,
    Math.min(incLeftLine + 2, maxLineIdx)
  );
  const endLine = findLastLineNumber(
    rawLines,
    (l) => /\breturn\b/.test(l),
    maxLineIdx
  );

  let left = 0;
  let right = nums.length - 1;
  const steps: Step[] = [
    {
      line: initLine,
      title: "Initialize Two Pointers",
      explanation: `Start <code>left = 0</code> and <code>right = ${right}</code> to find two numbers summing to <code>${target}</code>.`,
      badge: { text: `TARGET ${target}`, color: "indigo" },
      vars: { left, right, sum: null, target },
      currentIndex: null,
      activeRange: [left, right],
      bestRange: null,
      pointers: [
        { name: "left", index: left, color: "amber" },
        { name: "right", index: right, color: "sky" },
      ],
      eventType: "init",
    },
  ];

  let matched = false;
  while (left < right) {
    const sum = nums[left]! + nums[right]!;
    steps.push({
      line: sumLine,
      title: "Compute Pair Sum",
      explanation: `Add endpoints: <code>nums[${left}] (${nums[left]}) + nums[${right}] (${nums[right]}) = ${sum}</code>.`,
      badge: { text: `sum = ${sum}`, color: "sky" },
      vars: { left, right, sum, target },
      currentIndex: null,
      activeRange: [left, right],
      bestRange: null,
      pointers: [
        { name: "left", index: left, color: "amber" },
        { name: "right", index: right, color: "sky" },
      ],
      eventType: "compare",
    });

    if (sum === target) {
      matched = true;
      steps.push({
        line: foundLine,
        title: "Matching Pair Found",
        explanation: `<code>${sum} == ${target}</code>! Return indices <code>[${left}, ${right}]</code>.`,
        badge: { text: `MATCH [${left}, ${right}]`, color: "emerald" },
        vars: { left, right, sum, target },
        currentIndex: null,
        activeRange: [left, right],
        bestRange: [left, right],
        pointers: [
          { name: "left", index: left, color: "emerald" },
          { name: "right", index: right, color: "emerald" },
        ],
        hl: { [String(left)]: "found", [String(right)]: "found" },
        output: [`[${left}, ${right}]`],
        eventType: "done",
      });
      break;
    }

    if (sum < target) {
      const prevLeft = left;
      left += 1;
      steps.push({
        line: incLeftLine,
        title: "Sum Too Small — Advance Left",
        explanation: `<code>${sum} &lt; ${target}</code>, so move <code>left</code> right from <code>${prevLeft}</code> to <code>${left}</code> for a larger sum.`,
        badge: { text: `left → ${left}`, color: "amber" },
        vars: { left, right, sum, target },
        varDeltas: { left: `${prevLeft} → ${left}` },
        currentIndex: left,
        activeRange: [left, right],
        bestRange: null,
        pointers: [
          { name: "left", index: left, color: "amber" },
          { name: "right", index: right, color: "sky" },
        ],
        eventType: "check-false",
      });
    } else {
      const prevRight = right;
      right -= 1;
      steps.push({
        line: decRightLine,
        title: "Sum Too Large — Shrink Right",
        explanation: `<code>${sum} &gt; ${target}</code>, so move <code>right</code> left from <code>${prevRight}</code> to <code>${right}</code> for a smaller sum.`,
        badge: { text: `right → ${right}`, color: "sky" },
        vars: { left, right, sum, target },
        varDeltas: { right: `${prevRight} → ${right}` },
        currentIndex: right,
        activeRange: [left, right],
        bestRange: null,
        pointers: [
          { name: "left", index: left, color: "amber" },
          { name: "right", index: right, color: "sky" },
        ],
        eventType: "check-false",
      });
    }
  }

  if (!matched) {
    steps.push({
      line: endLine,
      title: "No Valid Pair Found",
      explanation: `Pointers met without reaching <code>${target}</code>. Return <code>[]</code>.`,
      badge: { text: "DONE · []", color: "rose" },
      vars: { left, right, sum: null, target },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      pointers: [],
      output: ["[]"],
      eventType: "done",
    });
  }

  return {
    meta: {
      title: "Two Sum (Sorted) Visualizer",
      algorithm: "two-sum-sorted",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "two-pointer",
    },
    code,
    watchVars: [
      { name: "left", sublabel: "left ptr", color: "amber", role: "index" },
      { name: "right", sublabel: "right ptr", color: "sky", role: "index" },
      { name: "sum", sublabel: "pair sum", color: "indigo", role: "running" },
      { name: "target", sublabel: "goal value", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    steps,
  };
}

function buildBruteTwoSumConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [3, 2, 4, 8, 11]);
  const fallbackTarget =
    nums.length >= 3 ? nums[1]! + nums[2]! : (nums[0] ?? 0) + (nums[1] ?? 0);
  const target = extractInlineTarget(rawCode, fallbackTarget);
  const maxLineIdx = code.length;

  const outerLine = findLineNumber(rawLines, (l) => /\bfor\b.*\bi\b/.test(l), Math.min(3, maxLineIdx));
  const innerLine = findLineNumber(
    rawLines,
    (l, idx) => /\bfor\b.*\bj\b/.test(l) && idx + 1 > outerLine,
    Math.min(outerLine + 1, maxLineIdx)
  );
  const checkLine = findLineNumber(
    rawLines,
    (l, idx) => /\bif\b/.test(l) && idx + 1 >= innerLine,
    Math.min(innerLine + 1, maxLineIdx)
  );
  const foundLine = findLineNumber(
    rawLines,
    (l, idx) => /\breturn\b/.test(l) && idx + 1 > checkLine && idx + 1 < maxLineIdx,
    Math.min(checkLine + 1, maxLineIdx)
  );
  const endLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), maxLineIdx);

  const steps: Step[] = [
    {
      line: Math.max(1, outerLine - 1),
      title: "Initialize Two Sum Scan",
      explanation: `Scan pairs <code>(i, j)</code> across <code>nums</code> looking for <code>nums[i] + nums[j] == ${target}</code>.`,
      badge: { text: `TARGET ${target}`, color: "indigo" },
      vars: { i: null, j: null, sum: null, target },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      pointers: [],
      eventType: "init",
    },
  ];

  let found = false;
  for (let i = 0; i < nums.length && !found; i += 1) {
    steps.push({
      line: outerLine,
      title: `Fix Outer Index i = ${i}`,
      explanation: `Set <code>i = ${i}</code> (<code>nums[${i}] = ${nums[i]}</code>).`,
      badge: { text: `i = ${i}`, color: "amber" },
      vars: { i, j: null, sum: null, target },
      currentIndex: i,
      activeRange: [i, i],
      bestRange: null,
      pointers: [{ name: "i", index: i, color: "amber" }],
      eventType: "loop",
    });

    for (let j = i + 1; j < nums.length; j += 1) {
      const sum = nums[i]! + nums[j]!;
      steps.push({
        line: checkLine,
        title: `Check Pair (${i}, ${j})`,
        explanation: `Compare <code>nums[${i}] (${nums[i]}) + nums[${j}] (${nums[j]}) = ${sum}</code> against <code>target = ${target}</code>.`,
        badge: { text: `${sum} vs ${target}`, color: sum === target ? "emerald" : "sky" },
        vars: { i, j, sum, target },
        currentIndex: j,
        activeRange: [i, j],
        bestRange: null,
        pointers: [
          { name: "i", index: i, color: "amber" },
          { name: "j", index: j, color: "sky" },
        ],
        eventType: "compare",
      });

      if (sum === target) {
        found = true;
        steps.push({
          line: foundLine,
          title: "Matching Pair Found",
          explanation: `<code>${nums[i]} + ${nums[j]} == ${target}</code>! Return indices <code>[${i}, ${j}]</code>.`,
          badge: { text: `FOUND [${i}, ${j}]`, color: "emerald" },
          vars: { i, j, sum, target },
          currentIndex: null,
          activeRange: [i, j],
          bestRange: [i, j],
          pointers: [
            { name: "i", index: i, color: "emerald" },
            { name: "j", index: j, color: "emerald" },
          ],
          hl: { [String(i)]: "found", [String(j)]: "found" },
          output: [`[${i}, ${j}]`],
          eventType: "done",
        });
        break;
      }
    }
  }

  if (!found) {
    steps.push({
      line: endLine,
      title: "No Pair Found",
      explanation: `Checked all pairs without reaching <code>${target}</code>. Return <code>[]</code>.`,
      badge: { text: "DONE · []", color: "rose" },
      vars: { i: null, j: null, sum: null, target },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      pointers: [],
      output: ["[]"],
      eventType: "done",
    });
  }

  return {
    meta: {
      title: "Two Sum (Nested Scan) Visualizer",
      algorithm: "two-sum-brute",
      functionName,
      language,
      timeComplexity: "O(n²)",
      spaceComplexity: "O(1)",
      template: "two-pointer",
    },
    code,
    watchVars: [
      { name: "i", sublabel: "outer ptr", color: "amber", role: "index" },
      { name: "j", sublabel: "inner ptr", color: "sky", role: "index" },
      { name: "sum", sublabel: "pair sum", color: "indigo", role: "running" },
      { name: "target", sublabel: "goal value", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    steps,
  };
}

function validateQueensBoard(
  cells: (string | null)[][],
  expectedQueens?: number
): boolean {
  const usedRows = new Set<number>();
  const usedCols = new Set<number>();
  const usedDiag1 = new Set<number>();
  const usedDiag2 = new Set<number>();
  let queenCount = 0;

  for (let r = 0; r < cells.length; r += 1) {
    const row = cells[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c += 1) {
      const val = row[c];
      if (val === null || val === undefined || val.trim() === "") continue;
      queenCount += 1;
      if (
        usedRows.has(r) ||
        usedCols.has(c) ||
        usedDiag1.has(r - c) ||
        usedDiag2.has(r + c)
      ) {
        return false;
      }
      usedRows.add(r);
      usedCols.add(c);
      usedDiag1.add(r - c);
      usedDiag2.add(r + c);
    }
  }

  if (expectedQueens !== undefined && queenCount !== expectedQueens) {
    return false;
  }
  return true;
}

function hasValidNQueensTrace(steps: Step[]): boolean {
  let prevCount = 0;
  for (const step of steps) {
    const countVal = typeof step.vars.count === "number" ? step.vars.count : prevCount;
    if (countVal < prevCount) {
      return false;
    }
    if (countVal > prevCount) {
      if (!step.grid || !validateQueensBoard(step.grid.cells, step.grid.rows)) {
        return false;
      }
    } else if (step.grid && !validateQueensBoard(step.grid.cells)) {
      return false;
    }
    prevCount = countVal;
  }
  return true;
}

function buildNQueensConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);

  const n = 4;
  const initLine = findLineNumber(rawLines, (l) => /count\s*=\s*0|let\s+count/.test(l), 2);
  const solveDefLine = findLineNumber(
    rawLines,
    (l, i) => i > 0 && /(?:def|function)\s+solve|backtrack/.test(l),
    Math.min(6, code.length)
  );
  const baseLine = findLineNumber(rawLines, (l) => /row\s*===?\s*n/.test(l), solveDefLine + 2);
  const countIncLine = findLineNumber(rawLines, (l) => /count\s*\+?=/.test(l), baseLine + 1);
  const conflictLine = findLineNumber(
    rawLines,
    (l) => /diag1|diag2|cols/.test(l) && /\bif\b/.test(l),
    countIncLine + 3
  );
  const placeLine = findLineNumber(rawLines, (l) => /cols\.add|diag1\.add/.test(l), conflictLine + 2);
  const recurseLine = findLineNumber(
    rawLines,
    (l, i) => i + 1 > placeLine && /\bsolve\s*\(|backtrack\s*\(/.test(l),
    placeLine + 3
  );
  const removeLine = findLineNumber(
    rawLines,
    (l) => /cols\.remove|cols\.delete/.test(l),
    recurseLine + 1
  );
  const callLine = findLineNumber(
    rawLines,
    (l) => /\bsolve\s*\(\s*0\s*\)|backtrack\s*\(\s*0\s*\)/.test(l),
    Math.max(1, code.length - 1)
  );
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  function buildQueensGrid(options?: {
    placedKind?: GridHighlight;
    activeCell?: [number, number, GridHighlight];
    conflictCells?: [number, number][];
    label?: string;
  }): GridState {
    const cells: (string | null)[][] = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => (queens[r] === c ? "♛" : null))
    );
    const hl: Record<string, GridHighlight> = {};
    const placedKind = options?.placedKind ?? "placed";
    for (let r = 0; r < queens.length; r += 1) {
      const c = queens[r];
      if (c !== undefined) {
        hl[`${r},${c}`] = placedKind;
      }
    }
    if (options?.conflictCells) {
      for (const [cr, cc] of options.conflictCells) {
        hl[`${cr},${cc}`] = "conflict";
      }
    }
    if (options?.activeCell) {
      const [ar, ac, kind] = options.activeCell;
      hl[`${ar},${ac}`] = kind;
    }
    return {
      rows: n,
      cols: n,
      cells,
      hl,
      label: options?.label ?? `Chessboard (${n}×${n})`,
    };
  }

  const cols = new Set<number>();
  const diag1 = new Set<number>();
  const diag2 = new Set<number>();
  const queens: number[] = [];
  let count = 0;

  function formatQueens(): string {
    if (queens.length === 0) return "[]";
    return `[${queens.map((c, r) => `(${r},${c})`).join(", ")}]`;
  }

  const steps: Step[] = [
    {
      line: Math.min(callLine, code.length),
      title: "Initialize Board State",
      explanation: `Initialize <code>count = 0</code> and empty sets for columns and diagonals on a <code>${n}×${n}</code> board.`,
      badge: { text: `INIT · n=${n}`, color: "slate" },
      vars: { n, row: 0, col: null, count: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      stack: ["solve(0)"],
      output: ["Queens placed: []"],
      grid: buildQueensGrid({ label: `Chessboard (${n}×${n})` }),
      eventType: "init",
    },
  ];

  function backtrack(row: number, stack: string[]) {
    if (row === n) {
      const solutionGrid = buildQueensGrid({
        placedKind: "found",
        label: `Chessboard (${n}×${n}) — Solution #${count + 1}`,
      });
      if (!validateQueensBoard(solutionGrid.cells, n)) {
        throw new GeneratorValidationError(
          "Internal N-Queens invariant violation: invalid board before incrementing solution count."
        );
      }
      count += 1;
      steps.push({
        line: Math.min(countIncLine, code.length),
        title: `Solution #${count} Found`,
        explanation: `Reached <code>row == ${n}</code> with all ${n} queens placed safely: <code>${formatQueens()}</code>. Increment <code>count</code> to <code>${count}</code>.`,
        badge: { text: `SOLUTION #${count}`, color: "emerald" },
        vars: { n, row, col: null, count },
        varDeltas: { count: `+1 → ${count}` },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        output: [`Solution #${count}: ${formatQueens()}`],
        grid: solutionGrid,
        eventType: "new-max",
      });
      return;
    }

    for (let col = 0; col < n; col += 1) {
      const hasConflict = cols.has(col) || diag1.has(row - col) || diag2.has(row + col);
      if (hasConflict) {
        const threateningCells: [number, number][] = [];
        for (let r = 0; r < queens.length; r += 1) {
          const qc = queens[r]!;
          if (qc === col || r - qc === row - col || r + qc === row + col) {
            threateningCells.push([r, qc]);
          }
        }
        steps.push({
          line: Math.min(conflictLine, code.length),
          title: `Prune (${row}, ${col})`,
          explanation: `Column <code>${col}</code> or diagonal threatens <code>(${row}, ${col})</code>. Skip with <code>continue</code>.`,
          badge: { text: "CONFLICT", color: "rose" },
          vars: { n, row, col, count },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: [...stack],
          output: [`Placed: ${formatQueens()}`],
          grid: buildQueensGrid({
            conflictCells: [...threateningCells, [row, col]],
            label: `Chessboard (${n}×${n}) — Conflict at (${row}, ${col})`,
          }),
          eventType: "check-false",
        });
        continue;
      }

      cols.add(col);
      diag1.add(row - col);
      diag2.add(row + col);
      queens.push(col);

      steps.push({
        line: Math.min(recurseLine, code.length),
        title: `Place Queen (${row}, ${col})`,
        explanation: `Place queen at <code>(${row}, ${col})</code>, record column/diagonals, and recurse to <code>solve(${row + 1})</code>.`,
        badge: { text: `PLACE (${row},${col})`, color: "sky" },
        vars: { n, row, col, count },
        varDeltas: { row: `${row} → ${row + 1}` },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack, `solve(${row + 1})`],
        output: [`Placed: ${formatQueens()}`],
        grid: buildQueensGrid({
          activeCell: [row, col, "placed"],
          label: `Chessboard (${n}×${n}) — Placed (${row}, ${col})`,
        }),
        eventType: "add",
      });

      backtrack(row + 1, [...stack, `solve(${row + 1})`]);

      queens.pop();
      cols.delete(col);
      diag1.delete(row - col);
      diag2.delete(row + col);

      steps.push({
        line: Math.min(removeLine, code.length),
        title: `Backtrack (${row}, ${col})`,
        explanation: `Remove queen from <code>(${row}, ${col})</code> to explore remaining columns in row <code>${row}</code>.`,
        badge: { text: "BACKTRACK", color: "amber" },
        vars: { n, row, col, count },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        output: [`Placed: ${formatQueens()}`],
        grid: buildQueensGrid({
          activeCell: [row, col, "current"],
          label: `Chessboard (${n}×${n}) — Backtrack (${row}, ${col})`,
        }),
        eventType: "reset",
      });
    }
  }

  void initLine;
  backtrack(0, ["solve(0)"]);

  steps.push({
    line: Math.min(returnLine, code.length),
    title: "Return Total Solutions",
    explanation: `All search branches finished for <code>n = ${n}</code>. Return <code>count = ${count}</code>.`,
    badge: { text: `DONE · ${count}`, color: "emerald" },
    vars: { n, row: 0, col: null, count },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    stack: [],
    output: [`Total valid placements for n=${n}: ${count}`],
    grid: buildQueensGrid({ label: `Chessboard (${n}×${n}) — Search Complete` }),
    eventType: "done",
  });

  return {
    meta: {
      title: "N-Queens Backtracking Visualizer",
      algorithm: "n-queens-backtracking",
      functionName,
      language,
      timeComplexity: "O(n!)",
      spaceComplexity: "O(n)",
      template: "grid",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "board size", color: "slate", role: "custom" },
      { name: "row", sublabel: "active row", color: "sky", role: "index" },
      { name: "col", sublabel: "candidate col", color: "amber", role: "current" },
      { name: "count", sublabel: "solutions", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

function buildSelectionSortConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const arr = extractInlineArray(rawCode, [5, 2, 8, 1, 4]);
  const n = arr.length;

  const outerLine = findLineNumber(rawLines, (l) => /\bfor\b/.test(l), Math.min(2, code.length));
  const compareLine = findLineNumber(rawLines, (l) => /<|>/.test(l) && /\bif\b/.test(l), Math.min(outerLine + 2, code.length));
  const swapLine = findLineNumber(rawLines, (l, idx) => idx + 1 > compareLine && /=/.test(l), Math.min(compareLine + 2, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  const steps: Step[] = [
    {
      line: outerLine,
      title: "Initialize Selection Sort",
      explanation: `Sort <code>[${arr.join(", ")}]</code> in-place by selecting the minimum element each pass.`,
      badge: { text: "INIT", color: "slate" },
      vars: { i: 0, j: null, minIdx: 0 },
      currentIndex: 0,
      activeRange: [0, n - 1],
      bestRange: null,
      array: [...arr],
      eventType: "init",
    },
  ];

  for (let i = 0; i < n - 1; i += 1) {
    let minIdx = i;
    for (let j = i + 1; j < n; j += 1) {
      const isBetter = arr[j]! < arr[minIdx]!;
      if (isBetter) minIdx = j;
      steps.push({
        line: compareLine,
        title: `Compare Index ${j} with Min ${minIdx}`,
        explanation: `Compare <code>arr[${j}] = ${arr[j]}</code> against current min <code>${arr[minIdx]}</code>.`,
        badge: { text: isBetter ? `NEW MIN @ ${minIdx}` : "SCAN", color: isBetter ? "sky" : "amber" },
        vars: { i, j, minIdx },
        currentIndex: j,
        activeRange: [i, n - 1],
        bestRange: i > 0 ? [0, i - 1] : null,
        hl: { [String(j)]: "compare", [String(minIdx)]: "current" },
        array: [...arr],
        eventType: "compare",
      });
    }
    if (minIdx !== i) {
      const tmp = arr[i]!;
      arr[i] = arr[minIdx]!;
      arr[minIdx] = tmp;
      steps.push({
        line: swapLine,
        title: `Swap (${i}, ${minIdx})`,
        explanation: `Place minimum <code>${arr[i]}</code> at index <code>${i}</code> by swapping with index <code>${minIdx}</code>.`,
        badge: { text: `SWAP ${i} ↔ ${minIdx}`, color: "rose" },
        vars: { i, j: null, minIdx },
        currentIndex: i,
        activeRange: [i, n - 1],
        bestRange: [0, i],
        swapPair: [i, minIdx],
        sortedRange: [0, i],
        hl: { [String(i)]: "swap", [String(minIdx)]: "swap" },
        array: [...arr],
        eventType: "swap",
      });
    }
  }

  steps.push({
    line: returnLine,
    title: "Array Sorted",
    explanation: `Selection Sort complete! Sorted array: <code>[${arr.join(", ")}]</code>.`,
    badge: { text: "SORTED", color: "emerald" },
    vars: { i: n - 1, j: null, minIdx: n - 1 },
    currentIndex: null,
    activeRange: null,
    bestRange: [0, n - 1],
    sortedRange: [0, n - 1],
    array: [...arr],
    output: [`[${arr.join(", ")}]`],
    eventType: "done",
  });

  return {
    meta: {
      title: "Selection Sort Visualizer",
      algorithm: "selection-sort",
      functionName,
      language,
      timeComplexity: "O(n²)",
      spaceComplexity: "O(1)",
      template: "sort",
    },
    code,
    watchVars: [
      { name: "i", sublabel: "sorted boundary", color: "sky", role: "index" },
      { name: "j", sublabel: "scan index", color: "amber", role: "current" },
      { name: "minIdx", sublabel: "min index", color: "emerald", role: "best" },
    ],
    inputArray: arr.length > 0 ? [...steps[0]!.array!] : [],
    steps,
  };
}

function buildInsertionSortConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const arr = extractInlineArray(rawCode, [5, 2, 8, 1, 4]);
  const n = arr.length;

  const outerLine = findLineNumber(rawLines, (l) => /\bfor\b/.test(l), Math.min(2, code.length));
  const whileLine = findLineNumber(rawLines, (l) => /\bwhile\b/.test(l), Math.min(outerLine + 2, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  const steps: Step[] = [
    {
      line: outerLine,
      title: "Initialize Insertion Sort",
      explanation: `Start with <code>[${arr.join(", ")}]</code>; index <code>0</code> forms a sorted prefix of size 1.`,
      badge: { text: "INIT", color: "slate" },
      vars: { i: 1, j: 0, key: arr[1] ?? null },
      currentIndex: 0,
      activeRange: [0, 0],
      bestRange: [0, 0],
      sortedRange: [0, 0],
      array: [...arr],
      eventType: "init",
    },
  ];

  for (let i = 1; i < n; i += 1) {
    const key = arr[i]!;
    let j = i - 1;
    while (j >= 0 && arr[j]! > key) {
      const tmp = arr[j + 1]!;
      arr[j + 1] = arr[j]!;
      arr[j] = tmp;
      steps.push({
        line: whileLine,
        title: `Shift Key ${key} Left`,
        explanation: `<code>${arr[j + 1]} &gt; ${key}</code>, swap elements at <code>${j}</code> and <code>${j + 1}</code>.`,
        badge: { text: `SWAP ${j} ↔ ${j + 1}`, color: "rose" },
        vars: { i, j, key },
        currentIndex: j,
        activeRange: [0, i],
        bestRange: null,
        swapPair: [j, j + 1],
        hl: { [String(j)]: "swap", [String(j + 1)]: "swap" },
        array: [...arr],
        eventType: "swap",
      });
      j -= 1;
    }
    steps.push({
      line: outerLine,
      title: `Prefix [0..${i}] Sorted`,
      explanation: `Inserted <code>key = ${key}</code> at index <code>${j + 1}</code>.`,
      badge: { text: `SORTED 0..${i}`, color: "emerald" },
      vars: { i, j: j + 1, key },
      currentIndex: j + 1,
      activeRange: [0, i],
      bestRange: [0, i],
      sortedRange: [0, i],
      array: [...arr],
      eventType: "add",
    });
  }

  steps.push({
    line: returnLine,
    title: "Array Sorted",
    explanation: `Insertion Sort complete! Sorted array: <code>[${arr.join(", ")}]</code>.`,
    badge: { text: "DONE", color: "emerald" },
    vars: { i: n - 1, j: 0, key: null },
    currentIndex: null,
    activeRange: null,
    bestRange: [0, n - 1],
    sortedRange: [0, n - 1],
    array: [...arr],
    output: [`[${arr.join(", ")}]`],
    eventType: "done",
  });

  return {
    meta: {
      title: "Insertion Sort Visualizer",
      algorithm: "insertion-sort",
      functionName,
      language,
      timeComplexity: "O(n²)",
      spaceComplexity: "O(1)",
      template: "sort",
    },
    code,
    watchVars: [
      { name: "i", sublabel: "pass", color: "sky", role: "index" },
      { name: "j", sublabel: "scan index", color: "amber", role: "current" },
      { name: "key", sublabel: "key value", color: "emerald", role: "best" },
    ],
    inputArray: [...steps[0]!.array!],
    steps,
  };
}

function buildLinearSearchConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [12, 4, 9, 7, 3, 15]);
  const target = extractInlineTarget(rawCode, 7);

  const loopLine = findLineNumber(rawLines, (l) => /\b(for|while)\b/.test(l), Math.min(2, code.length));
  const checkLine = findLineNumber(rawLines, (l) => /\bif\b/.test(l), Math.min(loopLine + 1, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  const steps: Step[] = [
    {
      line: loopLine,
      title: "Initialize Linear Search",
      explanation: `Scan <code>nums</code> sequentially for <code>target = ${target}</code>.`,
      badge: { text: `TARGET ${target}`, color: "slate" },
      vars: { i: 0, target, val: nums[0] ?? null },
      currentIndex: 0,
      activeRange: [0, nums.length - 1],
      bestRange: null,
      pointers: [{ name: "lo", index: 0, color: "sky" }],
      eventType: "init",
    },
  ];

  let foundIdx = -1;
  for (let i = 0; i < nums.length; i += 1) {
    const val = nums[i]!;
    const isMatch = val === target;
    steps.push({
      line: checkLine,
      title: isMatch ? `Match at Index ${i}` : `Check Index ${i}`,
      explanation: isMatch
        ? `<code>nums[${i}] == ${target}</code>! Return index <code>${i}</code>.`
        : `<code>nums[${i}] = ${val}</code> does not equal <code>${target}</code>.`,
      badge: { text: isMatch ? `FOUND @ ${i}` : "MISS", color: isMatch ? "emerald" : "amber" },
      vars: { i, target, val },
      currentIndex: i,
      activeRange: [i, nums.length - 1],
      bestRange: isMatch ? [i, i] : null,
      pointers: [{ name: "lo", index: i, color: isMatch ? "emerald" : "amber" }],
      discardedRanges: i > 0 ? [[0, i - 1]] : [],
      ...(isMatch ? { output: [String(i)] } : {}),
      eventType: isMatch ? "done" : "check-false",
    });
    if (isMatch) {
      foundIdx = i;
      break;
    }
  }

  if (foundIdx === -1) {
    steps.push({
      line: returnLine,
      title: "Target Not Found",
      explanation: `Finished scanning all elements; <code>${target}</code> is absent. Return <code>-1</code>.`,
      badge: { text: "NOT FOUND", color: "rose" },
      vars: { i: nums.length, target, val: null },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      output: ["-1"],
      eventType: "done",
    });
  }

  return {
    meta: {
      title: "Linear Search Visualizer",
      algorithm: "linear-search",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "search",
    },
    code,
    watchVars: [
      { name: "i", sublabel: "index", color: "amber", role: "index" },
      { name: "val", sublabel: "nums[i]", color: "sky", role: "current" },
      { name: "target", sublabel: "target", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    steps,
  };
}

function buildPalindromeConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [1, 2, 3, 4, 3, 2, 1]);

  const loopLine = findLineNumber(rawLines, (l) => /\bwhile\b/.test(l), Math.min(3, code.length));
  const checkLine = findLineNumber(rawLines, (l) => /\bif\b/.test(l), Math.min(loopLine + 1, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  let left = 0;
  let right = nums.length - 1;
  const steps: Step[] = [
    {
      line: loopLine,
      title: "Initialize Two Pointers",
      explanation: `Check symmetry with <code>left = 0</code> and <code>right = ${right}</code>.`,
      badge: { text: "INIT", color: "slate" },
      vars: { left, right, match: 1 },
      currentIndex: left,
      activeRange: [left, right],
      bestRange: null,
      pointers: [
        { name: "left", index: left, color: "sky" },
        { name: "right", index: right, color: "amber" },
      ],
      eventType: "init",
    },
  ];

  let ok = true;
  while (left < right) {
    const equal = nums[left] === nums[right];
    const ptrs: Pointer[] = [
      { name: "left", index: left, color: equal ? "emerald" : "rose" },
      { name: "right", index: right, color: equal ? "emerald" : "rose" },
    ];
    steps.push({
      line: checkLine,
      title: equal ? `Match (${left}, ${right})` : `Mismatch (${left}, ${right})`,
      explanation: equal
        ? `<code>arr[${left}] == arr[${right}]</code> (${nums[left]}). Move pointers inward.`
        : `<code>arr[${left}] (${nums[left]}) != arr[${right}] (${nums[right]})</code>. Return <code>false</code>.`,
      badge: { text: equal ? "MATCH" : "MISMATCH", color: equal ? "emerald" : "rose" },
      vars: { left, right, match: equal ? 1 : 0 },
      currentIndex: left,
      activeRange: [left, right],
      bestRange: null,
      pointers: ptrs,
      eventType: equal ? "check-true" : "check-false",
    });
    if (!equal) {
      ok = false;
      break;
    }
    left += 1;
    right -= 1;
  }

  steps.push({
    line: returnLine,
    title: ok ? "Palindrome Confirmed" : "Not a Palindrome",
    explanation: `Result: <code>${String(ok)}</code>.`,
    badge: { text: ok ? "TRUE" : "FALSE", color: ok ? "emerald" : "rose" },
    vars: { left, right, match: ok ? 1 : 0 },
    currentIndex: null,
    activeRange: null,
    bestRange: ok ? [0, nums.length - 1] : null,
    output: [String(ok)],
    eventType: "done",
  });

  return {
    meta: {
      title: "Two-Pointer Palindrome Visualizer",
      algorithm: "palindrome-two-pointer",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "two-pointer",
    },
    code,
    watchVars: [
      { name: "left", sublabel: "left ptr", color: "sky", role: "index" },
      { name: "right", sublabel: "right ptr", color: "amber", role: "index" },
      { name: "match", sublabel: "is equal", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    steps,
  };
}

function buildSlidingWindowConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [2, 1, 5, 1, 3, 2]);
  const k = Math.min(3, nums.length);

  const loopLine = findLineNumber(rawLines, (l) => /\b(for|while)\b/.test(l), Math.min(2, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  let windowSum = 0;
  let bestSum = -Infinity;
  let bestRange: [number, number] = [0, Math.max(0, k - 1)];
  const steps: Step[] = [
    {
      line: loopLine,
      title: `Initialize Window Size k=${k}`,
      explanation: `Slide fixed window of length <code>${k}</code> across <code>nums</code>.`,
      badge: { text: `k = ${k}`, color: "slate" },
      vars: { n: null, total: 0, res: null },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      eventType: "init",
    },
  ];

  for (let i = 0; i < nums.length; i += 1) {
    windowSum += nums[i]!;
    if (i >= k) {
      windowSum -= nums[i - k]!;
    }
    const start = Math.max(0, i - k + 1);
    const fullWindow = i >= k - 1;
    let isBest = false;
    if (fullWindow && windowSum > bestSum) {
      bestSum = windowSum;
      bestRange = [start, i];
      isBest = true;
    }
    const displayBest = bestSum === -Infinity ? null : bestSum;
    steps.push({
      line: loopLine,
      title: fullWindow ? `Window [${start}..${i}]` : `Expand Window [0..${i}]`,
      explanation: `Current window sum = <code>${windowSum}</code>${displayBest !== null ? `, best = <code>${displayBest}</code>` : ""}.`,
      badge: { text: isBest ? `NEW BEST ${windowSum}` : `SUM ${windowSum}`, color: isBest ? "emerald" : "sky" },
      vars: { n: nums[i]!, total: windowSum, res: displayBest },
      currentIndex: i,
      activeRange: [start, i],
      bestRange: displayBest !== null ? bestRange : null,
      ...(displayBest !== null
        ? { chartPoint: { total: windowSum, res: displayBest, wasReset: false, isNewMax: isBest } }
        : {}),
      eventType: isBest ? "new-max" : "add",
    });
  }

  steps.push({
    line: returnLine,
    title: "Return Max Window Sum",
    explanation: `Sliding window complete! Maximum sum = <code>${bestSum}</code> over <code>[${bestRange[0]}..${bestRange[1]}]</code>.`,
    badge: { text: `DONE · ${bestSum}`, color: "emerald" },
    vars: { n: null, total: windowSum, res: bestSum },
    currentIndex: null,
    activeRange: null,
    bestRange,
    output: [String(bestSum)],
    eventType: "done",
  });

  return {
    meta: {
      title: "Sliding Window Max Sum Visualizer",
      algorithm: "sliding-window-max",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "array-scan",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "incoming", color: "amber", role: "current" },
      { name: "total", sublabel: "window sum", color: "sky", role: "running" },
      { name: "res", sublabel: "best sum", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    chart: {
      enabled: true,
      series: [
        { name: "window sum", variable: "total", color: "#38bdf8" },
        { name: "best sum", variable: "res", color: "#10b981", dashed: true },
      ],
      xAxisLabel: "index",
    },
    steps,
  };
}

function buildMinElementConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const nums = extractInlineArray(rawCode, [8, 3, 6, 1, 9, 4]);

  const loopLine = findLineNumber(rawLines, (l) => /\b(for|while)\b/.test(l), Math.min(2, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  let best = nums[0]!;
  let bestIdx = 0;
  const steps: Step[] = [
    {
      line: findLineNumber(rawLines, (l) => /=/.test(l), 1),
      title: "Initialize Minimum",
      explanation: `Set <code>res = nums[0] = ${best}</code>.`,
      badge: { text: `INIT ${best}`, color: "slate" },
      vars: { n: null, res: best },
      currentIndex: 0,
      activeRange: [0, 0],
      bestRange: [0, 0],
      eventType: "init",
    },
  ];

  for (let i = 0; i < nums.length; i += 1) {
    const n = nums[i]!;
    const isNewMin = n < best;
    if (isNewMin) {
      best = n;
      bestIdx = i;
    }
    steps.push({
      line: loopLine,
      title: isNewMin ? `New Minimum: ${best}` : `Compare ${n} vs ${best}`,
      explanation: isNewMin
        ? `<code>${n} &lt; ${best}</code> — update minimum to <code>${best}</code>.`
        : `<code>${n} &gt;= ${best}</code> — minimum stays <code>${best}</code>.`,
      badge: { text: isNewMin ? `MIN ${best}` : `KEEP ${best}`, color: isNewMin ? "emerald" : "slate" },
      vars: { n, res: best },
      currentIndex: i,
      activeRange: [0, i],
      bestRange: [bestIdx, bestIdx],
      eventType: isNewMin ? "new-max" : "compare",
    });
  }

  steps.push({
    line: returnLine,
    title: "Return Minimum",
    explanation: `Finished scan. Minimum element is <code>${best}</code> at index <code>${bestIdx}</code>.`,
    badge: { text: `DONE · ${best}`, color: "emerald" },
    vars: { n: null, res: best },
    currentIndex: null,
    activeRange: null,
    bestRange: [bestIdx, bestIdx],
    output: [String(best)],
    eventType: "done",
  });

  return {
    meta: {
      title: "Minimum Element Visualizer",
      algorithm: "min-element",
      functionName,
      language,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      template: "array-scan",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "current", color: "amber", role: "current" },
      { name: "res", sublabel: "min value", color: "emerald", role: "best" },
    ],
    inputArray: nums,
    steps,
  };
}

function buildRecursionMathConfig(
  rawCode: string,
  language: SupportedLanguage
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const isFactorial = rawCode.toLowerCase().includes("fact");

  const defLine = findLineNumber(rawLines, (l) => /\b(def|function)\b/.test(l), 1);
  const baseLine = findLineNumber(rawLines, (l) => /\bif\b/.test(l), Math.min(defLine + 1, code.length));
  const recLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  const steps: Step[] = [];
  if (isFactorial) {
    const fn = functionName || "factorial";
    const stack: string[] = [];
    const evalFact = (n: number): number => {
      stack.push(`${fn}(${n})`);
      steps.push({
        line: defLine,
        title: `Call ${fn}(${n})`,
        explanation: `Push call frame <code>${fn}(${n})</code> onto recursion stack.`,
        badge: { text: `CALL (${n})`, color: "sky" },
        vars: { n, res: null },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        eventType: steps.length === 0 ? "init" : "add",
      });
      if (n <= 1) {
        steps.push({
          line: baseLine,
          title: `Base Case ${fn}(${n}) = 1`,
          explanation: `Reached base case <code>n <= 1</code>; return <code>1</code>.`,
          badge: { text: "BASE = 1", color: "emerald" },
          vars: { n, res: 1 },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: [...stack],
          eventType: "check-true",
        });
        stack.pop();
        return 1;
      }
      const sub = evalFact(n - 1);
      const val = n * sub;
      steps.push({
        line: recLine,
        title: `Return ${fn}(${n}) = ${val}`,
        explanation: `Compute <code>${n} * ${sub} = ${val}</code> and unwind stack.`,
        badge: { text: `RET ${val}`, color: "indigo" },
        vars: { n, res: val },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        eventType: n === 4 ? "done" : "loop",
      });
      stack.pop();
      return val;
    };
    const finalVal = evalFact(4);
    steps[steps.length - 1]!.output = [String(finalVal)];
  } else {
    const fn = functionName || "fib";
    const stack: string[] = [];
    const evalFib = (n: number): number => {
      stack.push(`${fn}(${n})`);
      steps.push({
        line: defLine,
        title: `Call ${fn}(${n})`,
        explanation: `Enter recursive call <code>${fn}(${n})</code>.`,
        badge: { text: `CALL (${n})`, color: "sky" },
        vars: { n, res: null },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        eventType: steps.length === 0 ? "init" : "add",
      });
      if (n <= 1) {
        steps.push({
          line: baseLine,
          title: `Base Case ${fn}(${n}) = ${n}`,
          explanation: `Return base value <code>${n}</code>.`,
          badge: { text: `BASE = ${n}`, color: "emerald" },
          vars: { n, res: n },
          currentIndex: null,
          activeRange: null,
          bestRange: null,
          stack: [...stack],
          eventType: "check-true",
        });
        stack.pop();
        return n;
      }
      const a = evalFib(n - 1);
      const b = evalFib(n - 2);
      const val = a + b;
      steps.push({
        line: recLine,
        title: `Return ${fn}(${n}) = ${val}`,
        explanation: `Combine <code>${a} + ${b} = ${val}</code>.`,
        badge: { text: `RET ${val}`, color: "indigo" },
        vars: { n, res: val },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        stack: [...stack],
        eventType: n === 4 ? "done" : "loop",
      });
      stack.pop();
      return val;
    };
    const finalVal = evalFib(4);
    steps[steps.length - 1]!.output = [String(finalVal)];
  }

  return {
    meta: {
      title: isFactorial ? "Factorial Recursion Visualizer" : "Fibonacci Recursion Visualizer",
      algorithm: isFactorial ? "factorial-recursion" : "fibonacci-recursion",
      functionName,
      language,
      timeComplexity: isFactorial ? "O(n)" : "O(2ⁿ)",
      spaceComplexity: "O(n)",
      template: "recursion",
    },
    code,
    watchVars: [
      { name: "n", sublabel: "argument", color: "sky", role: "index" },
      { name: "res", sublabel: "return value", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

function buildGridAlgorithmConfig(
  rawCode: string,
  language: SupportedLanguage,
  isPrefixSum: boolean
): VisualizerConfig {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  const mat = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ];
  const rows = 3;
  const cols = 3;

  const loopLine = findLineNumber(rawLines, (l) => /\b(for|while)\b/.test(l), Math.min(2, code.length));
  const returnLine = findLastLineNumber(rawLines, (l) => /\breturn\b/.test(l), code.length);

  const dp = mat.map((r) => [...r]);
  const toCells = (m: number[][]): (string | null)[][] =>
    m.map((row) => row.map((v) => String(v)));

  const steps: Step[] = [
    {
      line: loopLine,
      title: isPrefixSum ? "Initialize 2D Prefix Sum Grid" : "Initialize 2D Matrix",
      explanation: `Start with <code>${rows}×${cols}</code> matrix.`,
      badge: { text: "INIT 3×3", color: "slate" },
      vars: { r: 0, c: 0, val: mat[0]![0]! },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      grid: {
        rows,
        cols,
        cells: toCells(dp),
        label: isPrefixSum ? "2D Prefix Sum Table" : "2D Grid Traversal",
      },
      eventType: "init",
    },
  ];

  let totalVisited = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (isPrefixSum) {
        const up = r > 0 ? dp[r - 1]![c]! : 0;
        const left = c > 0 ? dp[r]![c - 1]! : 0;
        const diag = r > 0 && c > 0 ? dp[r - 1]![c - 1]! : 0;
        dp[r]![c] = mat[r]![c]! + up + left - diag;
      }
      totalVisited += dp[r]![c]!;
      steps.push({
        line: loopLine,
        title: isPrefixSum ? `Compute dp[${r}][${c}] = ${dp[r]![c]}` : `Visit (${r}, ${c})`,
        explanation: isPrefixSum
          ? `Set <code>dp[${r}][${c}] = ${dp[r]![c]}</code> using top/left/diagonal neighbors.`
          : `Read <code>grid[${r}][${c}] = ${dp[r]![c]}</code>.`,
        badge: { text: `(${r}, ${c}) = ${dp[r]![c]}`, color: "sky" },
        vars: { r, c, val: dp[r]![c]! },
        currentIndex: null,
        activeRange: null,
        bestRange: null,
        grid: {
          rows,
          cols,
          cells: toCells(dp),
          hl: { [`${r},${c}`]: "current" },
          label: isPrefixSum ? "2D Prefix Sum Table" : "2D Grid Traversal",
        },
        eventType: "loop",
      });
    }
  }

  steps.push({
    line: returnLine,
    title: isPrefixSum ? "2D Prefix Sum Complete" : "2D Grid Traversal Complete",
    explanation: `Completed all <code>${rows * cols}</code> cells.`,
    badge: { text: "DONE", color: "emerald" },
    vars: { r: rows - 1, c: cols - 1, val: dp[rows - 1]![cols - 1]! },
    currentIndex: null,
    activeRange: null,
    bestRange: null,
    grid: {
      rows,
      cols,
      cells: toCells(dp),
      hl: { [`${rows - 1},${cols - 1}`]: "found" },
      label: isPrefixSum ? "2D Prefix Sum Table" : "2D Grid Traversal",
    },
    output: [String(isPrefixSum ? dp[rows - 1]![cols - 1]! : totalVisited)],
    eventType: "done",
  });

  return {
    meta: {
      title: isPrefixSum ? "2D Prefix Sum Visualizer" : "2D Grid Traversal Visualizer",
      algorithm: isPrefixSum ? "grid-prefix-sum-dp" : "grid-traversal",
      functionName,
      language,
      timeComplexity: "O(r·c)",
      spaceComplexity: isPrefixSum ? "O(r·c)" : "O(1)",
      template: "grid",
    },
    code,
    watchVars: [
      { name: "r", sublabel: "row", color: "sky", role: "index" },
      { name: "c", sublabel: "col", color: "amber", role: "current" },
      { name: "val", sublabel: "cell value", color: "emerald", role: "best" },
    ],
    inputArray: [],
    steps,
  };
}

function buildTemplateContext(
  rawCode: string,
  language: SupportedLanguage
): BuilderContext {
  const code = formatCodeLines(rawCode, language);
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, code.length);
  const functionName = extractFunctionName(rawCode, language);
  return {
    rawCode,
    language,
    code,
    rawLines,
    functionName,
    findLine: (predicate, fallback) => findLineNumber(rawLines, predicate, fallback),
    findLastLine: (predicate, fallback) => findLastLineNumber(rawLines, predicate, fallback),
  };
}

export function generateDeterministicConfig(
  code: string,
  language: SupportedLanguage,
  instructions?: string
): VisualizerConfig {
  const pattern = detectPattern(code);
  if (!pattern) {
    throw new GeneratorValidationError(
      "Could not match a built-in pattern or execute snippet safely."
    );
  }

  let candidate: VisualizerConfig;
  if (pattern === "n-queens") {
    candidate = buildNQueensConfig(code, language);
  } else if (pattern === "linked-list") {
    candidate = buildLinkedListConfig(buildTemplateContext(code, language));
  } else if (pattern === "heap") {
    candidate = buildHeapConfig(buildTemplateContext(code, language));
  } else if (pattern === "tree") {
    candidate = buildTreeConfig(buildTemplateContext(code, language));
  } else if (pattern === "topological-sort") {
    candidate = buildTopologicalSortConfig(buildTemplateContext(code, language));
  } else if (pattern === "graph") {
    candidate = buildGraphConfig(buildTemplateContext(code, language));
  } else if (pattern === "coin-change") {
    candidate = buildCoinChangeConfig(buildTemplateContext(code, language));
  } else if (pattern === "lis-dp") {
    candidate = buildLisConfig(buildTemplateContext(code, language));
  } else if (pattern === "dp-table") {
    candidate = buildDpTableConfig(buildTemplateContext(code, language));
  } else if (pattern === "stack-queue") {
    candidate = buildStackQueueConfig(buildTemplateContext(code, language));
  } else if (pattern === "merge-sort") {
    candidate = buildMergeSortConfig(buildTemplateContext(code, language));
  } else if (pattern === "quick-sort") {
    candidate = buildQuickSortConfig(buildTemplateContext(code, language));
  } else if (pattern === "selection-sort") {
    candidate = buildSelectionSortConfig(code, language);
  } else if (pattern === "insertion-sort") {
    candidate = buildInsertionSortConfig(code, language);
  } else if (pattern === "bubble-sort") {
    candidate = buildBubbleSortConfig(code, language);
  } else if (pattern === "binary-search") {
    candidate = buildBinarySearchConfig(code, language);
  } else if (pattern === "linear-search") {
    candidate = buildLinearSearchConfig(code, language);
  } else if (pattern === "palindrome") {
    candidate = buildPalindromeConfig(code, language);
  } else if (pattern === "two-sum") {
    candidate = buildTwoSumConfig(code, language);
  } else if (pattern === "two-sum-brute") {
    candidate = buildBruteTwoSumConfig(code, language);
  } else if (pattern === "sliding-window") {
    candidate = buildSlidingWindowConfig(code, language);
  } else if (pattern === "kadane") {
    candidate = buildKadaneConfig(code, language);
  } else if (pattern === "min-element") {
    candidate = buildMinElementConfig(code, language);
  } else if (pattern === "max-element") {
    candidate = buildMaxElementConfig(code, language);
  } else if (pattern === "recursion-math") {
    candidate = buildRecursionTreeConfig(buildTemplateContext(code, language));
  } else if (pattern === "grid-traversal") {
    candidate = buildGridAlgorithmConfig(code, language, false);
  } else {
    candidate = buildRunningSumConfig(code, language);
  }

  const parsed = VisualizerConfigSchema.parse(
    withVerification(
      sanitizeConfigHtml(attachRequestedInstructions(candidate, instructions)),
      "deterministic",
      "Verified deterministic algorithm trace"
    )
  );
  const check = validateTraceInvariants(parsed);
  if (!check.valid) {
    throw new TraceInvariantError(
      `Deterministic trace invariant check failed: ${check.errors.join("; ")}`,
      check.errors
    );
  }
  return parsed;
}

interface OpenAiCompatibleSpec {
  kind: "openai-compatible";
  endpoint: string;
  defaultModel: string;
  modelEnvVar: string;
  keyEnvVars: readonly string[];
}

interface CustomProviderSpec {
  kind: "gemini" | "anthropic";
  defaultModel: string;
  modelEnvVar: string;
  keyEnvVars: readonly string[];
}

const PROVIDER_SPECS: Record<LlmProvider, OpenAiCompatibleSpec | CustomProviderSpec> = {
  gemini: {
    kind: "gemini",
    defaultModel: "gemini-2.5-flash",
    modelEnvVar: "GEMINI_MODEL",
    keyEnvVars: ["GEMINI_API_KEY"],
  },
  openai: {
    kind: "openai-compatible",
    endpoint: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o-mini",
    modelEnvVar: "OPENAI_MODEL",
    keyEnvVars: ["OPENAI_API_KEY"],
  },
  anthropic: {
    kind: "anthropic",
    defaultModel: "claude-3-5-sonnet-latest",
    modelEnvVar: "ANTHROPIC_MODEL",
    keyEnvVars: ["ANTHROPIC_API_KEY"],
  },
  grok: {
    kind: "openai-compatible",
    endpoint: "https://api.x.ai/v1/chat/completions",
    defaultModel: "grok-3-mini",
    modelEnvVar: "GROK_MODEL",
    keyEnvVars: ["XAI_API_KEY", "GROK_API_KEY"],
  },
  groq: {
    kind: "openai-compatible",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "llama-3.3-70b-versatile",
    modelEnvVar: "GROQ_MODEL",
    keyEnvVars: ["GROQ_API_KEY"],
  },
  deepseek: {
    kind: "openai-compatible",
    endpoint: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-chat",
    modelEnvVar: "DEEPSEEK_MODEL",
    keyEnvVars: ["DEEPSEEK_API_KEY"],
  },
};

function readProviderKey(
  provider: LlmProvider,
  env: NodeJS.ProcessEnv
): string | null {
  for (const varName of PROVIDER_SPECS[provider].keyEnvVars) {
    const val = env[varName]?.trim();
    if (val) return val;
  }
  return null;
}

export function listConfiguredLlmProviders(
  env: NodeJS.ProcessEnv = process.env
): LlmProvider[] {
  return LLM_PROVIDERS.filter((provider) => readProviderKey(provider, env) !== null);
}

export function detectLlmProvider(
  env: NodeJS.ProcessEnv = process.env,
  preferredProvider?: LlmProvider
): { provider: LlmProvider; apiKey: string } | null {
  const rawPreferred =
    preferredProvider ?? (env.LLM_PROVIDER?.trim().toLowerCase() || undefined);

  if (rawPreferred) {
    if (!LLM_PROVIDERS.includes(rawPreferred as LlmProvider)) {
      throw new GeneratorValidationError(
        `Unsupported LLM provider "${rawPreferred}".`
      );
    }
    const chosen = rawPreferred as LlmProvider;
    const key = readProviderKey(chosen, env);
    if (!key) {
      const expectedVars = PROVIDER_SPECS[chosen].keyEnvVars.join(" or ");
      throw new GeneratorValidationError(
        `Provider "${chosen}" is not configured (missing ${expectedVars} in backend/.env).`
      );
    }
    return { provider: chosen, apiKey: key };
  }

  for (const provider of LLM_PROVIDERS) {
    const key = readProviderKey(provider, env);
    if (key) {
      return { provider, apiKey: key };
    }
  }
  return null;
}

export function stripJsonCodeFence(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed;
}

async function throwProviderHttpError(
  provider: LlmProvider,
  response: Response
): Promise<never> {
  let detail = "";
  try {
    const raw = (await response.json()) as {
      error?: { message?: string } | string;
      message?: string;
    };
    const msg =
      typeof raw?.error === "string"
        ? raw.error
        : raw?.error?.message ?? raw?.message;
    if (typeof msg === "string" && msg.trim() !== "") {
      const redacted = msg
        .trim()
        .replace(/\b(?:sk-[A-Za-z0-9_-]*|gsk_[A-Za-z0-9_-]*|AIza[A-Za-z0-9_-]*|xai-[A-Za-z0-9_-]*)/g, "[REDACTED]")
        .slice(0, 200);
      detail = `: ${redacted}`;
    }
  } catch {
    // ignore non-JSON error body
  }
  const message = `Provider "${provider}" responded with HTTP ${response.status}${detail}`;
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    throw new ProviderTransientError(message);
  }
  throw new GeneratorValidationError(message);
}

async function requestOpenAiCompatibleCompletion(
  provider: LlmProvider,
  spec: OpenAiCompatibleSpec,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean,
  fetchFn: typeof fetch
): Promise<string> {
  const response = await fetchFn(spec.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    await throwProviderHttpError(provider, response);
  }
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = payload.choices?.[0]?.message?.content;
  if (!text) {
    throw new GeneratorValidationError(`Provider "${provider}" returned an empty response.`);
  }
  return text;
}

export async function callConfiguredLlm(
  provider: LlmProvider,
  apiKey: string,
  options: {
    systemPrompt: string;
    userPrompt: string;
    jsonMode?: boolean;
  },
  env: NodeJS.ProcessEnv = process.env,
  fetchFn: typeof fetch = fetch
): Promise<string> {
  const spec = PROVIDER_SPECS[provider];
  const model = env[spec.modelEnvVar]?.trim() || spec.defaultModel;
  const jsonMode = options.jsonMode ?? true;

  if (spec.kind === "openai-compatible") {
    return requestOpenAiCompatibleCompletion(
      provider,
      spec,
      apiKey,
      model,
      options.systemPrompt,
      options.userPrompt,
      jsonMode,
      fetchFn
    );
  }

  if (spec.kind === "gemini") {
    const response = await fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: options.userPrompt }] }],
          generationConfig: jsonMode ? { responseMimeType: "application/json" } : {},
        }),
      }
    );
    if (!response.ok) {
      await throwProviderHttpError(provider, response);
    }
    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new GeneratorValidationError(`Provider "${provider}" returned an empty response.`);
    }
    return text;
  }

  const response = await fetchFn("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system: options.systemPrompt,
      messages: [{ role: "user", content: options.userPrompt }],
    }),
  });
  if (!response.ok) {
    await throwProviderHttpError(provider, response);
  }
  const payload = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const text = payload.content?.[0]?.text;
  if (!text) {
    throw new GeneratorValidationError(`Provider "${provider}" returned an empty response.`);
  }
  return text;
}

async function requestLlmJson(
  provider: LlmProvider,
  apiKey: string,
  input: GenerateVisualizerInput,
  env: NodeJS.ProcessEnv,
  fetchFn: typeof fetch,
  promptOverride?: { systemPrompt?: string; userPrompt?: string }
): Promise<string> {
  return callConfiguredLlm(
    provider,
    apiKey,
    {
      systemPrompt: promptOverride?.systemPrompt ?? buildTraceSystemPrompt(input.instructions),
      userPrompt: promptOverride?.userPrompt ?? `Language: ${input.language}\nCode:\n${input.code}`,
      jsonMode: true,
    },
    env,
    fetchFn
  );
}

function normalizeColor(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (value === "amber" || value === "sky" || value === "emerald" || value === "rose" || value === "indigo" || value === "slate") {
    return value;
  }
  if (value === "blue" || value === "cyan" || value === "teal") return "sky";
  if (value === "green") return "emerald";
  if (value === "red" || value === "pink") return "rose";
  if (value === "yellow" || value === "orange") return "amber";
  if (value === "purple" || value === "violet") return "indigo";
  return "slate";
}

function normalizeEventType(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  const valid = new Set([
    "init",
    "loop",
    "reset",
    "add",
    "new-max",
    "compare",
    "check-true",
    "check-false",
    "done",
    "swap",
  ]);
  if (valid.has(value)) return value;
  if (value === "found" || value === "match" || value === "return" || value === "complete") {
    return "done";
  }
  if (value === "step" || value === "iterate" || value === "iteration" || value === "next") {
    return "loop";
  }
  if (value === "update" || value === "increment") {
    return "add";
  }
  return "compare";
}

function normalizeGridHighlight(raw: unknown): GridHighlight {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (
    value === "current" ||
    value === "conflict" ||
    value === "placed" ||
    value === "safe" ||
    value === "found" ||
    value === "dim" ||
    value === "compare" ||
    value === "prev" ||
    value === "dependency" ||
    value === "result"
  ) {
    return value;
  }
  if (value === "red" || value === "attack" || value === "error" || value === "invalid") {
    return "conflict";
  }
  if (value === "green" || value === "ok" || value === "valid") {
    return "safe";
  }
  if (value === "queen" || value === "set" || value === "selected") {
    return "placed";
  }
  if (value === "solution" || value === "match" || value === "target") {
    return "found";
  }
  if (value === "active" || value === "try") {
    return "current";
  }
  return "compare";
}

function normalizeHighlightKind(raw: unknown): HighlightKind {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (
    value === "default" ||
    value === "compare" ||
    value === "swap" ||
    value === "sorted" ||
    value === "current" ||
    value === "found" ||
    value === "insert" ||
    value === "delete" ||
    value === "visited" ||
    value === "frontier" ||
    value === "path"
  ) {
    return value;
  }
  if (value === "active") return "current";
  if (value === "queue" || value === "stack") return "frontier";
  if (value === "done" || value === "seen") return "visited";
  return "default";
}

function normalizeGridRecord(rawGrid: unknown): GridState | undefined {
  if (!rawGrid || typeof rawGrid !== "object" || Array.isArray(rawGrid)) {
    return undefined;
  }
  const g = rawGrid as Record<string, unknown>;
  if (!Array.isArray(g.cells) || g.cells.length === 0) {
    return undefined;
  }
  const rawRows = g.cells.slice(0, 20);
  const cells: (string | null)[][] = rawRows.map((row) =>
    Array.isArray(row)
      ? row.slice(0, 20).map((cell) => {
          if (cell === null || cell === undefined) return null;
          const str = String(cell);
          return str.length > 0 ? str : null;
        })
      : []
  );
  const rows = Math.max(
    1,
    Math.min(
      20,
      typeof g.rows === "number" && Number.isInteger(g.rows) && g.rows > 0
        ? g.rows
        : cells.length
    )
  );
  const maxColLen = cells.reduce((max, row) => Math.max(max, row.length), 1);
  const cols = Math.max(
    1,
    Math.min(
      20,
      typeof g.cols === "number" && Number.isInteger(g.cols) && g.cols > 0
        ? g.cols
        : maxColLen
    )
  );

  const hl: Record<string, GridHighlight> = {};
  if (g.hl && typeof g.hl === "object" && !Array.isArray(g.hl)) {
    for (const [k, v] of Object.entries(g.hl as Record<string, unknown>)) {
      if (/^\d+,\d+$/.test(k.trim())) {
        hl[k.trim()] = normalizeGridHighlight(v);
      }
    }
  }

  const rowHeaders = Array.isArray(g.rowHeaders)
    ? g.rowHeaders.slice(0, rows).map((h) => String(h).slice(0, 40))
    : undefined;
  const colHeaders = Array.isArray(g.colHeaders)
    ? g.colHeaders.slice(0, cols).map((h) => String(h).slice(0, 40))
    : undefined;

  return {
    rows,
    cols,
    cells,
    ...(Object.keys(hl).length > 0 ? { hl } : {}),
    ...(typeof g.label === "string" && g.label.trim().length > 0
      ? { label: g.label.trim().slice(0, 80) }
      : {}),
    ...(rowHeaders && rowHeaders.length > 0 ? { rowHeaders } : {}),
    ...(colHeaders && colHeaders.length > 0 ? { colHeaders } : {}),
  };
}

function normalizeStepRecord(rawStep: unknown): unknown {
  if (!rawStep || typeof rawStep !== "object" || Array.isArray(rawStep)) {
    return rawStep;
  }
  const s = { ...(rawStep as Record<string, unknown>) };

  const optionalNullableKeys = [
    "badge",
    "varDeltas",
    "chartPoint",
    "pointers",
    "discardedRanges",
    "swapPair",
    "sortedRange",
    "output",
    "stack",
    "hl",
    "array",
    "grid",
    "linkedList",
    "treeState",
    "graphState",
    "recursionTree",
  ];
  for (const key of optionalNullableKeys) {
    if (s[key] === null) {
      delete s[key];
    }
  }

  if (s.hl && typeof s.hl === "object" && !Array.isArray(s.hl)) {
    const nextHl: Record<string, HighlightKind> = {};
    for (const [k, v] of Object.entries(s.hl as Record<string, unknown>)) {
      nextHl[k] = normalizeHighlightKind(v);
    }
    s.hl = nextHl;
  }

  if (s.grid !== undefined) {
    const normalizedGrid = normalizeGridRecord(s.grid);
    if (normalizedGrid) {
      s.grid = normalizedGrid;
    } else {
      delete s.grid;
    }
  }

  if (Array.isArray(s.stack)) {
    s.stack = s.stack
      .filter((frame) => typeof frame === "string" || typeof frame === "number")
      .map((frame) => String(frame).trim().slice(0, 120))
      .filter((frame) => frame.length > 0)
      .slice(0, 25);
  }

  if (s.currentIndex === undefined) s.currentIndex = null;
  if (s.activeRange === undefined) s.activeRange = null;
  if (s.bestRange === undefined) s.bestRange = null;

  if (typeof s.title === "string") s.title = s.title.slice(0, 80);
  if (typeof s.explanation === "string") s.explanation = s.explanation.slice(0, 600);

  s.eventType = normalizeEventType(s.eventType);

  if (s.badge && typeof s.badge === "object" && !Array.isArray(s.badge)) {
    const b = s.badge as Record<string, unknown>;
    s.badge = {
      text: typeof b.text === "string" ? b.text.slice(0, 60) : String(b.text ?? ""),
      color: normalizeColor(b.color),
    };
  }

  if (Array.isArray(s.pointers)) {
    s.pointers = s.pointers
      .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
      .slice(0, 6)
      .map((p) => ({
        name: typeof p.name === "string" ? p.name.slice(0, 20) : "ptr",
        index: typeof p.index === "number" ? Math.trunc(p.index) : 0,
        color: normalizeColor(p.color),
      }));
  }

  if (s.vars && typeof s.vars === "object" && !Array.isArray(s.vars)) {
    const nextVars: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(s.vars as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        nextVars[k] = v;
      } else if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
        nextVars[k] = Number(v);
      } else {
        nextVars[k] = null;
      }
    }
    s.vars = nextVars;
  }

  if (s.varDeltas && typeof s.varDeltas === "object" && !Array.isArray(s.varDeltas)) {
    const nextDeltas: Record<string, string> = {};
    for (const [k, v] of Object.entries(s.varDeltas as Record<string, unknown>)) {
      if (v !== null && v !== undefined) {
        nextDeltas[k] = String(v).slice(0, 40);
      }
    }
    s.varDeltas = nextDeltas;
  }

  if (s.chartPoint && typeof s.chartPoint === "object" && !Array.isArray(s.chartPoint)) {
    const cp = s.chartPoint as Record<string, unknown>;
    if (typeof cp.total !== "number" || typeof cp.res !== "number") {
      delete s.chartPoint;
    }
  }

  return s;
}

function stripLeadingCodeHtmlSpaces(rawHtml: string): string {
  const withoutOuter = rawHtml.replace(/^[\s\u00A0]+/, "");
  return withoutOuter.replace(/^(<span\b[^>]*>)[\s\u00A0]+/i, "$1");
}

function isBlankCodeHtml(html: string): boolean {
  return html.replace(/<[^>]+>/g, "").trim().length === 0;
}

function computeGcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function normalizeRawLlmConfig(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return raw;
  }

  const obj = { ...(raw as Record<string, unknown>) };

  if (obj.meta && typeof obj.meta === "object" && !Array.isArray(obj.meta)) {
    const meta = { ...(obj.meta as Record<string, unknown>) };
    if (typeof meta.template === "string") {
      const tpl = meta.template.trim().toLowerCase();
      if (tpl === "board" || tpl === "matrix" || tpl === "chessboard" || tpl === "2d-grid") {
        meta.template = "grid";
      } else if (tpl === "linkedlist" || tpl === "linked_list") {
        meta.template = "linked-list";
      } else if (tpl === "recursiontree" || tpl === "recursion_tree") {
        meta.template = "recursion-tree";
      } else if (tpl === "dp" || tpl === "dptable" || tpl === "dp_table") {
        meta.template = "dp-table";
      }
    }
    obj.meta = meta;
  }

  for (const key of ["chart", "labels", "presets", "inputArray", "defaultPreset"]) {
    if (obj[key] === null) {
      delete obj[key];
    }
  }

  if (Array.isArray(obj.code)) {
    const rawCodeArr = obj.code.slice(0, 100);
    const preNormalized = rawCodeArr.map((item, idx) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return null;
      }
      const rec = item as Record<string, unknown>;
      const cleanedHtml =
        typeof rec.html === "string"
          ? stripLeadingCodeHtmlSpaces(rec.html).slice(0, 500)
          : "";
      const isEmpty = isBlankCodeHtml(cleanedHtml);
      const rawIndent =
        !isEmpty && typeof rec.indent === "number" && Number.isFinite(rec.indent)
          ? Math.max(0, rec.indent)
          : 0;
      const lineNum =
        typeof rec.line === "number" && Number.isInteger(rec.line) && rec.line > 0
          ? rec.line
          : idx + 1;
      return { line: lineNum, rawIndent, html: isEmpty ? "" : cleanedHtml, isEmpty };
    });

    const nonEmptyItems = preNormalized.filter(
      (r): r is NonNullable<typeof r> => r !== null && !r.isEmpty
    );
    const nonEmptyPositives = nonEmptyItems
      .filter((r) => r.rawIndent > 0)
      .map((r) => Math.trunc(r.rawIndent));
    const maxRaw = nonEmptyPositives.length > 0 ? Math.max(...nonEmptyPositives) : 0;
    const gcd =
      nonEmptyPositives.length > 0
        ? nonEmptyPositives.reduce((acc, val) => computeGcd(acc, val), nonEmptyPositives[0]!)
        : 1;
    const scaleDivisor =
      maxRaw > 6 ? (gcd >= 2 ? gcd : Math.max(2, Math.min(...nonEmptyPositives))) : 1;

    const scaledNonEmpty = nonEmptyItems.map((r) =>
      Math.floor(r.rawIndent / Math.max(1, scaleDivisor))
    );
    const minLevel = scaledNonEmpty.length > 0 ? Math.min(...scaledNonEmpty) : 0;

    obj.code = preNormalized.map((r, idx) => {
      if (!r) return rawCodeArr[idx];
      if (r.isEmpty) {
        return { line: r.line, indent: 0, html: "" };
      }
      const level = Math.floor(r.rawIndent / Math.max(1, scaleDivisor)) - minLevel;
      return {
        line: r.line,
        indent: Math.max(0, Math.min(5, level)),
        html: r.html,
      };
    });
  }

  if (Array.isArray(obj.watchVars)) {
    obj.watchVars = obj.watchVars
      .filter((w): w is Record<string, unknown> => Boolean(w) && typeof w === "object")
      .slice(0, 6)
      .map((w) => ({
        name: typeof w.name === "string" ? w.name.slice(0, 30) : "var",
        sublabel: typeof w.sublabel === "string" ? w.sublabel.slice(0, 30) : "",
        color: normalizeColor(w.color),
        role:
          w.role === "current" ||
            w.role === "running" ||
            w.role === "best" ||
            w.role === "index" ||
            w.role === "custom"
            ? w.role
            : "custom",
      }));
  }

  if (Array.isArray(obj.steps)) {
    const normalizedSteps = obj.steps.slice(0, 300).map(normalizeStepRecord);
    obj.steps = normalizedSteps;
    if (obj.meta && typeof obj.meta === "object" && !Array.isArray(obj.meta)) {
      const meta = { ...(obj.meta as Record<string, unknown>) };
      const hasStepGrid = normalizedSteps.some(
        (st) => Boolean(st && typeof st === "object" && (st as Record<string, unknown>).grid)
      );
      const hasStepLinkedList = normalizedSteps.some(
        (st) => Boolean(st && typeof st === "object" && (st as Record<string, unknown>).linkedList)
      );
      const hasStepTree = normalizedSteps.some(
        (st) => Boolean(st && typeof st === "object" && (st as Record<string, unknown>).treeState)
      );
      const hasStepGraph = normalizedSteps.some(
        (st) => Boolean(st && typeof st === "object" && (st as Record<string, unknown>).graphState)
      );
      const hasStepRecTree = normalizedSteps.some(
        (st) => Boolean(st && typeof st === "object" && (st as Record<string, unknown>).recursionTree)
      );
      if (hasStepLinkedList && (meta.template === "generic" || meta.template === "array-scan")) {
        meta.template = "linked-list";
      } else if (hasStepTree && (meta.template === "generic" || meta.template === "recursion")) {
        meta.template = "tree";
      } else if (hasStepGraph && (meta.template === "generic" || meta.template === "array-scan")) {
        meta.template = "graph";
      } else if (hasStepRecTree && (meta.template === "generic" || meta.template === "recursion")) {
        meta.template = "recursion-tree";
      } else if (
        hasStepGrid &&
        (meta.template === "recursion" || meta.template === "generic")
      ) {
        meta.template = "grid";
      }
      obj.meta = meta;
    }
  }

  if (Array.isArray(obj.presets)) {
    obj.presets = obj.presets.slice(0, 6).map((preset) => {
      if (!preset || typeof preset !== "object" || Array.isArray(preset)) return preset;
      const p = { ...(preset as Record<string, unknown>) };
      if (Array.isArray(p.steps)) {
        p.steps = p.steps.slice(0, 200).map(normalizeStepRecord);
      }
      return p;
    });
  }

  return obj;
}

function validateAndParseLlmPayload(
  rawText: string,
  input: GenerateVisualizerInput
): VisualizerConfig {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFence(rawText));
  } catch {
    throw new GeneratorValidationError("LLM output was not valid JSON.");
  }

  const normalizedJson = normalizeRawLlmConfig(parsedJson);
  const validated = VisualizerConfigSchema.safeParse(normalizedJson);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const issueLocation = firstIssue?.path.join(".") || "root";
    throw new GeneratorValidationError(
      `LLM output failed VisualizerConfig validation at ${issueLocation}: ${
        firstIssue?.message ?? "invalid schema"
      }`
    );
  }

  const sanitized = attachRequestedInstructions(
    sanitizeConfigHtml(validated.data),
    input.instructions
  );
  return VisualizerConfigSchema.parse(sanitized);
}

export async function generateVisualizerConfig(
  input: GenerateVisualizerInput,
  deps: GeneratorDependencies = {}
): Promise<GenerateVisualizerResult> {
  const env = deps.env ?? process.env;
  const fetchFn = deps.fetchFn ?? fetch;

  // Step 1: Always run deterministic solver for N-Queens (zero tolerance for board/count hallucination)
  if (detectPattern(input.code) === "n-queens") {
    return {
      config: generateDeterministicConfig(input.code, input.language, input.instructions),
      mode: "fallback",
    };
  }

  // Step 2: Explicit fallback mode → try deterministic pattern, then real JS/Python execution tracer
  if (input.provider === "fallback") {
    if (detectPattern(input.code) !== null) {
      return {
        config: generateDeterministicConfig(input.code, input.language, input.instructions),
        mode: "fallback",
      };
    }
    const executed = await traceCodeExecution(input.code, input.language);
    if (executed) {
      return {
        config: VisualizerConfigSchema.parse(
          attachRequestedInstructions(executed.config, input.instructions)
        ),
        mode: "execution",
      };
    }
    return {
      config: generateDeterministicConfig(input.code, input.language, input.instructions),
      mode: "fallback",
    };
  }

  const detected = detectLlmProvider(env, input.provider);

  // Step 3: No LLM configured → deterministic pattern first, else real execution tracer
  if (!detected) {
    if (detectPattern(input.code) !== null) {
      return {
        config: generateDeterministicConfig(input.code, input.language, input.instructions),
        mode: "fallback",
      };
    }
    const executed = await traceCodeExecution(input.code, input.language);
    if (executed) {
      return {
        config: VisualizerConfigSchema.parse(
          attachRequestedInstructions(executed.config, input.instructions)
        ),
        mode: "execution",
      };
    }
    return {
      config: generateDeterministicConfig(input.code, input.language, input.instructions),
      mode: "fallback",
    };
  }

  // Step 4: Real Auto mode (no explicit provider and no mocked test fetchFn) prefers ground-truth
  // deterministic solvers and real execution tracing before invoking any LLM.
  if (!input.provider && !deps.fetchFn) {
    if (detectPattern(input.code) !== null) {
      return {
        config: generateDeterministicConfig(input.code, input.language, input.instructions),
        mode: "fallback",
      };
    }
    const executed = await traceCodeExecution(input.code, input.language);
    if (executed) {
      return {
        config: VisualizerConfigSchema.parse(
          attachRequestedInstructions(executed.config, input.instructions)
        ),
        mode: "execution",
      };
    }
  }

  // Step 5: Invoke LLM + Universal Invariant Validator + Repair Loop (max 2 repair attempts)
  let rawText: string;
  try {
    rawText = await requestLlmJson(
      detected.provider,
      detected.apiKey,
      input,
      env,
      fetchFn
    );
  } catch (err) {
    if (err instanceof ProviderTransientError && !input.provider) {
      if (detectPattern(input.code) !== null) {
        return {
          config: generateDeterministicConfig(input.code, input.language, input.instructions),
          mode: "fallback",
        };
      }
      const executed = await traceCodeExecution(input.code, input.language);
      if (executed) {
        return {
          config: VisualizerConfigSchema.parse(
            attachRequestedInstructions(executed.config, input.instructions)
          ),
          mode: "execution",
        };
      }
    }
    throw err;
  }

  let parsed = validateAndParseLlmPayload(rawText, input);

  const isQueenAlgorithm =
    parsed.meta.algorithm.toLowerCase().includes("queen") ||
    parsed.meta.title.toLowerCase().includes("queen");
  if (isQueenAlgorithm && !hasValidNQueensTrace(parsed.steps ?? [])) {
    const deterministicQueens = withVerification(
      sanitizeConfigHtml(
        attachRequestedInstructions(
          buildNQueensConfig(input.code, input.language),
          input.instructions
        )
      ),
      "deterministic",
      "Replaced invalid N-Queens LLM trace with deterministic solver"
    );
    return {
      config: VisualizerConfigSchema.parse(deterministicQueens),
      mode: "fallback",
    };
  }

  let invariantCheck = validateTraceInvariants(parsed);
  if (invariantCheck.valid) {
    return {
      config: withVerification(parsed, "llm-validated", "Verified against trace invariants"),
      mode: "llm",
    };
  }

  // Repair loop: up to 2 LLM repair attempts
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const repairUserPrompt =
      `Language: ${input.language}\nCode:\n${input.code}\n\n` +
      `Validation Errors:\n- ${invariantCheck.errors.slice(0, 12).join("\n- ")}\n\n` +
      `Invalid JSON:\n${JSON.stringify(parsed)}`;

    try {
      const repairedRaw = await requestLlmJson(
        detected.provider,
        detected.apiKey,
        input,
        env,
        fetchFn,
        {
          systemPrompt: TRACE_REPAIR_PROMPT,
          userPrompt: repairUserPrompt,
        }
      );
      parsed = validateAndParseLlmPayload(repairedRaw, input);
      invariantCheck = validateTraceInvariants(parsed);
      if (invariantCheck.valid) {
        return {
          config: withVerification(
            parsed,
            "llm-repaired",
            `Repaired on attempt ${attempt} and verified`
          ),
          mode: "llm",
        };
      }
    } catch {
      break;
    }
  }

  // Last-resort verified fallback if pattern or real execution succeeds
  if (detectPattern(input.code) !== null) {
    return {
      config: generateDeterministicConfig(input.code, input.language, input.instructions),
      mode: "fallback",
    };
  }
  if (!deps.fetchFn) {
    const executed = await traceCodeExecution(input.code, input.language);
    if (executed) {
      return {
        config: VisualizerConfigSchema.parse(
          attachRequestedInstructions(executed.config, input.instructions)
        ),
        mode: "execution",
      };
    }
  }

  throw new TraceInvariantError(
    `Could not generate verified trace: ${invariantCheck.errors.slice(0, 3).join("; ")}`,
    invariantCheck.errors
  );
}
