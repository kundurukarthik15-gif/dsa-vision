import { describe, it, expect } from "vitest";
import http from "node:http";
import { Socket } from "node:net";
import type { Express } from "express";
import { app } from "../app.js";
import {
  VisualizerConfigSchema,
  validateTraceInvariants,
  type VisualizerConfig,
} from "../../../shared/index.js";
import type {
  CatalogCategory,
  CatalogTopic,
  CatalogPracticeQuestion,
} from "../catalog/algorithmCatalog.js";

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
        // plain text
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

describe("Phase 7.1 Backend Catalog & Practice APIs", () => {
  it("GET /api/catalog returns all 6 categories, > 20 topics, and supports filters", async () => {
    const res = await request<{
      categories: CatalogCategory[];
      topics: CatalogTopic[];
      totalTopics: number;
    }>(app, "GET", "/api/catalog");

    expect(res.status).toBe(200);
    expect(res.body.categories).toHaveLength(6);
    expect(res.body.totalTopics).toBeGreaterThan(20);
    expect(res.body.topics.length).toBeGreaterThan(20);

    const sortRes = await request<{ topics: CatalogTopic[] }>(
      app,
      "GET",
      "/api/catalog?category=sorting"
    );
    expect(sortRes.status).toBe(200);
    expect(sortRes.body.topics.some((t) => t.slug === "merge-sort")).toBe(true);
    expect(sortRes.body.topics.some((t) => t.slug === "quick-sort")).toBe(true);
  });

  it("GET /api/catalog/:slug returns topic details and 404 when missing", async () => {
    const res = await request<{ topic: CatalogTopic }>(
      app,
      "GET",
      "/api/catalog/graph-topological-sort"
    );
    expect(res.status).toBe(200);
    expect(res.body.topic.title).toContain("Topological Sort");
    expect(res.body.topic.sampleCode.python).toContain("topologicalSort");

    const missing = await request(app, "GET", "/api/catalog/nonexistent-slug");
    expect(missing.status).toBe(404);
  });

  it("POST /api/catalog/:slug/generate returns valid VisualizerConfig passing TraceValidator across catalog topics", async () => {
    const catalogRes = await request<{ topics: CatalogTopic[] }>(
      app,
      "GET",
      "/api/catalog"
    );
    expect(catalogRes.status).toBe(200);

    for (const topic of catalogRes.body.topics) {
      const genRes = await request<{ config: VisualizerConfig; mode: string }>(
        app,
        "POST",
        `/api/catalog/${topic.slug}/generate`,
        { language: "python" }
      );
      expect(genRes.status, `Failed to generate catalog topic ${topic.slug}`).toBe(200);
      const parsed = VisualizerConfigSchema.safeParse(genRes.body.config);
      expect(parsed.success, `Schema check failed for ${topic.slug}`).toBe(true);
      const validation = validateTraceInvariants(genRes.body.config);
      expect(
        validation,
        `Invariant check failed for ${topic.slug}: ${validation.errors.join("; ")}`
      ).toEqual({ valid: true, errors: [] });
    }
  });

  it("GET /api/practice/problems and /api/practice/summary return structured problem sets", async () => {
    const probsRes = await request<{
      problems: CatalogPracticeQuestion[];
      total: number;
    }>(app, "GET", "/api/practice/problems");
    expect(probsRes.status).toBe(200);
    expect(probsRes.body.total).toBeGreaterThan(20);
    expect(probsRes.body.problems[0]?.hints.length).toBeGreaterThan(0);
    expect(probsRes.body.problems[0]?.starterCode.python.length).toBeGreaterThan(0);

    const summaryRes = await request<{
      totalProblems: number;
      byCategory: Array<{ category: string; count: number }>;
      byDifficulty: { Easy: number; Medium: number; Hard: number };
    }>(app, "GET", "/api/practice/summary");
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.byCategory).toHaveLength(6);
    expect(
      summaryRes.body.byDifficulty.Easy +
        summaryRes.body.byDifficulty.Medium +
        summaryRes.body.byDifficulty.Hard
    ).toBe(summaryRes.body.totalProblems);
  });
});
