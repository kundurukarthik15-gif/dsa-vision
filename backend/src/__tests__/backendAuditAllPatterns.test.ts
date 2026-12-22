import { describe, it, expect } from "vitest";
import http from "node:http";
import { Socket } from "node:net";
import type { Express } from "express";
import { app } from "../app.js";
import {
  listCatalog,
  type CatalogPracticeQuestion,
} from "../catalog/algorithmCatalog.js";
import {
  generateVisualizerConfig,
  TraceInvariantError,
} from "../generator/traceGenerator.js";
import {
  VisualizerConfigSchema,
  validateTraceInvariants,
  type VisualizerConfig,
} from "../../../shared/index.js";
import type { CodeAnalysis } from "../../../shared/analysisSchema.js";

function request<T = Record<string, unknown>>(
  targetApp: Express,
  method: string,
  url: string,
  body?: unknown
): Promise<{ status: number; body: T }> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "localhost" };

    const res = new http.ServerResponse(req);
    let raw = "";

    res.write = ((chunk: string | Uint8Array) => {
      if (chunk) {
        raw += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      return true;
    }) as typeof res.write;

    res.end = ((chunk?: string | Uint8Array) => {
      if (chunk) {
        raw += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      let parsed: unknown = raw;
      try {
        parsed = raw ? JSON.parse(raw) : {};
      } catch {
        // plain text fallback
      }
      resolve({ status: res.statusCode, body: parsed as T });
      return res;
    }) as typeof res.end;

    if (body !== undefined) {
      const serialized = JSON.stringify(body);
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = Buffer.byteLength(serialized).toString();
      req.push(serialized);
    }
    req.push(null);

    targetApp(req, res, (err: unknown) => {
      if (err) reject(err);
    });
  });
}

