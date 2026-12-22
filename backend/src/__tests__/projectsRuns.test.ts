import { describe, it, expect } from "vitest";
import http from "node:http";
import { Socket } from "node:net";
import type { Express } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "../app.js";
import {
  getTrace,
  getTraceEntries,
  generateLinearSearchTrace,
  validateTrace,
} from "../../../shared/index.js";
import type { VisualizerConfig } from "../../../shared/visualizerConfig.js";
import type { UserProfile } from "../middleware/requireAuth.js";

interface StoredProject {
  id: string;
  user_id: string;
  title: string;
  language: string;
  code: string;
  instructions: string | null;
  latest_analysis: unknown;
  latest_config: unknown;
  visualizer_id: string | null;
  created_at: string;
  updated_at: string;
}

interface StoredRun {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  algorithm: string;
  template: string;
  language: string;
  source_code: string;
  instructions: string | null;
  verification_source: string | null;
  config: VisualizerConfig;
  analysis: unknown;
  created_at: string;
}

const VALID_CONFIG: VisualizerConfig = {
  meta: {
    title: "Bubble Sort Test",
    algorithm: "bubble-sort",
    functionName: "bubbleSort",
    language: "python",
    timeComplexity: "O(n²)",
    spaceComplexity: "O(1)",
    template: "sort",
  },
  code: [{ line: 1, indent: 0, html: "def bubbleSort(arr):" }],
  watchVars: [{ name: "i", sublabel: "outer", color: "sky", role: "index" }],
  inputArray: [3, 1],
  steps: [
    {
      line: 1,
      title: "Init",
      explanation: "Start sort",
      vars: { i: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      eventType: "init",
    },
  ],
};

function sendRequest<T = Record<string, unknown>>(
  targetApp: Express,
  method: string,
  url: string,
  options: { headers?: Record<string, string>; body?: unknown } = {}
): Promise<{ status: number; body: T }> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      headers[k.toLowerCase()] = v;
    }
    req.headers = { host: "localhost", ...headers };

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
        // leave text
      }
      resolve({ status: res.statusCode, body: parsed as T });
      return res;
    }) as typeof res.end;

    if (options.body !== undefined) {
      const serialized = JSON.stringify(options.body);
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

function createMockApp() {
  const projectRows: StoredProject[] = [];
  const runRows: StoredRun[] = [];
  let seq = 1;

  const users: Record<string, { id: string; email: string; profile: UserProfile }> = {
    "token-alice": {
      id: "11111111-1111-4111-8111-111111111111",
      email: "alice@example.com",
      profile: {
        id: "11111111-1111-4111-8111-111111111111",
        display_name: "Alice",
        role: "student",
        created_at: "2026-12-21T00:00:00Z",
        updated_at: "2026-12-21T00:00:00Z",
      },
    },
    "token-bob": {
      id: "22222222-2222-4222-8222-222222222222",
      email: "bob@example.com",
      profile: {
        id: "22222222-2222-4222-8222-222222222222",
        display_name: "Bob",
        role: "student",
        created_at: "2026-12-21T00:00:00Z",
        updated_at: "2026-12-21T00:00:00Z",
      },
    },
  };

  function makeTableQuery(table: string) {
    const store: Array<Record<string, unknown>> =
      table === "projects"
        ? (projectRows as unknown as Array<Record<string, unknown>>)
        : (runRows as unknown as Array<Record<string, unknown>>);

    return {
      insert: (payload: Record<string, unknown>) => ({
        select: () => ({
          single: async () => {
            const now = new Date().toISOString();
            const row: Record<string, unknown> = {
              id: `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`,
              ...payload,
              created_at: now,
              updated_at: now,
            };
            store.push(row);
            return { data: row, error: null };
          },
        }),
      }),
      select: () => {
        const filters: Array<[string, unknown]> = [];
        const chain = {
          eq: (col: string, val: unknown) => {
            filters.push([col, val]);
            return chain;
          },
          order: () => chain,
          limit: async () => ({
            data: store.filter((r) => filters.every(([c, v]) => r[c] === v)),
            error: null,
          }),
          maybeSingle: async () => {
            const found = store.find((r) => filters.every(([c, v]) => r[c] === v)) ?? null;
            return { data: found, error: null };
          },
        };
        return chain;
      },
      update: (patch: Record<string, unknown>) => {
        const filters: Array<[string, unknown]> = [];
        const chain = {
          eq: (col: string, val: unknown) => {
            filters.push([col, val]);
            return chain;
          },
          select: () => ({
            single: async () => {
              const target = store.find((r) => filters.every(([c, v]) => r[c] === v));
              if (!target) return { data: null, error: { message: "Not found" } };
              Object.assign(target, patch, { updated_at: new Date().toISOString() });
              return { data: target, error: null };
            },
          }),
        };
        return chain;
      },
      delete: () => {
        const filters: Array<[string, unknown]> = [];
        const chain = {
          eq: (col: string, val: unknown) => {
            filters.push([col, val]);
            return chain;
          },
          then: (
            onFulfilled: (value: { data: null; error: null }) => unknown
          ) => {
            for (let i = store.length - 1; i >= 0; i -= 1) {
              const row = store[i]!;
              if (filters.every(([c, v]) => row[c] === v)) {
                store.splice(i, 1);
              }
            }
            return Promise.resolve({ data: null, error: null }).then(onFulfilled);
          },
        };
        return chain;
      },
    };
  }

  return createApp({
    getTrace,
    getTraceEntries,
    generateLinearSearchTrace,
    validateTrace,
    createUserScopedClient: (accessToken: string) =>
      ({
        auth: {
          getUser: async (token?: string) => {
            const entry = users[token ?? accessToken];
            if (!entry) {
              return { data: { user: null }, error: { message: "Invalid token" } };
            }
            return {
              data: {
                user: {
                  id: entry.id,
                  email: entry.email,
                  email_confirmed_at: "2026-12-21T00:00:00Z",
                },
              },
              error: null,
            };
          },
        },
        from: (table: string) => {
          if (table === "profiles") {
            return {
              select: () => ({
                eq: (_col: string, uid: string) => {
                  const loadProfile = async () => {
                    const entry = Object.values(users).find((u) => u.id === uid);
                    return { data: entry?.profile ?? null, error: null };
                  };
                  return {
                    single: loadProfile,
                    maybeSingle: loadProfile,
                  };
                },
              }),
            };
          }
          return makeTableQuery(table);
        },
      }) as unknown as SupabaseClient,
  });
}

describe("Phase 6.3 Projects & Execution Runs APIs", () => {
  it("enforces auth, CRUD lifecycle, and ownership on /api/projects", async () => {
    const app = createMockApp();

    const unauth = await sendRequest(app, "GET", "/api/projects");
    expect(unauth.status).toBe(401);

    const createRes = await sendRequest<{ project: { id: string; title: string } }>(
      app,
      "POST",
      "/api/projects",
      {
        headers: { Authorization: "Bearer token-alice" },
        body: {
          title: "My Bubble Sort",
          language: "python",
          code: "def bubbleSort(arr):\n    return arr",
          latest_config: VALID_CONFIG,
        },
      }
    );
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.project.id;

    const listAlice = await sendRequest<{ projects: Array<{ id: string }> }>(
      app,
      "GET",
      "/api/projects",
      { headers: { Authorization: "Bearer token-alice" } }
    );
    expect(listAlice.status).toBe(200);
    expect(listAlice.body.projects).toHaveLength(1);

    const bobPatch = await sendRequest(app, "PATCH", `/api/projects/${projectId}`, {
      headers: { Authorization: "Bearer token-bob" },
      body: { title: "Hijacked" },
    });
    expect(bobPatch.status).toBe(403);

    const alicePatch = await sendRequest<{ project: { title: string } }>(
      app,
      "PATCH",
      `/api/projects/${projectId}`,
      {
        headers: { Authorization: "Bearer token-alice" },
        body: { title: "Updated Bubble Sort" },
      }
    );
    expect(alicePatch.status).toBe(200);
    expect(alicePatch.body.project.title).toBe("Updated Bubble Sort");

    const aliceDel = await sendRequest(app, "DELETE", `/api/projects/${projectId}`, {
      headers: { Authorization: "Bearer token-alice" },
    });
    expect(aliceDel.status).toBe(200);
  });

  it("enforces auth, project filtering, and deletion on /api/execution-runs", async () => {
    const app = createMockApp();

    const unauth = await sendRequest(app, "GET", "/api/execution-runs");
    expect(unauth.status).toBe(401);

    const projRes = await sendRequest<{ project: { id: string } }>(
      app,
      "POST",
      "/api/projects",
      {
        headers: { Authorization: "Bearer token-alice" },
        body: {
          title: "Sort Workspace",
          language: "python",
          code: "def bubbleSort(arr):\n    return arr",
        },
      }
    );
    const projId = projRes.body.project.id;

    const runRes = await sendRequest<{ run: { id: string; project_id: string | null } }>(
      app,
      "POST",
      "/api/execution-runs",
      {
        headers: { Authorization: "Bearer token-alice" },
        body: {
          project_id: projId,
          title: "Run #1",
          algorithm: "bubble-sort",
          template: "sort",
          language: "python",
          source_code: "def bubbleSort(arr):\n    return arr",
          config: VALID_CONFIG,
        },
      }
    );
    expect(runRes.status).toBe(201);
    expect(runRes.body.run.project_id).toBe(projId);

    const filtered = await sendRequest<{ runs: Array<{ id: string }> }>(
      app,
      "GET",
      `/api/execution-runs?project_id=${projId}`,
      { headers: { Authorization: "Bearer token-alice" } }
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.runs).toHaveLength(1);

    const bobDelete = await sendRequest(
      app,
      "DELETE",
      `/api/execution-runs/${runRes.body.run.id}`,
      { headers: { Authorization: "Bearer token-bob" } }
    );
    expect(bobDelete.status).toBe(403);

    const aliceDelete = await sendRequest(
      app,
      "DELETE",
      `/api/execution-runs/${runRes.body.run.id}`,
      { headers: { Authorization: "Bearer token-alice" } }
    );
    expect(aliceDelete.status).toBe(200);
  });
});
