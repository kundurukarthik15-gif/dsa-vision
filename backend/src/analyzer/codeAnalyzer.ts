import vm from "node:vm";
import { spawn } from "node:child_process";
import {
  AnalysisSchema,
  type CodeAnalysis,
  type ConfirmedError,
  type SupportedCodeLanguage,
  type SuspectedIssue,
} from "../../../shared/analysisSchema.js";
import {
  callConfiguredLlm,
  detectLlmProvider,
  stripJsonCodeFence,
  type GeneratorDependencies,
} from "../generator/traceGenerator.js";

const ANALYZE_PROMPT = `You are a strict DSA static analyzer and complexity reviewer.
Return ONLY valid JSON matching:
{
  "suspectedIssues": [{ "line"?: number, "message": string, "reason": string, "confidence": "low"|"medium"|"high" }],
  "complexity": { "time": string, "space": string, "explanation": string },
  "edgeCases": string[],
  "algorithmSummary": string
}
Be concise and strictly grounded in the pasted code.`;

const PYTHON_SYNTAX_SCRIPT = `
import ast, json, sys
code = sys.stdin.read()
try:
    ast.parse(code)
    print(json.dumps({"ok": True}))
except SyntaxError as e:
    print(json.dumps({"ok": False, "line": int(e.lineno or 1), "message": str(e.msg or "Invalid Python syntax")}))
except Exception as e:
    print(json.dumps({"ok": False, "line": 1, "message": str(e)}))
`;

async function checkPythonSyntax(code: string): Promise<ConfirmedError[]> {
  const bins = process.platform === "win32" ? ["python", "python3"] : ["python3", "python"];

  for (const bin of bins) {
    const res = await new Promise<{ available: boolean; errors: ConfirmedError[] }>((resolve) => {
      const child = spawn(bin, ["-c", PYTHON_SYNTAX_SCRIPT], {
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "";
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          child.kill();
          resolve({ available: false, errors: [] });
        }
      }, 2000);

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.on("error", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ available: false, errors: [] });
        }
      });
      child.on("close", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          const parsed = JSON.parse(stdout.trim()) as {
            ok?: boolean;
            line?: number;
            message?: string;
          };
          if (parsed.ok === false) {
            resolve({
              available: true,
              errors: [
                {
                  line: Math.max(1, Number(parsed.line ?? 1)),
                  message: parsed.message || "Invalid Python syntax",
                  severity: "error",
                },
              ],
            });
            return;
          }
          if (parsed.ok === true) {
            resolve({ available: true, errors: [] });
            return;
          }
          resolve({ available: false, errors: [] });
        } catch {
          resolve({ available: false, errors: [] });
        }
      });

      child.stdin.write(code);
      child.stdin.end();
    });

    if (res.available) {
      return res.errors;
    }
  }

  return checkBracketBalance(code);
}

function checkJavaScriptSyntax(code: string): ConfirmedError[] {
  try {
    // Strip simple TS type annotations on function signatures only if needed? No —
    // standard JS snippets parse directly with vm.Script without executing code.
    new vm.Script(code, { filename: "user-code.js" });
    return [];
  } catch (err) {
    const errObj = err as Error & { lineNumber?: number };
    const stackMatch = /:(\d+)/.exec(errObj.stack ?? "");
    const lineNum = stackMatch?.[1] ? Math.max(1, Number(stackMatch[1])) : 1;
    return [
      {
        line: lineNum,
        message: errObj.message || "Invalid JavaScript syntax",
        severity: "error",
      },
    ];
  }
}

function checkBracketBalance(code: string): ConfirmedError[] {
  const stack: Array<{ ch: string; line: number }> = [];
  const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const closing: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const lines = code.replace(/\r\n/g, "\n").split("\n");

  for (let i = 0; i < lines.length; i += 1) {
    const lineStr = lines[i] ?? "";
    let inQuote: string | null = null;
    for (let j = 0; j < lineStr.length; j += 1) {
      const ch = lineStr[j]!;
      const prev = lineStr[j - 1];
      if (inQuote) {
        if (ch === inQuote && prev !== "\\") inQuote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        inQuote = ch;
        continue;
      }
      if (pairs[ch]) {
        stack.push({ ch, line: i + 1 });
      } else if (closing[ch]) {
        const top = stack.pop();
        if (!top || top.ch !== closing[ch]) {
          return [
            {
              line: i + 1,
              message: `Unmatched '${ch}'`,
              severity: "error",
            },
          ];
        }
      }
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1]!;
    return [
      {
        line: unclosed.line,
        message: `Unclosed '${unclosed.ch}'`,
        severity: "error",
      },
    ];
  }
  return [];
}

