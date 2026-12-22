import { describe, it, expect } from "vitest";
import http from "node:http";
import { Socket } from "node:net";
import type { Express } from "express";
import { app, createApp } from "../app.js";
import { AnalysisSchema, type CodeAnalysis } from "../../../shared/index.js";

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

describe("POST /api/analyze", () => {
  it("analyzes valid Python code deterministically and flags unguarded nums[0] access", async () => {
    const response = await request<{ analysis: CodeAnalysis }>(app, "POST", "/api/analyze", {
      code: [
        "def maxSubArray(nums):",
        "    res = nums[0]",
        "    total = 0",
        "    for n in nums:",
        "        total += n",
        "        res = max(res, total)",
        "    return res",
      ].join("\n"),
      language: "python",
    });

    expect(response.status).toBe(200);
    const parsed = AnalysisSchema.safeParse(response.body.analysis);
    expect(parsed.success).toBe(true);
    expect(response.body.analysis.syntaxValid).toBe(true);
    expect(response.body.analysis.confirmedErrors).toEqual([]);
    expect(
      response.body.analysis.suspectedIssues.some((issue) =>
        issue.message.toLowerCase().includes("index [0]")
      )
    ).toBe(true);
  });

  it("detects JavaScript syntax errors with line numbers", async () => {
    const response = await request<{ analysis: CodeAnalysis }>(app, "POST", "/api/analyze", {
      code: [
        "function broken(nums) {",
        "  const x = (;",
        "  return nums;",
        "}",
      ].join("\n"),
      language: "javascript",
    });

    expect(response.status).toBe(200);
    expect(response.body.analysis.syntaxValid).toBe(false);
    expect(response.body.analysis.confirmedErrors.length).toBeGreaterThan(0);
    expect(response.body.analysis.confirmedErrors[0]?.line).toBe(2);
  });

  it("detects Python syntax errors with line numbers", async () => {
    const response = await request<{ analysis: CodeAnalysis }>(app, "POST", "/api/analyze", {
      code: [
        "def solve(nums):",
        "    if len(nums) > 0",
        "        return nums[0]",
      ].join("\n"),
      language: "python",
    });

    expect(response.status).toBe(200);
    expect(response.body.analysis.syntaxValid).toBe(false);
    expect(response.body.analysis.confirmedErrors.length).toBeGreaterThan(0);
    expect(response.body.analysis.confirmedErrors[0]?.line).toBe(2);
  });

  it("flags C++ integer midpoint overflow hazard deterministically", async () => {
    const response = await request<{ analysis: CodeAnalysis }>(app, "POST", "/api/analyze", {
      code: [
        "int search(int lo, int hi) {",
        "  while (lo <= hi) {",
        "    int mid = (lo + hi) / 2;",
        "  }",
        "  return -1;",
        "}",
      ].join("\n"),
      language: "cpp",
    });

    expect(response.status).toBe(200);
    expect(response.body.analysis.syntaxValid).toBe(true);
    expect(
      response.body.analysis.suspectedIssues.some((issue) =>
        issue.message.toLowerCase().includes("overflow")
      )
    ).toBe(true);
  });

  it("merges LLM complexity and algorithm summary when configured", async () => {
    const customApp = createApp({
      generatorDeps: {
        env: { GEMINI_API_KEY: "test-key" },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          suspectedIssues: [
                            {
                              line: 2,
                              message: "No empty array check before indexing nums[0].",
                              reason: "Raises IndexError on empty input.",
                              confidence: "high",
                            },
                          ],
                          complexity: {
                            time: "O(n)",
                            space: "O(1)",
                            explanation: "Single linear scan with constant extra scalars.",
                          },
                          edgeCases: ["Empty array", "All negative elements"],
                          algorithmSummary: "Kadane's maximum subarray algorithm.",
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      },
    });

    const response = await request<{ analysis: CodeAnalysis }>(customApp, "POST", "/api/analyze", {
      code: "def maxSubArray(nums):\n    res = nums[0]\n    return res",
      language: "python",
    });

    expect(response.status).toBe(200);
    expect(response.body.analysis.algorithmSummary).toBe(
      "Kadane's maximum subarray algorithm."
    );
    expect(response.body.analysis.complexity.time).toBe("O(n)");
    expect(response.body.analysis.edgeCases).toContain("All negative elements");
  });

  it("rejects empty code or unsupported language with HTTP 400", async () => {
    const emptyRes = await request(app, "POST", "/api/analyze", {
      code: "   ",
      language: "python",
    });
    expect(emptyRes.status).toBe(400);

    const badLang = await request(app, "POST", "/api/analyze", {
      code: "fn main() {}",
      language: "rust",
    });
    expect(badLang.status).toBe(400);
  });
});

describe("POST /api/assistant/chat", () => {
  it("returns grounded deterministic explanation referencing currentStep and vars", async () => {
    const response = await request<{
      reply: string;
      mode: string;
      referencedLines: number[];
    }>(app, "POST", "/api/assistant/chat", {
      code: [
        "def maxSubArray(nums):",
        "    res = nums[0]",
        "    total = 0",
        "    return res",
      ].join("\n"),
      language: "python",
      question: "Explain what happens in the current step",
      currentStep: {
        index: 1,
        totalSteps: 10,
        line: 3,
        title: "Reset running sum",
        explanation: "<b>total</b> drops below zero so we reset it.",
        vars: { res: 4, total: 0 },
      },
    });

    expect(response.status).toBe(200);
    expect(response.body.mode).toBe("deterministic");
    expect(response.body.reply).toContain("Step 2 / 10");
    expect(response.body.reply).toContain("line 3");
    expect(response.body.reply).toContain("res=4");
    expect(response.body.referencedLines).toContain(3);
  });

  it("uses configured LLM and extracts referenced line numbers", async () => {
    const customApp = createApp({
      generatorDeps: {
        env: { OPENAI_API_KEY: "test-key" },
        fetchFn: async () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content:
                      "At line 3 total becomes 0, while line 2 holds res=nums[0].",
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          ),
      },
    });

    const response = await request<{
      reply: string;
      mode: string;
      referencedLines: number[];
    }>(customApp, "POST", "/api/assistant/chat", {
      code: "def f(nums):\n    res = nums[0]\n    total = 0\n    return res",
      language: "python",
      question: "Why did total reset?",
    });

    expect(response.status).toBe(200);
    expect(response.body.mode).toBe("llm");
    expect(response.body.referencedLines).toEqual([3, 2]);
  });

  it("rejects empty questions with HTTP 400", async () => {
    const response = await request(app, "POST", "/api/assistant/chat", {
      code: "print(1)",
      language: "python",
      question: "   ",
    });
    expect(response.status).toBe(400);
  });
});
