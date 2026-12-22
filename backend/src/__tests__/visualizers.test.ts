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

interface StoredVisualizerRow {
  id: string;
  user_id: string;
  title: string;
  algorithm: string;
  template: string;
  language: string;
  source_code: string;
  config: VisualizerConfig;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

const VALID_CONFIG: VisualizerConfig = {
  meta: {
    title: "Bubble Sort Visualizer",
    algorithm: "bubble-sort",
    functionName: "bubbleSort",
    language: "python",
    timeComplexity: "O(n²)",
    spaceComplexity: "O(1)",
    template: "sort",
  },
  code: [{ line: 1, indent: 0, html: "def bubbleSort(arr):" }],
  watchVars: [{ name: "i", sublabel: "pass", color: "sky", role: "index" }],
  inputArray: [5, 1, 4],
  steps: [
    {
      line: 1,
      title: "Init",
      explanation: "Initialize sort",
      vars: { i: 0 },
      currentIndex: null,
      activeRange: null,
      bestRange: null,
      eventType: "init",
    },
  ],
};

interface TestResponse<T = Record<string, unknown>> {
  status: number;
  body: T;
}

function sendRequest<T = Record<string, unknown>>(
  targetApp: Express,
  method: string,
  url: string,
  options: { headers?: Record<string, string>; body?: unknown } = {}
): Promise<TestResponse<T>> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    const normalizedHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      normalizedHeaders[k.toLowerCase()] = v;
    }
    req.headers = { host: "localhost", ...normalizedHeaders };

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
        // raw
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

function createMockSupabaseApp(initialRows: StoredVisualizerRow[] = []) {
  const rows = [...initialRows];
  let seq = 1;

  const users: Record<string, { id: string; email: string; profile: UserProfile }> = {
    "token-alice": {
      id: "11111111-1111-4111-8111-111111111111",
      email: "alice@example.com",
      profile: {
        id: "11111111-1111-4111-8111-111111111111",
        display_name: "Alice",
        role: "student",
        created_at: "2026-12-15T00:00:00Z",
        updated_at: "2026-12-15T00:00:00Z",
      },
    },
    "token-bob": {
      id: "22222222-2222-4222-8222-222222222222",
      email: "bob@example.com",
      profile: {
        id: "22222222-2222-4222-8222-222222222222",
        display_name: "Bob",
        role: "student",
        created_at: "2026-12-15T00:00:00Z",
        updated_at: "2026-12-15T00:00:00Z",
      },
    },
  };

  function buildClient(actorId: string | null): SupabaseClient {
    return {
      auth: {
        getUser: async (token?: string) => {
          const entry = token ? users[token] : undefined;
          if (!entry) {
            return { data: { user: null }, error: { message: "Invalid token" } };
          }
          return {
            data: {
              user: {
                id: entry.id,
                email: entry.email,
                email_confirmed_at: "2026-12-15T00:00:00Z",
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
              eq: (_col: string, val: string) => ({
                maybeSingle: async () => {
                  const found = Object.values(users).find((u) => u.id === val);
                  return { data: found?.profile ?? null, error: null };
                },
              }),
            }),
          };
        }

        if (table !== "visualizers") {
          throw new Error(`Unexpected table ${table}`);
        }

        return {
          insert: (payload: Omit<StoredVisualizerRow, "id" | "created_at" | "updated_at">) => ({
            select: () => ({
              single: async () => {
                const id = `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${seq++}`;
                const now = "2026-12-15T12:00:00Z";
                const newRow: StoredVisualizerRow = {
                  id,
                  ...payload,
                  created_at: now,
                  updated_at: now,
                };
                rows.push(newRow);
                return { data: newRow, error: null };
              },
            }),
          }),
          select: () => {
            const filters: Array<{ col: string; val: unknown }> = [];
            const builder = {
              eq: (col: string, val: unknown) => {
                filters.push({ col, val });
                return builder;
              },
              order: async () => {
                const filtered = rows.filter((r) =>
                  filters.every((f) => r[f.col as keyof StoredVisualizerRow] === f.val)
                );
                return { data: filtered, error: null };
              },
              maybeSingle: async () => {
                const visible = rows.filter((r) => r.is_public || r.user_id === actorId);
                const found = visible.find((r) =>
                  filters.every((f) => r[f.col as keyof StoredVisualizerRow] === f.val)
                );
                return { data: found ?? null, error: null };
              },
            };
            return builder;
          },
          delete: () => {
            const filters: Array<{ col: string; val: unknown }> = [];
            const builder = {
              eq: (col: string, val: unknown) => {
                filters.push({ col, val });
                if (filters.length >= 2) {
                  const idx = rows.findIndex((r) =>
                    filters.every((f) => r[f.col as keyof StoredVisualizerRow] === f.val)
                  );
                  if (idx >= 0) rows.splice(idx, 1);
                  return Promise.resolve({ error: null });
                }
                return builder;
              },
            };
            return builder;
          },
        };
      },
    } as unknown as SupabaseClient;
  }

  return createApp({
    getTrace,
    getTraceEntries,
    generateLinearSearchTrace,
    validateTrace,
    createUserScopedClient: (token: string) => buildClient(users[token]?.id ?? null),
    createAnonClient: () => buildClient(null),
  });
}