function buildDeterministicInsights(
  code: string,
  language: SupportedCodeLanguage
): Omit<CodeAnalysis, "language" | "syntaxValid" | "confirmedErrors"> {
  const lower = code.toLowerCase();
  const lines = code.replace(/\r\n/g, "\n").split("\n");
  const suspectedIssues: SuspectedIssue[] = [];

  // Heuristic checks grounded in code lines
  const arrZeroIdx = lines.findIndex((l) => /\[\s*0\s*\]/.test(l));
  if (arrZeroIdx >= 0 && !/len\s*\([^)]+\)\s*==\s*0|\.length\s*===?\s*0|not\s+nums|!\s*nums/.test(lower)) {
    suspectedIssues.push({
      line: arrZeroIdx + 1,
      message: "Direct index [0] access without an explicit empty-input guard",
      reason: "An empty array or string will throw an IndexError or read undefined.",
      confidence: "medium",
    });
  }

  const midLineIdx = lines.findIndex((l) => /\(\s*(?:lo|low|left|l)\s*\+\s*(?:hi|high|right|r)\s*\)\s*(?:\/|\/\/)/.test(l));
  if (midLineIdx >= 0 && (language === "java" || language === "c" || language === "cpp")) {
    suspectedIssues.push({
      line: midLineIdx + 1,
      message: "Midpoint calculation (lo + hi) / 2 may overflow 32-bit integers",
      reason: "Prefer lo + (hi - lo) / 2 for very large indices in typed integer languages.",
      confidence: "high",
    });
  }

  const recLineIdx = lines.findIndex((l) => /\b(?:def|function)\s+([a-zA-Z_]\w*)/.test(l));
  if (recLineIdx >= 0) {
    const fnMatch = /\b(?:def|function)\s+([a-zA-Z_]\w*)/.exec(lines[recLineIdx] ?? "");
    const fnName = fnMatch?.[1];
    if (fnName && lines.slice(recLineIdx + 1).some((l) => new RegExp(`\\b${fnName}\\s*\\(`).test(l))) {
      const hasBaseReturn = /\bif\b[\s\S]{0,80}\breturn\b/.test(lower);
      if (!hasBaseReturn) {
        suspectedIssues.push({
          line: recLineIdx + 1,
          message: `Recursive function "${fnName}" has no clear conditional base-case return`,
          reason: "Missing or unreachable base case can cause infinite recursion / stack overflow.",
          confidence: "high",
        });
      }
    }
  }

  const loopLines = lines.filter((l) => /\b(?:for|while)\b/.test(l)).length;
  const usesAuxStruct = /\b(?:set\s*\(|new\s+Set|new\s+Map|dict\s*\(|\[\]\s*\*|dp\s*=|\[\s*\]\s*for)/.test(
    lower
  );

  let time = "O(1)";
  let space = "O(1)";
  let explanation = "Constant work with fixed scalar variables.";
  let algorithmSummary = "Executes a constant-time computation over local variables.";
  const edgeCases = [
    "Empty input (`[]` or `\"\"`)",
    "Single-element input",
  ];

  if (lower.includes("totalnqueens") || lower.includes("solvenqueens") || lower.includes("n_queens") || lower.includes("nqueens")) {
    time = "O(n!)";
    space = "O(n)";
    explanation = "Backtracking explores at most n choices in row 0, n-1 in row 1, etc.; recursion stack and conflict sets scale linearly with n.";
    algorithmSummary = "Backtracking N-Queens solver placing one queen per row while pruning column and diagonal conflicts.";
    edgeCases.push("n = 1 (1 solution), n = 2 or 3 (0 solutions)");
  } else if (lower.includes("binarysearch") || lower.includes("binary_search") || (/\bmid\b/.test(lower) && /\/\/\s*2|>>\s*1|math\.floor/.test(lower))) {
    time = "O(log n)";
    space = "O(1)";
    explanation = "Each loop iteration halves the [lo, hi] search interval using constant auxiliary variables.";
    algorithmSummary = "Binary search narrowing a sorted search range by comparing the midpoint against target.";
    edgeCases.push("Target absent from array", "Duplicate elements or single-element array");
  } else if (lower.includes("bubblesort") || lower.includes("bubble_sort") || lower.includes("selectionsort") || lower.includes("insertionsort") || (loopLines >= 2 && /\[\s*r\s*\]|\[\s*i\s*\]/.test(lower) === false)) {
    time = loopLines >= 2 ? "O(n²)" : "O(n)";
    space = usesAuxStruct ? "O(n)" : "O(1)";
    explanation =
      loopLines >= 2
        ? "Nested iteration performs up to n*(n-1)/2 element comparisons."
        : "Single pass over the input collection.";
    algorithmSummary =
      loopLines >= 2
        ? "Quadratic nested-loop algorithm comparing and/or rearranging pairs of elements."
        : "Linear single-pass algorithm scanning elements in order.";
    edgeCases.push("Already sorted or reverse-sorted input", "Duplicate values");
  } else if (lower.includes("kadane") || lower.includes("maxsubarray")) {
    time = "O(n)";
    space = "O(1)";
    explanation = "Single pass updating running subarray sum and global best in constant space.";
    algorithmSummary = "Kadane's algorithm finding the maximum contiguous subarray sum.";
    edgeCases.push("All-negative numbers (best result is the largest single negative number)");
  } else if (lower.includes("fib")) {
    time = "O(2^n)";
    space = "O(n)";
    explanation = "Naive binary recursion branches twice per call down to recursion depth n.";
    algorithmSummary = "Recursive Fibonacci evaluation combining f(n-1) and f(n-2).";
    edgeCases.push("n = 0 or n = 1 base cases", "Large n without memoization");
  } else if (loopLines >= 2) {
    time = /\[\s*r\s*\]\[\s*c\s*\]|\[\s*i\s*\]\[\s*j\s*\]/.test(lower) ? "O(r * c)" : "O(n²)";
    space = usesAuxStruct ? "O(n)" : "O(1)";
    explanation = "Two nested loops iterate across pairs or 2D grid coordinates.";
    algorithmSummary = "Multi-pass nested-loop or 2D grid/matrix algorithm.";
    edgeCases.push("Minimum dimensions (1x1)", "All identical values");
  } else if (loopLines === 1) {
    time = "O(n)";
    space = usesAuxStruct ? "O(n)" : "O(1)";
    explanation = "Single loop processes each element once.";
    algorithmSummary = "Linear-time iterative scan over the input.";
    edgeCases.push("All negative values or target missing");
  }

  return {
    suspectedIssues,
    complexity: { time, space, explanation },
    edgeCases,
    algorithmSummary,
  };
}

export async function analyzeCode(
  input: { code: string; language: SupportedCodeLanguage },
  deps: GeneratorDependencies = {}
): Promise<CodeAnalysis> {
  const confirmedErrors =
    input.language === "javascript"
      ? checkJavaScriptSyntax(input.code)
      : input.language === "python"
      ? await checkPythonSyntax(input.code)
      : checkBracketBalance(input.code);

  const syntaxValid = confirmedErrors.length === 0;
  const fallback = buildDeterministicInsights(input.code, input.language);

  const env = deps.env ?? process.env;
  const fetchFn = deps.fetchFn ?? fetch;
  const detected = syntaxValid ? detectLlmProvider(env) : null;

  if (detected) {
    try {
      const raw = await callConfiguredLlm(
        detected.provider,
        detected.apiKey,
        {
          systemPrompt: ANALYZE_PROMPT,
          userPrompt: `Language: ${input.language}\nCode:\n${input.code}`,
          jsonMode: true,
        },
        env,
        fetchFn
      );
      const parsedJson = JSON.parse(stripJsonCodeFence(raw)) as Record<string, unknown>;
      const merged = AnalysisSchema.safeParse({
        language: input.language,
        syntaxValid,
        confirmedErrors,
        suspectedIssues: parsedJson.suspectedIssues ?? fallback.suspectedIssues,
        complexity: parsedJson.complexity ?? fallback.complexity,
        edgeCases: parsedJson.edgeCases ?? fallback.edgeCases,
        algorithmSummary: parsedJson.algorithmSummary ?? fallback.algorithmSummary,
      });
      if (merged.success) {
        return merged.data;
      }
    } catch {
      // Fall back cleanly to deterministic static analysis
    }
  }

  return AnalysisSchema.parse({
    language: input.language,
    syntaxValid,
    confirmedErrors,
    ...fallback,
  });
}
