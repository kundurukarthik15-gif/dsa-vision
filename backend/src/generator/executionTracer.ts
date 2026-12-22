import vm from "node:vm";
import { spawn } from "node:child_process";
import {
  VisualizerConfigSchema,
  type CodeLine,
  type Color,
  type GridHighlight,
  type GridState,
  type Pointer,
  type Step,
  type TemplateType,
  type VisualizerConfig,
  type WatchVar,
} from "../../../shared/visualizerConfig.js";
import { validateTraceInvariants } from "../../../shared/traceValidator.js";
import type { SupportedLanguage } from "./traceGenerator.js";

export interface RawExecutionFrame {
  line: number;
  fn: string;
  locals: Record<string, unknown>;
  stack: string[];
  output: string[];
}

export interface ExecutionTraceResult {
  config: VisualizerConfig;
  runtime: "node-vm" | "python-settrace";
  rawSteps: number;
}

const WATCH_COLORS: readonly Color[] = ["sky", "amber", "emerald", "rose", "indigo", "slate"];
const MAX_CAPTURE_STEPS = 1200;
const MAX_FINAL_STEPS = 55;

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildCodeLines(rawCode: string): CodeLine[] {
  const rawLines = rawCode.replace(/\r\n/g, "\n").split("\n").slice(0, 100);
  const parsed = rawLines.map((lineText, idx) => {
    const expanded = lineText.replace(/\t/g, "    ");
    const stripped = expanded.replace(/^\s+/, "");
    const leadingSpaces = expanded.length - stripped.length;
    return {
      line: idx + 1,
      rawSpaces: stripped.length === 0 ? 0 : leadingSpaces,
      html: stripped.length === 0 ? "" : escapeHtml(stripped),
      isEmpty: stripped.length === 0,
    };
  });

  const nonEmpty = parsed.filter((p) => !p.isEmpty && p.rawSpaces > 0);
  const unit = nonEmpty.length > 0 ? Math.min(4, Math.min(...nonEmpty.map((p) => p.rawSpaces))) : 4;
  return parsed.map((p) => ({
    line: p.line,
    indent: p.isEmpty ? 0 : Math.max(0, Math.min(5, Math.floor(p.rawSpaces / Math.max(1, unit)))),
    html: p.html,
  }));
}

function parseEntrypointMeta(
  rawCode: string,
  language: SupportedLanguage
): { fnName: string; params: string[]; isClassMethod: boolean } | null {
  if (language === "python") {
    const classMatch = /class\s+Solution[\s\S]*?def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)/.exec(rawCode);
    if (classMatch?.[1]) {
      const params = (classMatch[2] ?? "")
        .split(",")
        .map((p) => p.trim().split(":")[0]?.split("=")[0]?.trim() ?? "")
        .filter((p) => p.length > 0 && p !== "self");
      return { fnName: classMatch[1], params, isClassMethod: true };
    }
    const fnMatch = /^\s*def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)/m.exec(rawCode);
    if (fnMatch?.[1]) {
      const params = (fnMatch[2] ?? "")
        .split(",")
        .map((p) => p.trim().split(":")[0]?.split("=")[0]?.trim() ?? "")
        .filter((p) => p.length > 0);
      return { fnName: fnMatch[1], params, isClassMethod: false };
    }
    return null;
  }

  const fnMatch = /function\s+([a-zA-Z_$][\w$]*)\s*\(([^)]*)\)/.exec(rawCode);
  if (fnMatch?.[1]) {
    const params = (fnMatch[2] ?? "")
      .split(",")
      .map((p) => p.trim().split("=")[0]?.trim() ?? "")
      .filter((p) => p.length > 0);
    return { fnName: fnMatch[1], params, isClassMethod: false };
  }
  const arrowMatch = /(?:const|let|var)\s+([a-zA-Z_$][\w$]*)\s*=\s*(?:\(([^)]*)\)|([a-zA-Z_$][\w$]*))\s*=>/.exec(
    rawCode
  );
  if (arrowMatch?.[1]) {
    const rawParams = arrowMatch[2] ?? arrowMatch[3] ?? "";
    const params = rawParams
      .split(",")
      .map((p) => p.trim().split("=")[0]?.trim() ?? "")
      .filter((p) => p.length > 0);
    return { fnName: arrowMatch[1], params, isClassMethod: false };
  }
  return null;
}