describe("Visualizers API (/api/visualizers)", () => {
  it("rejects unauthenticated POST, GET /mine, and DELETE with 401", async () => {
    const testApp = createMockSupabaseApp();

    const postRes = await sendRequest(testApp, "POST", "/api/visualizers", {
      body: { code: "def bubbleSort(arr): pass", language: "python", config: VALID_CONFIG },
    });
    expect(postRes.status).toBe(401);

    const mineRes = await sendRequest(testApp, "GET", "/api/visualizers/mine");
    expect(mineRes.status).toBe(401);

    const delRes = await sendRequest(
      testApp,
      "DELETE",
      "/api/visualizers/11111111-1111-4111-8111-111111111111"
    );
    expect(delRes.status).toBe(401);
  });

  it("saves a validated visualizer on authenticated POST and lists it under /mine", async () => {
    const testApp = createMockSupabaseApp();

    const saveRes = await sendRequest<{
      id: string;
      url: string;
      embed: string;
    }>(testApp, "POST", "/api/visualizers", {
      headers: { Authorization: "Bearer token-alice" },
      body: {
        code: "def bubbleSort(arr): pass",
        language: "python",
        config: VALID_CONFIG,
      },
    });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.id).toBeTruthy();
    expect(saveRes.body.url).toBe(`/v/${saveRes.body.id}`);
    expect(saveRes.body.embed).toContain(`<iframe src="/v/${saveRes.body.id}"`);

    const mineRes = await sendRequest<{ visualizers: Array<{ id: string; title: string }> }>(
      testApp,
      "GET",
      "/api/visualizers/mine",
      { headers: { Authorization: "Bearer token-alice" } }
    );
    expect(mineRes.status).toBe(200);
    expect(mineRes.body.visualizers).toHaveLength(1);
    expect(mineRes.body.visualizers[0]?.title).toBe("Bubble Sort Visualizer");
  });

  it("returns 200 on public GET /:id when public, and 404 when private, missing, or invalid id", async () => {
    const publicId = "33333333-3333-4333-8333-333333333333";
    const privateId = "44444444-4444-4444-8444-444444444444";

    const testApp = createMockSupabaseApp([
      {
        id: publicId,
        user_id: "11111111-1111-4111-8111-111111111111",
        title: "Public Sort",
        algorithm: "bubble-sort",
        template: "sort",
        language: "python",
        source_code: "def bubbleSort(arr): pass",
        config: VALID_CONFIG,
        is_public: true,
        created_at: "2026-12-15T12:00:00Z",
        updated_at: "2026-12-15T12:00:00Z",
      },
      {
        id: privateId,
        user_id: "11111111-1111-4111-8111-111111111111",
        title: "Private Sort",
        algorithm: "bubble-sort",
        template: "sort",
        language: "python",
        source_code: "def bubbleSort(arr): pass",
        config: VALID_CONFIG,
        is_public: false,
        created_at: "2026-12-15T12:00:00Z",
        updated_at: "2026-12-15T12:00:00Z",
      },
    ]);

    const pubRes = await sendRequest<{ id: string; config: VisualizerConfig }>(
      testApp,
      "GET",
      `/api/visualizers/${publicId}`
    );
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.id).toBe(publicId);
    expect(pubRes.body.config.meta.template).toBe("sort");

    const privRes = await sendRequest(testApp, "GET", `/api/visualizers/${privateId}`);
    expect(privRes.status).toBe(404);

    const fakeRes = await sendRequest(testApp, "GET", "/api/visualizers/fakeid");
    expect(fakeRes.status).toBe(404);
  });

  it("returns 403 when non-owner attempts DELETE /:id and allows owner DELETE", async () => {
    const publicId = "55555555-5555-4555-8555-555555555555";
    const testApp = createMockSupabaseApp([
      {
        id: publicId,
        user_id: "11111111-1111-4111-8111-111111111111",
        title: "Alice Visualizer",
        algorithm: "bubble-sort",
        template: "sort",
        language: "python",
        source_code: "def bubbleSort(arr): pass",
        config: VALID_CONFIG,
        is_public: true,
        created_at: "2026-12-15T12:00:00Z",
        updated_at: "2026-12-15T12:00:00Z",
      },
    ]);

    const bobDeleteRes = await sendRequest(testApp, "DELETE", `/api/visualizers/${publicId}`, {
      headers: { Authorization: "Bearer token-bob" },
    });
    expect(bobDeleteRes.status).toBe(403);

    const aliceDeleteRes = await sendRequest<{ deleted: boolean }>(
      testApp,
      "DELETE",
      `/api/visualizers/${publicId}`,
      { headers: { Authorization: "Bearer token-alice" } }
    );
    expect(aliceDeleteRes.status).toBe(200);
    expect(aliceDeleteRes.body.deleted).toBe(true);
  });
});