describe("Backend Exhaustive Audit — All Patterns, Practice, Analyze & Assistant", () => {
  const { topics } = listCatalog();

  it("audits every catalog slug in Python and JavaScript for schema, template match, verification, and trace invariants", async () => {
    expect(topics.length).toBeGreaterThanOrEqual(26);

    for (const topic of topics) {
      for (const language of ["python", "javascript"] as const) {
        const res = await request<{
          config: VisualizerConfig;
          mode: string;
        }>(app, "POST", `/api/catalog/${topic.slug}/generate`, { language });

        expect(res.status, `${topic.slug} (${language}) returned HTTP ${res.status}`).toBe(
          200
        );

        const cfg = res.body.config;
        const parsed = VisualizerConfigSchema.safeParse(cfg);
        expect(parsed.success, `${topic.slug} (${language}) schema failed`).toBe(true);

        const steps = cfg.steps ?? [];
        expect(steps.length, `${topic.slug} (${language}) had 0 steps`).toBeGreaterThanOrEqual(
          1
        );
        expect(
          cfg.meta.template,
          `${topic.slug} (${language}) template mismatch`
        ).toBe(topic.template);
        expect(
          cfg.code.length,
          `${topic.slug} (${language}) missing code lines`
        ).toBeGreaterThanOrEqual(1);
        expect(
          cfg.watchVars.length,
          `${topic.slug} (${language}) missing watchVars`
        ).toBeGreaterThanOrEqual(1);
        expect(
          cfg.meta.verification?.verified,
          `${topic.slug} (${language}) verification flag missing`
        ).toBe(true);

        const invariant = validateTraceInvariants(cfg);
        expect(
          invariant,
          `${topic.slug} (${language}) invariants failed: ${invariant.errors.join("; ")}`
        ).toEqual({ valid: true, errors: [] });

        if (topic.slug === "backtracking-n-queens") {
          expect(cfg.meta.template).toBe("grid");
          expect(cfg.meta.verification?.source).toBe("deterministic");
          const finalStep = steps[steps.length - 1];
          expect(finalStep?.grid?.rows).toBe(4);
          expect(finalStep?.grid?.cols).toBe(4);
          expect(finalStep?.vars.count).toBe(2);
        }
      }
    }
  });

  it("detects and validates additional standalone DSA snippets across every supported pattern family", async () => {
    const snippets: Array<{
      name: string;
      code: string;
      language: "python" | "javascript";
      expectedTemplate: VisualizerConfig["meta"]["template"];
    }> = [
      {
        name: "factorial recursion tree",
        language: "python",
        expectedTemplate: "recursion-tree",
        code: `def factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)`,
      },
      {
        name: "preorder tree traversal",
        language: "javascript",
        expectedTemplate: "tree",
        code: `function preorder(root) {\n  if (!root) return [];\n  return [root.val, ...preorder(root.left), ...preorder(root.right)];\n}`,
      },
      {
        name: "postorder tree traversal",
        language: "python",
        expectedTemplate: "tree",
        code: `def postorder(root):\n    if not root:\n        return []\n    return postorder(root.left) + postorder(root.right) + [root.val]`,
      },
      {
        name: "level-order tree traversal",
        language: "python",
        expectedTemplate: "tree",
        code: `def levelOrder(root):\n    if not root:\n        return []\n    return [root.val]`,
      },
      {
        name: "BST search",
        language: "python",
        expectedTemplate: "tree",
        code: `def searchBST(root, val):\n    if not root or root.val == val:\n        return root\n    return searchBST(root.left if val < root.val else root.right, val)`,
      },
      {
        name: "generic sliding window",
        language: "python",
        expectedTemplate: "array-scan",
        code: `def maxSumSubarray(nums, k):\n    total = sum(nums[:k])\n    best = total\n    for i in range(k, len(nums)):\n        total += nums[i] - nums[i - k]\n        best = max(best, total)\n    return best`,
      },
      {
        name: "generic insertion sort",
        language: "javascript",
        expectedTemplate: "sort",
        code: `function sortList(arr) {\n  for (let i = 1; i < arr.length; i++) {\n    const cur = arr[i];\n    let j = i - 1;\n    while (j >= 0 && arr[j] > cur) { arr[j + 1] = arr[j]; j--; }\n    arr[j + 1] = cur;\n  }\n  return arr;\n}`,
      },
      {
        name: "climbing stairs DP",
        language: "python",
        expectedTemplate: "dp-table",
        code: `def climbStairs(n):\n    dp = [0] * (n + 1)\n    dp[1] = 1\n    for i in range(2, n + 1):\n        dp[i] = dp[i - 1] + dp[i - 2]\n    return dp[n]`,
      },
      {
        name: "linked list traversal",
        language: "javascript",
        expectedTemplate: "linked-list",
        code: `function traverseList(head) {\n  let curr = head;\n  while (curr !== null) {\n    curr = curr.next;\n  }\n  return head;\n}`,
      },
      {
        name: "unrecognized JS executed via VM executionTracer",
        language: "javascript",
        expectedTemplate: "array-scan",
        code: `function countEvens(nums) {\n  let evens = 0;\n  for (let i = 0; i < nums.length; i++) {\n    if (nums[i] % 2 === 0) evens++;\n  }\n  return evens;\n}`,
      },
    ];

    for (const item of snippets) {
      const res = await request<{ config: VisualizerConfig }>(
        app,
        "POST",
        "/api/generator/generate",
        {
          code: item.code,
          language: item.language,
        }
      );
      expect(res.status, `${item.name} failed with ${res.status}`).toBe(200);
      expect(res.body.config.meta.template, `${item.name} template`).toBe(
        item.expectedTemplate
      );
      expect(res.body.config.meta.verification?.verified, `${item.name} verified`).toBe(
        true
      );
      const check = validateTraceInvariants(res.body.config);
      expect(check, `${item.name}: ${check.errors.join("; ")}`).toEqual({
        valid: true,
        errors: [],
      });
    }
  });

  it("rejects invalid unrecognized traces cleanly with 400/422 JSON error instead of returning unverified config", async () => {
    // 1) Invalid non-pattern Python syntax with no LLM configured -> clean 400 JSON
    const badRes = await request<{ error: string; message: string }>(
      app,
      "POST",
      "/api/generator/generate",
      {
        code: `def totallyUnrecognized(:\n    pass`,
        language: "python",
      }
    );
    expect(badRes.status).toBe(400);
    expect(badRes.body.error).toBeTruthy();
    expect(badRes.body.message).toBeTruthy();

    // 2) Mocked LLM returning broken invariants that fail repair loop -> throws TraceInvariantError (422)
    const brokenConfig = {
      meta: {
        title: "Custom Broken Trace",
        algorithm: "custom-broken",
        functionName: "solve",
        language: "python",
        timeComplexity: "O(n)",
        spaceComplexity: "O(1)",
        template: "array-scan",
      },
      code: [{ line: 1, indent: 0, html: "def solve(x): return x" }],
      watchVars: [{ name: "x", sublabel: "val", color: "sky", role: "current" }],
      inputArray: [1, 2],
      steps: [
        {
          line: 99, // invalid line number!
          title: "Step 1",
          explanation: "undefined artifact",
          vars: { x: 1 },
          currentIndex: 0,
          activeRange: null,
          bestRange: null,
          eventType: "init",
        },
      ],
    };

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(brokenConfig) }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    await expect(
      generateVisualizerConfig(
        {
          code: "def customMystery(z):\n    return z * 2 + 1",
          language: "python",
          provider: "gemini",
        },
        {
          env: { GEMINI_API_KEY: "test-key" },
          fetchFn: mockFetch,
        }
      )
    ).rejects.toBeInstanceOf(TraceInvariantError);
  });

  it("ensures Practice APIs cover all catalog topics cleanly and counts match", async () => {
    const probsRes = await request<{
      problems: CatalogPracticeQuestion[];
      total: number;
    }>(app, "GET", "/api/practice/problems");
    expect(probsRes.status).toBe(200);

    const problemSlugs = new Set(probsRes.body.problems.map((p) => p.topicSlug));
    for (const topic of topics) {
      expect(problemSlugs.has(topic.slug), `Missing practice problem for ${topic.slug}`).toBe(
        true
      );
    }

    for (const problem of probsRes.body.problems) {
      expect(problem.hints.length).toBeGreaterThan(0);
      expect(problem.timeComplexity.length).toBeGreaterThan(0);
      expect(problem.spaceComplexity.length).toBeGreaterThan(0);
      expect(problem.sampleInput.length).toBeGreaterThan(0);
      expect(problem.sampleOutput.length).toBeGreaterThan(0);
      expect(problem.starterCode.python.length).toBeGreaterThan(0);
      expect(problem.starterCode.javascript.length).toBeGreaterThan(0);
    }

    const summaryRes = await request<{
      totalProblems: number;
      byCategory: Array<{ category: string; count: number }>;
      byPattern: Array<{ pattern: string; count: number }>;
      byDifficulty: Record<"Easy" | "Medium" | "Hard", number>;
    }>(app, "GET", "/api/practice/summary");
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.totalProblems).toBe(topics.length);

    const categorySum = summaryRes.body.byCategory.reduce((acc, c) => acc + c.count, 0);
    const patternSum = summaryRes.body.byPattern.reduce((acc, p) => acc + p.count, 0);
    const diffSum =
      summaryRes.body.byDifficulty.Easy +
      summaryRes.body.byDifficulty.Medium +
      summaryRes.body.byDifficulty.Hard;

    expect(categorySum).toBe(summaryRes.body.totalProblems);
    expect(patternSum).toBe(summaryRes.body.totalProblems);
    expect(diffSum).toBe(summaryRes.body.totalProblems);
  });

  it("audits /api/analyze and /api/assistant/chat end-to-end with step context", async () => {
    const sampleCode = `function binarySearch(nums, target) {\n  let lo = 0, hi = nums.length - 1;\n  while (lo <= hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}`;

    const analyzeRes = await request<{
      analysis: CodeAnalysis;
      mode: string;
    }>(app, "POST", "/api/analyze", {
      code: sampleCode,
      language: "javascript",
    });

    expect(analyzeRes.status).toBe(200);
    expect(analyzeRes.body.analysis.syntaxValid).toBe(true);
    expect(analyzeRes.body.analysis.confirmedErrors).toEqual([]);
    expect(analyzeRes.body.analysis.complexity.time).toBe("O(log n)");
    expect(analyzeRes.body.analysis.edgeCases.length).toBeGreaterThan(0);
    expect(analyzeRes.body.analysis.algorithmSummary.length).toBeGreaterThan(0);

    // Structural check for Java/C/C++
    const javaRes = await request<{ analysis: CodeAnalysis }>(app, "POST", "/api/analyze", {
      code: `int mid = (lo + hi) / 2;`,
      language: "java",
    });
    expect(javaRes.status).toBe(200);
    expect(javaRes.body.analysis.syntaxValid).toBe(true);
    expect(
      javaRes.body.analysis.suspectedIssues.some((s) => s.confidence === "high")
    ).toBe(true);

    // Chat with step context
    const chatRes = await request<{
      reply: string;
      mode: string;
      referencedLines: number[];
    }>(app, "POST", "/api/assistant/chat", {
      code: sampleCode,
      language: "javascript",
      question: "Why is mid checked on this step and what is the time complexity?",
      analysis: analyzeRes.body.analysis,
      currentStep: {
        index: 1,
        totalSteps: 7,
        line: 4,
        title: "Compute Midpoint",
        explanation: "Check middle index mid = 4.",
        vars: { lo: 0, mid: 4, hi: 8, target: 12 },
      },
    });

    expect(chatRes.status).toBe(200);
    expect(chatRes.body.reply.length).toBeGreaterThan(10);
    expect(["llm", "deterministic"]).toContain(chatRes.body.mode);
    expect(Array.isArray(chatRes.body.referencedLines)).toBe(true);
    expect(chatRes.body.referencedLines).toContain(4);
  });
});