function buildSampleArguments(rawCode: string, params: string[]): unknown[] {
  const lower = rawCode.toLowerCase();
  const isSearch = lower.includes("binary") || (lower.includes("mid") && lower.includes("target"));
  const isTwoSum = lower.includes("twosum") || lower.includes("two_sum");
  const isSort = lower.includes("sort") || lower.includes("swap");
  const isPalindrome = lower.includes("palindrome");

  return params.map((param) => {
    const p = param.toLowerCase();
    if (p === "n" || p === "k" || p === "size" || p === "rows" || p === "cols") {
      if (lower.includes("fib")) return 5;
      if (lower.includes("fact")) return 4;
      if (p === "k") return 3;
      return 4;
    }
    if (p === "m") return 3;
    if (p === "target" || p === "x" || p === "val" || p === "key") {
      if (isTwoSum) return 9;
      if (isSearch) return 7;
      return 5;
    }
    if (p === "s" || p === "str" || p === "text" || p === "word") {
      return isPalindrome ? "racecar" : "abcb";
    }
    if (p === "grid" || p === "matrix" || p === "board" || p === "dp" || p === "mat") {
      return [
        [1, 3, 1],
        [1, 5, 1],
        [4, 2, 1],
      ];
    }
    if (p === "nums" || p === "arr" || p === "array" || p === "a" || p === "list") {
      if (isSearch) return [1, 3, 5, 7, 9, 11];
      if (isTwoSum) return [2, 7, 11, 15];
      if (isSort) return [5, 2, 8, 1, 4];
      return [3, 1, 4, 2, 5];
    }
    if (params.length === 1) {
      return [3, 1, 4, 2, 5];
    }
    return 4;
  });
}

function extractJsVarNames(rawCode: string): string[] {
  const names = new Set<string>();
  const declRegex = /\b(?:let|const|var)\s+([a-zA-Z_$][\w$]*)/g;
  let match: RegExpExecArray | null;
  while ((match = declRegex.exec(rawCode)) !== null) {
    if (match[1] && !match[1].startsWith("__")) {
      names.add(match[1]);
    }
  }
  const paramRegex = /function\s+[a-zA-Z_$][\w$]*\s*\(([^)]*)\)/g;
  while ((match = paramRegex.exec(rawCode)) !== null) {
    for (const p of (match[1] ?? "").split(",")) {
      const clean = p.trim().split("=")[0]?.trim();
      if (clean && /^[a-zA-Z_$][\w$]*$/.test(clean)) {
        names.add(clean);
      }
    }
  }
  return Array.from(names).slice(0, 16);
}

