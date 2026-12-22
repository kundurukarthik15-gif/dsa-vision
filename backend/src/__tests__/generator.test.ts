import { describe, it, expect } from "vitest";
import http from "node:http";
import { Socket } from "node:net";
import type { Express } from "express";
import { app, createApp } from "../app.js";
import { VisualizerConfigSchema, type VisualizerConfig } from "../../../shared/visualizerConfig.js";
import { generateVisualizerConfig } from "../generator/traceGenerator.js";
import {
  getTrace,
  getTraceEntries,
  generateLinearSearchTrace,
  validateTrace,
  validateTraceInvariants,
  assertValidTrace,
} from "../../../shared/index.js";
import { createUserScopedClient } from "../supabase/client.js";

interface TestResponse<T = Record<string, unknown>> {
  status: number;
  body: T;
}

function request<T = Record<string, unknown>>(
  targetApp: Express,
  method: string,
  url: string,
  body?: unknown
): Promise<TestResponse<T>> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "localhost" };

    const res = new http.ServerResponse(req);
    let resBody = "";

    res.write = ((chunk: string | Uint8Array) => {
      if (chunk) {
        resBody += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      return true;
    }) as typeof res.write;

    res.end = ((chunk?: string | Uint8Array) => {
      if (chunk) {
        resBody += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      let parsed: unknown = resBody;
      try {
        parsed = resBody ? JSON.parse(resBody) : {};
      } catch {
        // leave raw string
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

const KADANE_PYTHON = `class Solution:
    def maxSubArray(self, nums: List[int]) -> int:
        res = nums[0]
        total = 0

        for n in nums:
            if total < 0:
                total = 0

            total += n
            res = max(res, total)

        return res`;

describe("POST /api/generator/generate", () => {
  it("generates a valid Kadane array-scan VisualizerConfig via fallback", async () => {
    const response = await request<{ config: VisualizerConfig }>(
      app,
      "POST",
      "/api/generator/generate",
      {
        code: KADANE_PYTHON,
        language: "python",
      }
    );

    expect(response.status).toBe(200);
    const parsed = VisualizerConfigSchema.parse(response.body.config);
    expect(parsed.meta.algorithm).toBe("kadane-max-subarray");
    expect(parsed.meta.language).toBe("python");
    expect(parsed.code.length).toBe(13);
    expect(parsed.steps?.length).toBeGreaterThanOrEqual(20);
  });

  it("supports max element pattern in JavaScript", async () => {
    const jsMaxCode = `function findMax(nums) {
  let res = nums[0];
  for (const n of nums) {
    if (n > res) {
      res = n;
    }
  }
  return res;
}`;

    const response = await request<{ config: VisualizerConfig }>(
      app,
      "POST",
      "/api/generator/generate",
      {
        code: jsMaxCode,
        language: "javascript",
      }
    );

    expect(response.status).toBe(200);
    const parsed = VisualizerConfigSchema.parse(response.body.config);
    expect(parsed.meta.algorithm).toBe("max-element");
    expect(parsed.meta.language).toBe("javascript");
    expect(parsed.meta.functionName).toBe("findMax");
  });

  it("supports running sum / prefix sum pattern", async () => {
    const runningSumCode = `def runningSum(nums):
    total = 0
    for n in nums:
        total += n
    return total`;

    const response = await request<{ config: VisualizerConfig }>(
      app,
      "POST",
      "/api/generator/generate",
      {
        code: runningSumCode,
        language: "python",
      }
    );

    expect(response.status).toBe(200);
    const parsed = VisualizerConfigSchema.parse(response.body.config);
    expect(parsed.meta.algorithm).toBe("running-sum");
    expect(parsed.steps?.length).toBeGreaterThanOrEqual(15);
  });

  it("rejects empty code or invalid language with HTTP 400", async () => {
    const response = await request<{ error: string }>(
      app,
      "POST",
      "/api/generator/generate",
      {
        code: "   ",
        language: "ruby",
      }
    );

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Bad Request");
  });

  it("escapes unsafe HTML characters from pasted source code", async () => {
    const xssCode = `def runningSum(nums):
    # <img src=x onerror=alert(1)>
    total = 0
    for n in nums:
        total += n
    return total`;

    const result = await generateVisualizerConfig(
      { code: xssCode, language: "python" },
      { env: {} }
    );

    const commentLine = result.config.code.find((line) => line.line === 2);
    expect(commentLine?.html).not.toContain("<img");
    expect(commentLine?.html).toContain("&lt;img");
  });

  it("uses LLM when an API key is configured and rejects invalid LLM output with 400", async () => {
    const badLlmApp = createApp({
      getTrace,
      getTraceEntries,
      generateLinearSearchTrace,
      validateTrace,
      createUserScopedClient,
      generateVisualizerConfig: (input) =>
        generateVisualizerConfig(input, {
          env: { GEMINI_API_KEY: "test-key" },
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [{ text: JSON.stringify({ meta: { title: "broken" } }) }],
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        }),
    });

    const badRes = await request<{ error: string; message: string }>(
      badLlmApp,
      "POST",
      "/api/generator/generate",
      {
        code: KADANE_PYTHON,
        language: "python",
      }
    );
    expect(badRes.status).toBe(400);
    expect(badRes.body.message).toContain("VisualizerConfig");

    const validBase = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;
    const withScript: VisualizerConfig = {
      ...validBase,
      steps: validBase.steps?.map((step, index) =>
        index === 0
          ? { ...step, explanation: `Safe <code>init</code><script>alert(1)</script>` }
          : step
      ),
    };

    const goodLlmApp = createApp({
      getTrace,
      getTraceEntries,
      generateLinearSearchTrace,
      validateTrace,
      createUserScopedClient,
      generateVisualizerConfig: (input) =>
        generateVisualizerConfig(input, {
          env: { GEMINI_API_KEY: "test-key" },
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [{ text: JSON.stringify(withScript) }],
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        }),
    });

    const goodRes = await request<{ config: VisualizerConfig }>(
      goodLlmApp,
      "POST",
      "/api/generator/generate",
      {
        code: KADANE_PYTHON,
        language: "python",
      }
    );
    expect(goodRes.status).toBe(200);
    expect(goodRes.body.config.steps?.[0]?.explanation).not.toContain("<script>");
    expect(goodRes.body.config.steps?.[0]?.explanation).toContain("<code>init</code>");
  });
});

describe("GET /api/generator/status", () => {
  it("reports LLM status and fallback algorithms without exposing keys", async () => {
    const fallbackApp = createApp({
      getTrace,
      getTraceEntries,
      generateLinearSearchTrace,
      validateTrace,
      createUserScopedClient,
      generatorDeps: { env: {} },
    });

    const offRes = await request<{
      llmEnabled: boolean;
      provider: string | null;
      fallbacks: string[];
    }>(fallbackApp, "GET", "/api/generator/status");

    expect(offRes.status).toBe(200);
    expect(offRes.body).toEqual({
      llmEnabled: false,
      provider: null,
      availableProviders: [],
      fallbacks: [
        "kadane",
        "max-element",
        "running-sum",
        "bubble-sort",
        "binary-search",
        "two-sum",
      ],
    });

    const multiApp = createApp({
      getTrace,
      getTraceEntries,
      generateLinearSearchTrace,
      validateTrace,
      createUserScopedClient,
      generatorDeps: {
        env: {
          GEMINI_API_KEY: "secret-gemini-should-not-leak",
          DEEPSEEK_API_KEY: "secret-deepseek-should-not-leak",
          XAI_API_KEY: "secret-grok-should-not-leak",
          LLM_PROVIDER: "deepseek",
        },
      },
    });

    const onRes = await request<{
      llmEnabled: boolean;
      provider: string | null;
      availableProviders: string[];
      fallbacks: string[];
    }>(multiApp, "GET", "/api/generator/status");

    expect(onRes.status).toBe(200);
    expect(onRes.body).toEqual({
      llmEnabled: true,
      provider: "deepseek",
      availableProviders: ["gemini", "grok", "deepseek"],
      fallbacks: [
        "kadane",
        "max-element",
        "running-sum",
        "bubble-sort",
        "binary-search",
        "two-sum",
      ],
    });
    expect(JSON.stringify(onRes.body)).not.toContain("secret-");
  });

  it("supports Bubble Sort fallback producing sort template with swapPair and sortedRange", async () => {
    const bubbleCode = `def bubbleSort(arr):
    n = len(arr)
    for i in range(n - 1):
        for j in range(n - 1 - i):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
    return arr`;

    const result = await generateVisualizerConfig(
      { code: bubbleCode, language: "python" },
      { env: {} }
    );
    const parsed = VisualizerConfigSchema.parse(result.config);
    expect(parsed.meta.template).toBe("sort");
    expect(parsed.meta.algorithm).toBe("bubble-sort");
    expect(parsed.steps?.length).toBeGreaterThanOrEqual(15);
    expect(parsed.steps?.some((s) => Boolean(s.swapPair))).toBe(true);
    expect(parsed.steps?.at(-1)?.sortedRange).toEqual([0, 4]);
  });

  it("supports Binary Search fallback producing search template with pointers and discardedRanges", async () => {
    const binaryCode = `function binarySearch(nums, target) {
  let lo = 0;
  let hi = nums.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}`;

    const result = await generateVisualizerConfig(
      { code: binaryCode, language: "javascript" },
      { env: {} }
    );
    const parsed = VisualizerConfigSchema.parse(result.config);
    expect(parsed.meta.template).toBe("search");
    expect(parsed.meta.algorithm).toBe("binary-search");
    expect(parsed.steps?.some((s) => (s.pointers?.length ?? 0) >= 3)).toBe(true);
    expect(parsed.steps?.some((s) => (s.discardedRanges?.length ?? 0) > 0)).toBe(true);
    expect(parsed.steps?.at(-1)?.output).toEqual(["5"]);
  });

  it("supports Two Sum sorted fallback producing two-pointer template with left and right pointers", async () => {
    const twoSumCode = `def twoSum(nums, target):
    left = 0
    right = len(nums) - 1
    while left < right:
        s = nums[left] + nums[right]
        if s == target:
            return [left, right]
        if s < target:
            left += 1
        else:
            right -= 1
    return []`;

    const result = await generateVisualizerConfig(
      { code: twoSumCode, language: "python" },
      { env: {} }
    );
    const parsed = VisualizerConfigSchema.parse(result.config);
    expect(parsed.meta.template).toBe("two-pointer");
    expect(parsed.meta.algorithm).toBe("two-sum-sorted");
    expect(
      parsed.steps?.[0]?.pointers?.map((p) => p.name)
    ).toEqual(["left", "right"]);
    expect(parsed.steps?.at(-1)?.bestRange).toEqual([1, 4]);
    expect(parsed.steps?.at(-1)?.output).toEqual(["[1, 4]"]);
  });

  it("routes requests to explicit DeepSeek/Grok providers and rejects unconfigured providers", async () => {
    const baseConfig = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;

    const calledUrls: string[] = [];
    const customApp = createApp({
      getTrace,
      getTraceEntries,
      generateLinearSearchTrace,
      validateTrace,
      createUserScopedClient,
      generateVisualizerConfig: (input) =>
        generateVisualizerConfig(input, {
          env: {
            GEMINI_API_KEY: "g-key",
            DEEPSEEK_API_KEY: "d-key",
            XAI_API_KEY: "x-key",
          },
          fetchFn: async (url) => {
            calledUrls.push(String(url));
            return new Response(
              JSON.stringify({
                choices: [{ message: { content: JSON.stringify(baseConfig) } }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          },
        }),
    });

    const deepseekRes = await request<{ config: VisualizerConfig }>(
      customApp,
      "POST",
      "/api/generator/generate",
      { code: KADANE_PYTHON, language: "python", provider: "deepseek" }
    );
    expect(deepseekRes.status).toBe(200);
    expect(calledUrls[0]).toBe("https://api.deepseek.com/chat/completions");

    const grokRes = await request<{ config: VisualizerConfig }>(
      customApp,
      "POST",
      "/api/generator/generate",
      { code: KADANE_PYTHON, language: "python", provider: "grok" }
    );
    expect(grokRes.status).toBe(200);
    expect(calledUrls[1]).toBe("https://api.x.ai/v1/chat/completions");

    const missingRes = await request<{ error: string; message: string }>(
      customApp,
      "POST",
      "/api/generator/generate",
      { code: KADANE_PYTHON, language: "python", provider: "anthropic" }
    );
    expect(missingRes.status).toBe(400);
    expect(missingRes.body.message).toContain("ANTHROPIC_API_KEY");
  });

  it("falls back cleanly on transient 503 in Auto mode when pattern matches", async () => {
    const busyResult = await generateVisualizerConfig(
      { code: KADANE_PYTHON, language: "python" },
      {
        env: { GEMINI_API_KEY: "g-key" },
        fetchFn: async () =>
          new Response(JSON.stringify({ error: { message: "high demand" } }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }),
      }
    );
    expect(busyResult.mode).toBe("fallback");
    expect(busyResult.config.meta.algorithm).toBe("kadane-max-subarray");
  });

  it("normalizes LLM space-based indents (>10) and null optional fields before Zod validation", async () => {
    const base = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;

    const llmWithSpaces = {
      ...base,
      code: base.code.map((line, i) => ({
        ...line,
        indent: i * 4, // 0, 4, 8, 12, 16, 20...
      })),
      steps: base.steps?.map((step) => ({
        ...step,
        badge: null,
        chartPoint: null,
        pointers: null,
        output: null,
      })),
    };

    const res = await generateVisualizerConfig(
      { code: KADANE_PYTHON, language: "python" },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(llmWithSpaces) }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      }
    );

    expect(res.mode).toBe("llm");
    expect(res.config.code[3]?.indent).toBe(3);
    expect(res.config.code[4]).toEqual({ line: 5, indent: 0, html: "" });
    expect(res.config.code[5]?.indent).toBe(5);
    expect(res.config.code.every((c) => c.indent <= 5)).toBe(true);
  });

  it("handles brute-force Two Sum cleanly in fallback without misclassifying as left/right", async () => {
    const bruteTwoSum = `class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        n = len(nums)
        for i in range(n):
            for j in range(i + 1, n):
                if nums[i] + nums[j] == target:
                    return [i, j]
        return []`;

    const res = await generateVisualizerConfig(
      { code: bruteTwoSum, language: "python" },
      { env: {} }
    );
    expect(res.config.meta.algorithm).toBe("two-sum-brute");
    expect(res.config.steps?.at(-1)?.output).toEqual(["[1, 2]"]);
  });

  it("generates a recursion config with call stack and normalized indents for N-Queens", async () => {
    const nQueensCode = `def totalNQueens(n):
    count = 0
    cols = set()
    diag1 = set()
    diag2 = set()
    def solve(row):
        nonlocal count
        if row == n:
            count += 1
            return
        for col in range(n):
            if col in cols or (row - col) in diag1 or (row + col) in diag2:
                continue
            cols.add(col)
            diag1.add(row - col)
            diag2.add(row + col)
            solve(row + 1)
            cols.remove(col)
            diag1.remove(row - col)
            diag2.remove(row + col)
    solve(0)
    return count`;

    const res = await generateVisualizerConfig(
      { code: nQueensCode, language: "python" },
      { env: {} }
    );

    expect(res.config.meta.template).toBe("grid");
    expect(res.config.meta.algorithm).toBe("n-queens-backtracking");
    expect(res.config.inputArray).toEqual([]);
    expect(res.config.code[0]?.indent).toBe(0);
    expect(res.config.code.every((line) => line.indent >= 0 && line.indent <= 5)).toBe(true);
    expect(res.config.steps?.some((s) => (s.stack?.length ?? 0) > 1)).toBe(true);
    expect(
      res.config.steps?.some(
        (s) =>
          s.grid?.rows === 4 &&
          s.grid?.cols === 4 &&
          s.grid.cells.some((row) => row.includes("♛"))
      )
    ).toBe(true);
    expect(
      res.config.steps?.some((s) =>
        Object.values(s.grid?.hl ?? {}).includes("conflict")
      )
    ).toBe(true);
    expect(
      res.config.steps?.some((s) =>
        Object.values(s.grid?.hl ?? {}).includes("found")
      )
    ).toBe(true);
    expect(res.config.steps?.at(-1)?.vars.count).toBe(2);
    expect(res.config.steps?.at(-1)?.output).toEqual(["Total valid placements for n=4: 2"]);
  });

  it("strips leading HTML spaces, normalizes non-zero baseline indent, and drops null stack", async () => {
    const base = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;

    const messyLlm = {
      ...base,
      code: [
        { line: 1, indent: 4, html: '  <span class="text-purple-400">  def</span> solve():' },
        { line: 2, indent: 8, html: '    if True:' },
        { line: 3, indent: 12, html: '   ' },
        { line: 4, indent: 16, html: '<span class="text-purple-400">    return</span> 1' },
      ],
      steps: base.steps?.map((s) => ({
        ...s,
        line: s.line % 4 === 3 ? 2 : ((s.line - 1) % 4) + 1,
        stack: null,
      })),
    };

    const res = await generateVisualizerConfig(
      { code: KADANE_PYTHON, language: "python" },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(messyLlm) }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      }
    );

    expect(res.config.code[0]?.indent).toBe(0);
    expect(res.config.code[0]?.html.startsWith('<span class="text-purple-400">def</span>')).toBe(
      true
    );
    expect(res.config.code[1]?.indent).toBe(1);
    expect(res.config.code[1]?.html).toBe("if True:");
    expect(res.config.code[2]).toEqual({ line: 3, indent: 0, html: "" });
    expect(res.config.code[3]?.indent).toBe(3);
  });

  it("passes user visualization instructions into the LLM prompt and preserves requestedInstructions", async () => {
    const base = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;

    let capturedBody = "";
    const res = await generateVisualizerConfig(
      {
        code: KADANE_PYTHON,
        language: "python",
        instructions: "Keep explanations short and highlight resets",
      },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async (_url, init) => {
          capturedBody = typeof init?.body === "string" ? init.body : "";
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(base) }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      }
    );

    expect(capturedBody).toContain("USER VISUALIZATION PREFERENCES");
    expect(capturedBody).toContain("Keep explanations short and highlight resets");
    expect(res.config.meta.requestedInstructions).toBe(
      "Keep explanations short and highlight resets"
    );

    // Deterministic fallback also safely accepts instructions without failing validation
    const fallbackRes = await generateVisualizerConfig(
      {
        code: KADANE_PYTHON,
        language: "python",
        instructions: "Focus on subarray window",
      },
      { env: {} }
    );
    expect(fallbackRes.mode).toBe("fallback");
    expect(fallbackRes.config.meta.requestedInstructions).toBe("Focus on subarray window");
  });

  it("normalizes LLM board/matrix templates and grid cell highlights cleanly", async () => {
    const base = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;

    const llmBoardConfig = {
      ...base,
      meta: {
        ...base.meta,
        template: "board",
      },
      inputArray: [],
      steps: [
        {
          ...base.steps![0]!,
          grid: {
            rows: 3,
            cols: 3,
            cells: [
              ["♛", null, null],
              [null, 1, null],
              [null, null, null],
            ],
            hl: {
              "0,0": "queen",
              "1,1": "red",
            },
            label: "Board State",
          },
        },
        {
          ...base.steps![1]!,
          grid: null,
        },
      ],
    };

    const res = await generateVisualizerConfig(
      { code: KADANE_PYTHON, language: "python" },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(llmBoardConfig) }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      }
    );

    expect(res.config.meta.template).toBe("grid");
    expect(res.config.steps?.[0]?.grid).toEqual({
      rows: 3,
      cols: 3,
      cells: [
        ["♛", null, null],
        [null, "1", null],
        [null, null, null],
      ],
      hl: {
        "0,0": "placed",
        "1,1": "conflict",
      },
      label: "Board State",
    });
    expect(res.config.steps?.[1]?.grid).toBeUndefined();
  });

  it("enforces exact N-Queens n=4 invariants, solutions [1,3,0,2] & [2,0,3,1], and blocks LLM hallucinations", async () => {
    const nQueensCode = `def totalNQueens(n):
    count = 0
    cols = set()
    diag1 = set()
    diag2 = set()
    def solve(row):
        nonlocal count
        if row == n:
            count += 1
            return
        for col in range(n):
            if col in cols or (row - col) in diag1 or (row + col) in diag2:
                continue
            cols.add(col)
            diag1.add(row - col)
            diag2.add(row + col)
            solve(row + 1)
            cols.remove(col)
            diag1.remove(row - col)
            diag2.remove(row + col)
    solve(0)
    return count`;

    // Even with an LLM key configured, N-Queens runs deterministically without calling LLM
    let llmCalled = false;
    const res = await generateVisualizerConfig(
      { code: nQueensCode, language: "python" },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async () => {
          llmCalled = true;
          throw new Error("Should not call LLM for detected N-Queens");
        },
      }
    );

    expect(llmCalled).toBe(false);
    expect(res.config.meta.template).toBe("grid");

    const steps = res.config.steps ?? [];
    const foundSolutions: number[][] = [];
    let prevCount = 0;

    for (const step of steps) {
      const count = typeof step.vars.count === "number" ? step.vars.count : prevCount;
      expect(count).toBeGreaterThanOrEqual(prevCount);

      if (count > prevCount) {
        const grid = step.grid!;
        expect(grid).toBeDefined();
        const colsSeen = new Set<number>();
        const diag1Seen = new Set<number>();
        const diag2Seen = new Set<number>();
        const queenCols: number[] = [];

        for (let r = 0; r < grid.rows; r += 1) {
          let rowQueens = 0;
          for (let c = 0; c < grid.cols; c += 1) {
            if (grid.cells[r]?.[c]) {
              rowQueens += 1;
              expect(colsSeen.has(c)).toBe(false);
              expect(diag1Seen.has(r - c)).toBe(false);
              expect(diag2Seen.has(r + c)).toBe(false);
              colsSeen.add(c);
              diag1Seen.add(r - c);
              diag2Seen.add(r + c);
              queenCols.push(c);
            }
          }
          expect(rowQueens).toBe(1);
        }
        foundSolutions.push(queenCols);
      }
      prevCount = count;
    }

    expect(foundSolutions).toEqual([
      [1, 3, 0, 2],
      [2, 0, 3, 1],
    ]);
    expect(steps.at(-1)?.vars.count).toBe(2);

    const conflictSteps = steps.filter((s) => s.eventType === "check-false");
    expect(conflictSteps.length).toBeGreaterThan(0);
    for (const cs of conflictSteps) {
      const r = cs.vars.row as number;
      const c = cs.vars.col as number;
      expect(cs.grid?.hl?.[`${r},${c}`]).toBe("conflict");
      expect(cs.grid?.cells[r]?.[c]).toBeNull();
    }

    // Defense-in-depth: if an unrecognized function returns an invalid LLM N-Queens board
    // ((0,0), (1,2), (2,3), (3,1) sharing diagonal r - c = -1), replace with valid deterministic trace
    const hallucinatedLlm = {
      ...res.config,
      steps: [
        {
          ...steps[0]!,
          vars: { n: 4, row: 4, col: null, count: 1 },
          grid: {
            rows: 4,
            cols: 4,
            cells: [
              ["♛", null, null, null],
              [null, null, "♛", null],
              [null, null, null, "♛"],
              [null, "♛", null, null],
            ],
            hl: { "0,0": "found", "1,2": "found", "2,3": "found", "3,1": "found" },
            label: "Invalid Hallucinated Solution",
          },
        },
      ],
    };

    const guardedRes = await generateVisualizerConfig(
      { code: "def customBacktrack(n):\n    count = 0\n    return count", language: "python" },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(hallucinatedLlm) }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      }
    );

    expect(guardedRes.config.steps?.at(-1)?.vars.count).toBe(2);
    expect(
      guardedRes.config.steps?.some((s) => s.title.includes("Solution #1"))
    ).toBe(true);
  });

  it("validates universal trace invariants across sort, search, array-scan, and grid", async () => {
    const validKadane = (
      await generateVisualizerConfig({ code: KADANE_PYTHON, language: "python" }, { env: {} })
    ).config;
    expect(validateTraceInvariants(validKadane)).toEqual({ valid: true, errors: [] });
    expect(() => assertValidTrace(validKadane)).not.toThrow();

    // Corrupt sort array: unsorted final state and invalid swapPair
    const brokenSort: VisualizerConfig = {
      meta: {
        title: "Broken Sort",
        algorithm: "bubble-sort",
        functionName: "sort",
        language: "python",
        timeComplexity: "O(n²)",
        spaceComplexity: "O(1)",
        template: "sort",
      },
      code: [{ line: 1, indent: 0, html: "def sort(arr): return arr" }],
      watchVars: [{ name: "i", sublabel: "idx", color: "sky", role: "index" }],
      inputArray: [5, 1, 4],
      steps: [
        {
          line: 1,
          title: "Bad Swap",
          explanation: "Swap mismatch",
          vars: { i: 0 },
          currentIndex: 0,
          activeRange: null,
          bestRange: null,
          swapPair: [0, 1],
          array: [5, 1, 4],
          eventType: "swap",
        },
      ],
    };
    const sortCheck = validateTraceInvariants(brokenSort);
    expect(sortCheck.valid).toBe(false);
    expect(sortCheck.errors.some((e) => e.includes("swapPair"))).toBe(true);
    expect(sortCheck.errors.some((e) => e.includes("not non-decreasing"))).toBe(true);

    // Corrupt search: lo > hi while searching
    const brokenSearch: VisualizerConfig = {
      ...brokenSort,
      meta: { ...brokenSort.meta, template: "search", algorithm: "binary-search" },
      steps: [
        {
          line: 1,
          title: "Bad Pointers",
          explanation: "Invalid bounds",
          vars: { i: 0 },
          currentIndex: 0,
          activeRange: null,
          bestRange: null,
          pointers: [
            { name: "lo", index: 2, color: "sky" },
            { name: "hi", index: 1, color: "indigo" },
          ],
          eventType: "compare",
        },
      ],
    };
    const searchCheck = validateTraceInvariants(brokenSearch);
    expect(searchCheck.valid).toBe(false);
    expect(searchCheck.errors.some((e) => e.includes("lo (2) > hi (1)"))).toBe(true);
  });

  it("executes arbitrary custom JS and Python code cleanly via real execution tracer", async () => {
    const customJs = `function countEvens(nums) {
  let evens = 0;
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] % 2 === 0) {
      evens += 1;
    }
  }
  return evens;
}`;
    const jsRes = await generateVisualizerConfig(
      { code: customJs, language: "javascript" },
      { env: {} }
    );
    expect(jsRes.mode).toBe("execution");
    expect(jsRes.config.meta.verification?.source).toBe("execution");
    expect(jsRes.config.meta.verification?.verified).toBe(true);
    expect(validateTraceInvariants(jsRes.config).valid).toBe(true);
    expect(jsRes.config.steps?.at(-1)?.vars.evens).toBe(2);

    const customPy = `def count_positives(nums):
    pos = 0
    for x in nums:
        if x > 0:
            pos += 1
    return pos`;
    const pyRes = await generateVisualizerConfig(
      { code: customPy, language: "python" },
      { env: {} }
    );
    expect(pyRes.mode).toBe("execution");
    expect(pyRes.config.meta.verification?.source).toBe("execution");
    expect(validateTraceInvariants(pyRes.config).valid).toBe(true);
    expect(pyRes.config.steps?.at(-1)?.vars.pos).toBe(5);

    const leetcodePy = `class Solution:
    def minDeletion(self, s: str, k: int) -> int:
        ctr = defaultdict(int)
        for ch in s: ctr[ch]+= 1
        return sum(nsmallest(len(ctr) - k, ctr.values()))`;
    const lcRes = await generateVisualizerConfig(
      { code: leetcodePy, language: "python" },
      { env: {} }
    );
    expect(lcRes.mode).toBe("execution");
    expect(lcRes.config.steps?.length).toBeGreaterThanOrEqual(10);
    expect(lcRes.config.watchVars.some((w) => w.name === "ctr_size")).toBe(true);
    expect(lcRes.config.steps?.at(-1)?.output).toEqual(["3"]);
    expect(validateTraceInvariants(lcRes.config).valid).toBe(true);

    const jsClassCode = `class Solution {
  countPairs(nums) {
    let ans = 0;
    for (let i = 0; i < nums.length; i++) {
      ans += 1;
    }
    return ans;
  }
}`;
    const jsClassRes = await generateVisualizerConfig(
      { code: jsClassCode, language: "javascript" },
      { env: {} }
    );
    expect(jsClassRes.mode).toBe("execution");
    expect(jsClassRes.config.steps?.length).toBeGreaterThanOrEqual(5);
    expect(jsClassRes.config.steps?.at(-1)?.vars.ans).toBe(5);
  });

  it("repairs invalid LLM traces with TRACE_REPAIR_PROMPT and rejects unrepairable traces with 422", async () => {
    const brokenSortLlm: VisualizerConfig = {
      meta: {
        title: "LLM Sort",
        algorithm: "custom-sort",
        functionName: "sort",
        language: "javascript",
        timeComplexity: "O(n²)",
        spaceComplexity: "O(1)",
        template: "sort",
      },
      code: [{ line: 1, indent: 0, html: "function sort(a) { return a; }" }],
      watchVars: [{ name: "i", sublabel: "idx", color: "sky", role: "index" }],
      inputArray: [3, 1, 2],
      steps: [
        {
          line: 1,
          title: "Broken Final",
          explanation: "Unsorted array left at final step",
          vars: { i: 0 },
          currentIndex: 0,
          activeRange: null,
          bestRange: null,
          array: [3, 1, 2],
          eventType: "done",
        },
      ],
    };

    const fixedSortLlm: VisualizerConfig = {
      ...brokenSortLlm,
      steps: [
        {
          ...brokenSortLlm.steps![0]!,
          title: "Repaired Final",
          explanation: "Properly sorted array",
          array: [1, 2, 3],
          sortedRange: [0, 2],
        },
      ],
    };

    let attempt = 0;
    let repairPromptSawErrors = false;
    const repairedRes = await generateVisualizerConfig(
      { code: "function customSortOp(a) { return a; }", language: "javascript" },
      {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async (_url, init) => {
          attempt += 1;
          const bodyStr = typeof init?.body === "string" ? init.body : "";
          if (attempt === 2 && bodyStr.includes("not non-decreasing")) {
            repairPromptSawErrors = true;
          }
          const payload = attempt === 1 ? brokenSortLlm : fixedSortLlm;
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      }
    );

    expect(attempt).toBe(2);
    expect(repairPromptSawErrors).toBe(true);
    expect(repairedRes.config.meta.verification?.source).toBe("llm-repaired");
    expect(validateTraceInvariants(repairedRes.config).valid).toBe(true);

    // Unrepairable custom trace returns HTTP 422 via route
    const failApp = createApp({
      getTrace,
      getTraceEntries,
      generateLinearSearchTrace,
      validateTrace,
      createUserScopedClient,
      generateVisualizerConfig: (input) =>
        generateVisualizerConfig(input, {
          env: { GEMINI_API_KEY: "test-key" },
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                candidates: [{ content: { parts: [{ text: JSON.stringify(brokenSortLlm) }] } }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        }),
    });

    const unrepairableRes = await request<{ error: string; message: string }>(
      failApp,
      "POST",
      "/api/generator/generate",
      {
        code: "function unmatchableOpaqueOp(z) { return z; }",
        language: "javascript",
      }
    );
    expect(unrepairableRes.status).toBe(422);
    expect(unrepairableRes.body.message).toContain("Could not generate verified trace");
  });

  it("supports expanded deterministic patterns (selection, insertion, linear search, palindrome, sliding window, fib, 2d dp)", async () => {
    const snippets: Array<{ code: string; language: "python" | "javascript"; expectedAlg: string }> = [
      {
        code: "def selectionSort(arr):\n    for i in range(len(arr)):\n        min_idx = i\n    return arr",
        language: "python",
        expectedAlg: "selection-sort",
      },
      {
        code: "def insertionSort(arr):\n    for i in range(1, len(arr)):\n        key = arr[i]\n        j = i - 1\n        while j >= 0 and arr[j] > key:\n            j -= 1\n    return arr",
        language: "python",
        expectedAlg: "insertion-sort",
      },
      {
        code: "function linearSearch(nums, target) {\n  for (let i = 0; i < nums.length; i++) {\n    if (nums[i] === target) return i;\n  }\n  return -1;\n}",
        language: "javascript",
        expectedAlg: "linear-search",
      },
      {
        code: "def isPalindrome(s):\n    left, right = 0, len(s) - 1\n    while left < right:\n        if s[left] != s[right]: return False\n        left += 1\n        right -= 1\n    return True",
        language: "python",
        expectedAlg: "palindrome-two-pointer",
      },
      {
        code: "function slidingWindow(nums, k) {\n  let sum = 0;\n  return sum;\n}",
        language: "javascript",
        expectedAlg: "sliding-window-max",
      },
      {
        code: "def fib(n):\n    if n <= 1:\n        return n\n    return fib(n - 1) + fib(n - 2)",
        language: "python",
        expectedAlg: "fibonacci-recursion",
      },
      {
        code: "def prefixSum2D(dp):\n    for r in range(3):\n        for c in range(3):\n            dp[r][c] += 0\n    return dp",
        language: "python",
        expectedAlg: "grid-prefix-sum-dp",
      },
    ];

    for (const s of snippets) {
      const res = await generateVisualizerConfig(
        { code: s.code, language: s.language, provider: "fallback" },
        { env: {} }
      );
      expect(res.config.meta.algorithm).toBe(s.expectedAlg);
      expect(res.config.meta.verification?.source).toBe("deterministic");
      expect(res.config.meta.verification?.verified).toBe(true);
      expect(validateTraceInvariants(res.config)).toEqual({ valid: true, errors: [] });
    }
  });
});