function instrumentJsLines(rawCode: string, varNames: string[]): string {
  const snapshotEntries = varNames
    .map((v) => `${v}: typeof ${v} !== "undefined" ? ${v} : undefined`)
    .join(", ");
  const snapshotExpr = `(() => ({ ${snapshotEntries} }))`;
  const lines = rawCode.replace(/\r\n/g, "\n").split("\n");

  const instrumented = lines.map((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();
    if (
      trimmed.length === 0 ||
      trimmed.startsWith("//") ||
      trimmed.startsWith("/*") ||
      trimmed.startsWith("*") ||
      trimmed === "{" ||
      trimmed === "}" ||
      trimmed === "};" ||
      trimmed.startsWith("else") ||
      trimmed.startsWith("function ") ||
      trimmed.startsWith("class ")
    ) {
      return rawLine;
    }

    if (/^(?:for|while)\s*\(/.test(trimmed) && trimmed.endsWith("{")) {
      return `${rawLine} __guard(); __trace(${lineNum}, ${snapshotExpr}());`;
    }

    if (trimmed.startsWith("return ") || trimmed === "return;" || trimmed === "return") {
      return `__trace(${lineNum}, ${snapshotExpr}()); ${rawLine}`;
    }

    if (trimmed.endsWith(";")) {
      return `${rawLine} __trace(${lineNum}, ${snapshotExpr}());`;
    }

    return rawLine;
  });

  return instrumented.join("\n");
}

export async function executeJavaScriptTrace(
  rawCode: string
): Promise<RawExecutionFrame[] | null> {
  if (
    /\b(?:require|import|process|eval|Function|fetch|XMLHttpRequest|WebSocket|Buffer)\b/.test(
      rawCode
    )
  ) {
    return null;
  }

  const varNames = extractJsVarNames(rawCode);
  const instrumented = instrumentJsLines(rawCode, varNames);
  const entry = parseEntrypointMeta(rawCode, "javascript");
  const argsJson = entry ? JSON.stringify(buildSampleArguments(rawCode, entry.params)) : "[]";

  const frames: RawExecutionFrame[] = [];
  const logs: string[] = [];
  let steps = 0;

  function cloneVal(val: unknown, depth = 0): unknown {
    if (depth > 3) return null;
    if (val === null || val === undefined) return null;
    if (typeof val === "number") return Number.isFinite(val) ? val : null;
    if (typeof val === "boolean") return val ? 1 : 0;
    if (typeof val === "string") return val.slice(0, 32);
    if (Array.isArray(val)) {
      return val.slice(0, 20).map((item) => cloneVal(item, depth + 1));
    }
    return undefined;
  }

  const sandbox = {
    __guard: () => {
      steps += 1;
      if (steps > MAX_CAPTURE_STEPS) {
        throw new Error("Execution step limit exceeded");
      }
    },
    __trace: (line: number, rawLocals: Record<string, unknown>) => {
      steps += 1;
      if (steps > MAX_CAPTURE_STEPS) {
        throw new Error("Execution step limit exceeded");
      }
      const locals: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawLocals)) {
        const cloned = cloneVal(v);
        if (cloned !== undefined) {
          locals[k] = cloned;
        }
      }
      frames.push({
        line,
        fn: entry?.fnName ?? "main",
        locals,
        stack: entry ? [`${entry.fnName}()`] : [],
        output: logs.slice(-5),
      });
    },
    console: {
      log: (...items: unknown[]) => {
        logs.push(items.map((x) => String(x)).join(" ").slice(0, 120));
      },
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
  };

  const invocation = entry
    ? `\nif (typeof ${entry.fnName} === "function") { const __ret = ${entry.fnName}(...${argsJson}); if (__ret !== undefined) console.log(typeof __ret === "object" ? JSON.stringify(__ret) : String(__ret)); }`
    : "";

  try {
    const context = vm.createContext(sandbox);
    vm.runInContext(`${instrumented}\n${invocation}`, context, {
      timeout: 1800,
    });
  } catch {
    return frames.length > 0 ? frames : null;
  }

  return frames.length > 0 ? frames : null;
}

const PYTHON_HARNESS = `
import sys, json, io

payload = json.loads(sys.stdin.read())
user_code = payload["code"]
entry = payload.get("entry")
args = payload.get("args", [])
MAX_STEPS = ${MAX_CAPTURE_STEPS}

frames = []
call_stack = []
stdout_buf = io.StringIO()

def serialize_val(v, depth=0):
    if depth > 3:
        return None
    if v is None:
        return None
    if isinstance(v, bool):
        return 1 if v else 0
    if isinstance(v, (int, float)):
        if v != v or v == float("inf") or v == float("-inf"):
            return None
        return v
    if isinstance(v, str):
        return v[:32]
    if isinstance(v, (list, tuple)):
        out = []
        for item in v[:20]:
            sv = serialize_val(item, depth + 1)
            if sv is not None or item is None:
                out.append(sv)
        return out
    return "__SKIP__"

def snapshot_locals(f_locals):
    out = {}
    for k, v in list(f_locals.items())[:20]:
        if k.startswith("_") or k == "self":
            continue
        sv = serialize_val(v)
        if sv != "__SKIP__":
            out[k] = sv
    return out

def tracer(frame, event, arg):
    if frame.f_code.co_filename != "<user_code>":
        return tracer
    if len(frames) >= MAX_STEPS:
        raise RuntimeError("Execution step limit exceeded")
    if event == "call":
        fn = frame.f_code.co_name
        if fn != "<module>":
            call_stack.append(fn)
    elif event == "line":
        cur_out = [ln[:120] for ln in stdout_buf.getvalue().splitlines()[-5:]]
        frames.append({
            "line": frame.f_lineno,
            "fn": frame.f_code.co_name,
            "locals": snapshot_locals(frame.f_locals),
            "stack": [f"{name}()" for name in call_stack[-10:]],
            "output": cur_out,
        })
    elif event == "return":
        fn = frame.f_code.co_name
        if fn != "<module>" and call_stack:
            call_stack.pop()
    return tracer

safe_builtins = {
    "range": range, "len": len, "int": int, "float": float, "str": str,
    "bool": bool, "list": list, "dict": dict, "set": set, "tuple": tuple,
    "min": min, "max": max, "sum": sum, "abs": abs, "sorted": sorted,
    "enumerate": enumerate, "zip": zip, "any": any, "all": all,
    "reversed": reversed, "round": round, "pow": pow, "divmod": divmod,
    "ord": ord, "chr": chr, "isinstance": isinstance, "type": type,
    "print": lambda *a, **kw: print(*a, file=stdout_buf, **kw),
    "ValueError": ValueError, "TypeError": TypeError, "IndexError": IndexError,
    "KeyError": KeyError, "RuntimeError": RuntimeError,
}

ns = {"__builtins__": safe_builtins}
try:
    compiled = compile(user_code, "<user_code>", "exec")
    sys.settrace(tracer)
    exec(compiled, ns, ns)
    has_fn_call = any(f.get("fn") != "<module>" for f in frames)
    if not has_fn_call and entry:
        frames = [f for f in frames if f.get("fn") != "<module>"]
        fn_name = entry["fnName"]
        if entry.get("isClassMethod") and "Solution" in ns:
            inst = ns["Solution"]()
            ret = getattr(inst, fn_name)(*args)
            if ret is not None:
                print(ret, file=stdout_buf)
        elif fn_name in ns and callable(ns[fn_name]):
            ret = ns[fn_name](*args)
            if ret is not None:
                print(ret, file=stdout_buf)
    sys.settrace(None)
except Exception:
    sys.settrace(None)

if frames:
    final_out = [ln[:120] for ln in stdout_buf.getvalue().splitlines()[-5:]]
    if final_out:
        frames[-1]["output"] = final_out

print(json.dumps(frames))
`;

async function runPythonBinary(bin: string, stdinJson: string): Promise<RawExecutionFrame[] | null> {
  return new Promise((resolve) => {
    const child = spawn(bin, ["-c", PYTHON_HARNESS], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        resolve(null);
      }
    }, 3000);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < 1_000_000) {
        stdout += chunk.toString("utf8");
      }
    });
    child.on("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    });
    child.on("close", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout.trim()) as RawExecutionFrame[];
        resolve(Array.isArray(parsed) && parsed.length > 0 ? parsed : null);
      } catch {
        resolve(null);
      }
    });

    child.stdin.write(stdinJson);
    child.stdin.end();
  });
}

export async function executePythonTrace(rawCode: string): Promise<RawExecutionFrame[] | null> {
  if (/\b(?:import\s+os|import\s+sys|import\s+subprocess|open\s*\(|__import__)\b/.test(rawCode)) {
    return null;
  }
  const entry = parseEntrypointMeta(rawCode, "python");
  const args = entry ? buildSampleArguments(rawCode, entry.params) : [];
  const stdinJson = JSON.stringify({ code: rawCode, entry, args });

  const bins = process.platform === "win32" ? ["python", "python3"] : ["python3", "python"];
  for (const bin of bins) {
    const res = await runPythonBinary(bin, stdinJson);
    if (res && res.length > 0) {
      return res;
    }
  }
  return null;
}

function isNumericArray(val: unknown): val is number[] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.length <= 50 &&
    val.every((x) => typeof x === "number" && Number.isFinite(x))
  );
}

function is2DGrid(val: unknown): val is unknown[][] {
  return (
    Array.isArray(val) &&
    val.length >= 2 &&
    val.length <= 20 &&
    val.every((row) => Array.isArray(row) && row.length >= 2 && row.length <= 20)
  );
}

function pickPrimaryGrid(frames: RawExecutionFrame[]): string | null {
  const counts = new Map<string, number>();
  for (const f of frames) {
    for (const [k, v] of Object.entries(f.locals)) {
      if (is2DGrid(v)) {
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
  }
  let best: string | null = null;
  let maxC = 0;
  for (const [k, c] of counts) {
    if (c > maxC) {
      maxC = c;
      best = k;
    }
  }
  return best;
}

function pickPrimaryArray(frames: RawExecutionFrame[]): string | null {
  const counts = new Map<string, number>();
  for (const f of frames) {
    for (const [k, v] of Object.entries(f.locals)) {
      if (isNumericArray(v)) {
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
  }
  const preferred = ["nums", "arr", "array", "list", "a"];
  for (const p of preferred) {
    if (counts.has(p)) return p;
  }
  let best: string | null = null;
  let maxC = 0;
  for (const [k, c] of counts) {
    if (c > maxC) {
      maxC = c;
      best = k;
    }
  }
  return best;
}

function pickWatchVars(frames: RawExecutionFrame[]): WatchVar[] {
  const seen = new Map<string, Set<number | null>>();
  for (const f of frames) {
    for (const [k, v] of Object.entries(f.locals)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        if (!seen.has(k)) seen.set(k, new Set());
        seen.get(k)!.add(v);
      }
    }
  }
  const sorted = Array.from(seen.entries())
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5);

  if (sorted.length === 0) {
    return [{ name: "step", sublabel: "executed", color: "sky", role: "custom" }];
  }

  return sorted.map(([name], idx) => ({
    name: name.slice(0, 30),
    sublabel: name === "res" || name === "ans" ? "result" : "var",
    color: WATCH_COLORS[idx % WATCH_COLORS.length]!,
    role:
      name === "res" || name === "ans" || name === "count"
        ? "best"
        : name === "total" || name === "cur" || name === "curr"
        ? "running"
        : name === "i" || name === "j" || name === "row"
        ? "index"
        : "custom",
  }));
}

function condenseFrames(frames: RawExecutionFrame[]): RawExecutionFrame[] {
  if (frames.length <= MAX_FINAL_STEPS) return frames;
  const result: RawExecutionFrame[] = [frames[0]!];
  const stride = (frames.length - 2) / (MAX_FINAL_STEPS - 2);
  for (let i = 1; i < MAX_FINAL_STEPS - 1; i += 1) {
    result.push(frames[Math.floor(i * stride)]!);
  }
  result.push(frames[frames.length - 1]!);
  return result;
}

function detectSwappedIndices(prevArr: number[], currArr: number[]): [number, number] | undefined {
  if (prevArr.length !== currArr.length) return undefined;
  const diffs: number[] = [];
  for (let i = 0; i < prevArr.length; i += 1) {
    if (prevArr[i] !== currArr[i]) diffs.push(i);
  }
  if (diffs.length === 2) {
    const [a, b] = diffs as [number, number];
    if (prevArr[a] === currArr[b] && prevArr[b] === currArr[a]) {
      return [a, b];
    }
  }
  return undefined;
}

function isArrayNonDecreasing(arr: number[]): boolean {
  for (let i = 0; i < arr.length - 1; i += 1) {
    if ((arr[i] ?? 0) > (arr[i + 1] ?? 0)) return false;
  }
  return true;
}

function classifyExecutionTemplate(
  frames: RawExecutionFrame[],
  gridKey: string | null,
  arrayKey: string | null,
  watchNames: string[]
): TemplateType {
  if (gridKey) return "grid";
  const maxDepth = frames.reduce((m, f) => Math.max(m, f.stack.length), 0);
  if (maxDepth > 1) return "recursion";

  if (arrayKey) {
    const hasLoHi =
      (watchNames.includes("lo") || watchNames.includes("low")) &&
      (watchNames.includes("hi") || watchNames.includes("high"));
    if (hasLoHi && watchNames.includes("mid")) return "search";

    const hasLeftRight =
      (watchNames.includes("left") || watchNames.includes("l")) &&
      (watchNames.includes("right") || watchNames.includes("r"));
    if (hasLeftRight) return "two-pointer";

    const arrays = frames
      .map((f) => f.locals[arrayKey])
      .filter(isNumericArray);
    if (arrays.length >= 2) {
      const first = arrays[0]!;
      const last = arrays[arrays.length - 1]!;
      const mutated = arrays.some((a) => a.some((v, idx) => v !== first[idx]));
      if (mutated && isArrayNonDecreasing(last)) {
        return "sort";
      }
    }
    return "array-scan";
  }

  return "generic";
}

function buildGridSnapshot(
  rawGrid: unknown[][],
  prevGrid: unknown[][] | null,
  labelName: string
): GridState {
  const rows = rawGrid.length;
  const cols = rawGrid[0]?.length ?? 1;
  const cells: (string | null)[][] = [];
  const hl: Record<string, GridHighlight> = {};

  for (let r = 0; r < rows; r += 1) {
    const rowArr: (string | null)[] = [];
    for (let c = 0; c < cols; c += 1) {
      const val = rawGrid[r]?.[c];
      const str = val === null || val === undefined ? null : String(val);
      rowArr.push(str);
      if (prevGrid && prevGrid[r]?.[c] !== val) {
        hl[`${r},${c}`] = "current";
      }
    }
    cells.push(rowArr);
  }

  return {
    rows,
    cols,
    cells,
    ...(Object.keys(hl).length > 0 ? { hl } : {}),
    label: labelName.slice(0, 80),
  };
}

export async function traceCodeExecution(
  rawCode: string,
  language: SupportedLanguage
): Promise<ExecutionTraceResult | null> {
  const rawFrames =
    language === "javascript"
      ? await executeJavaScriptTrace(rawCode)
      : await executePythonTrace(rawCode);

  if (!rawFrames || rawFrames.length === 0) {
    return null;
  }

  const code = buildCodeLines(rawCode);
  const validLineSet = new Set(
    code.filter((c) => c.html.trim().length > 0).map((c) => c.line)
  );
  const filteredFrames = rawFrames.filter((f) => validLineSet.has(f.line));
  if (filteredFrames.length === 0) {
    return null;
  }

  const frames = condenseFrames(filteredFrames);
  const gridKey = pickPrimaryGrid(frames);
  const arrayKey = pickPrimaryArray(frames);
  const watchVars = pickWatchVars(frames);
  const watchNames = watchVars.map((w) => w.name);
  const template = classifyExecutionTemplate(frames, gridKey, arrayKey, watchNames);
  const entry = parseEntrypointMeta(rawCode, language);

  const initialArr = arrayKey
    ? (frames.find((f) => isNumericArray(f.locals[arrayKey]))?.locals[arrayKey] as number[] | undefined) ?? []
    : [];

  let prevArr = [...initialArr];
  let prevGrid: unknown[][] | null = null;
  let prevVars: Record<string, number | null> = {};

  const steps: Step[] = frames.map((frame, idx) => {
    const vars: Record<string, number | null> = {};
    const varDeltas: Record<string, string> = {};
    for (const w of watchVars) {
      const raw = w.name === "step" ? idx + 1 : frame.locals[w.name];
      const val = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
      vars[w.name] = val;
      if (idx > 0 && val !== null && prevVars[w.name] !== val) {
        varDeltas[w.name] = `→ ${val}`;
      }
    }
    prevVars = vars;

    const rawArr = arrayKey ? frame.locals[arrayKey] : undefined;
    const currArr = isNumericArray(rawArr) && rawArr.length === initialArr.length ? rawArr : undefined;
    const swapPair =
      template === "sort" && currArr ? detectSwappedIndices(prevArr, currArr) : undefined;
    if (currArr) {
      prevArr = [...currArr];
    }

    const pointers: Pointer[] = [];
    if (template === "search" || template === "two-pointer") {
      const ptrNames =
        template === "search" ? ["lo", "low", "mid", "hi", "high"] : ["left", "l", "right", "r"];
      ptrNames.forEach((pName, pIdx) => {
        const val = frame.locals[pName];
        if (
          typeof val === "number" &&
          Number.isInteger(val) &&
          val >= 0 &&
          val < prevArr.length
        ) {
          pointers.push({
            name: pName,
            index: val,
            color: WATCH_COLORS[pIdx % WATCH_COLORS.length]!,
          });
        }
      });
    }

    const rawGridVal = gridKey ? frame.locals[gridKey] : undefined;
    const grid =
      template === "grid" && is2DGrid(rawGridVal)
        ? buildGridSnapshot(rawGridVal, prevGrid, `${gridKey} (${rawGridVal.length}×${rawGridVal[0]?.length ?? 0})`)
        : undefined;
    if (rawGridVal && is2DGrid(rawGridVal)) {
      prevGrid = rawGridVal;
    }

    const activeIdxName = watchNames.find((n) => ["i", "j", "idx", "index", "mid"].includes(n));
    const idxVal = activeIdxName ? vars[activeIdxName] : null;
    const currentIndex =
      typeof idxVal === "number" && Number.isInteger(idxVal) && idxVal >= 0 && idxVal < prevArr.length
        ? idxVal
        : null;

    const isLast = idx === frames.length - 1;
    const summaryParts = Object.entries(vars)
      .filter(([, v]) => v !== null)
      .slice(0, 3)
      .map(([k, v]) => `<code>${k} = ${v}</code>`);
    const summaryText =
      summaryParts.length > 0 ? ` State: ${summaryParts.join(", ")}.` : "";

    return {
      line: frame.line,
      title:
        idx === 0
          ? "Start Execution"
          : isLast
          ? "Execution Complete"
          : swapPair
          ? `Swap Indices ${swapPair[0]} & ${swapPair[1]}`
          : `Execute Line ${frame.line}`,
      explanation: `Executed line <code>${frame.line}</code> in <code>${escapeHtml(frame.fn)}</code>.${summaryText}`,
      badge: {
        text: isLast ? "DONE" : `LINE ${frame.line}`,
        color: isLast ? "emerald" : swapPair ? "rose" : "sky",
      },
      vars,
      ...(Object.keys(varDeltas).length > 0 ? { varDeltas } : {}),
      currentIndex,
      activeRange: null,
      bestRange: null,
      ...(currArr && template === "sort" ? { array: [...currArr] } : {}),
      ...(swapPair ? { swapPair } : {}),
      ...(pointers.length > 0 ? { pointers } : {}),
      ...(grid ? { grid } : {}),
      ...(frame.stack.length > 0 && template === "recursion" ? { stack: frame.stack } : {}),
      ...(frame.output.length > 0 ? { output: frame.output } : {}),
      eventType: idx === 0 ? "init" : isLast ? "done" : swapPair ? "swap" : "loop",
    };
  });

  const config: VisualizerConfig = {
    meta: {
      title: `${entry?.fnName ?? "Algorithm"} Execution Visualizer`,
      algorithm: `${(entry?.fnName ?? "custom").toLowerCase()}-executed`,
      functionName: entry?.fnName ?? "main",
      language,
      timeComplexity: "Runtime Trace",
      spaceComplexity: "Runtime Trace",
      template,
      verification: {
        source: "execution",
        verified: true,
        note:
          language === "javascript"
            ? "Verified via Node VM execution"
            : "Verified via Python sys.settrace",
      },
    },
    code,
    watchVars,
    inputArray: template === "grid" || template === "recursion" ? [] : initialArr,
    steps,
  };

  const parsed = VisualizerConfigSchema.safeParse(config);
  if (!parsed.success) {
    return null;
  }

  const check = validateTraceInvariants(parsed.data);
  if (!check.valid) {
    return null;
  }

  return {
    config: parsed.data,
    runtime: language === "javascript" ? "node-vm" : "python-settrace",
    rawSteps: rawFrames.length,
  };
}
