import { describe, it, expect, vi } from "vitest";
import http from "node:http";
import { Socket } from "node:net";
import express, { type Express } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApp } from "../app.js";
import { createRequireAuth, requireRole, type UserProfile } from "../middleware/requireAuth.js";

interface TestResponse<T = any> {
  status: number;
  headers: http.OutgoingHttpHeaders;
  body: T;
}

function sendRequest<T = any>(
  targetApp: Express,
  method: string,
  url: string,
  options: {
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
): Promise<TestResponse<T>> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "localhost", ...(options.headers ?? {}) };

    const res = new http.ServerResponse(req);
    let resBody = "";

    res.write = function (chunk: unknown) {
      if (chunk) resBody += String(chunk);
      return true;
    };

    res.end = function (chunk?: unknown) {
      if (chunk) resBody += String(chunk);
      let parsed = resBody as unknown as T;
      try {
        parsed = JSON.parse(resBody) as T;
      } catch {
        // Keep raw body
      }
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: parsed,
      });
      return this;
    };

    if (options.body !== undefined) {
      const payload = JSON.stringify(options.body);
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = String(Buffer.byteLength(payload));
      req.push(payload);
    }
    req.push(null);

    targetApp.handle(req, res, (err: unknown) => {
      if (err) reject(err);
    });
  });
}

interface MockAuthUser {
  id: string;
  email: string | null;
  email_confirmed_at: string | null;
  is_anonymous?: boolean;
}

interface MockProblem {
  id: string;
  slug: string;
  title: string;
  category: string;
  is_published: boolean;
}

interface MockProgressRow {
  id: string;
  user_id: string;
  problem_id: string;
  status: "not_started" | "in_progress" | "completed";
  last_step_index: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MockStore {
  tokens: Record<
    string,
    { user: MockAuthUser | null; error?: { message: string; status?: number } | null }
  >;
  profiles: Record<string, UserProfile>;
  problems: MockProblem[];
  progress: MockProgressRow[];
}

function createDefaultStore(): MockStore {
  return {
    tokens: {
      "token-alice": {
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "alice@example.com",
          email_confirmed_at: "2026-12-07T08:00:00Z",
        },
      },
      "token-bob": {
        user: {
          id: "22222222-2222-4222-8222-222222222222",
          email: "bob@example.com",
          email_confirmed_at: "2026-12-07T08:00:00Z",
        },
      },
      "token-admin": {
        user: {
          id: "33333333-3333-4333-8333-333333333333",
          email: "admin@example.com",
          email_confirmed_at: "2026-12-07T08:00:00Z",
        },
      },
      "token-unverified": {
        user: {
          id: "44444444-4444-4444-8444-444444444444",
          email: "unverified@example.com",
          email_confirmed_at: null,
        },
      },
      "token-anon-user": {
        user: {
          id: "55555555-5555-4555-8555-555555555555",
          email: null,
          email_confirmed_at: null,
          is_anonymous: true,
        },
      },
      "token-expired": {
        user: null,
        error: { message: "JWT expired", status: 401 },
      },
    },
    profiles: {
      "11111111-1111-4111-8111-111111111111": {
        id: "11111111-1111-4111-8111-111111111111",
        display_name: "Alice",
        role: "student",
        created_at: "2026-12-07T08:00:00Z",
        updated_at: "2026-12-07T08:00:00Z",
      },
      "22222222-2222-4222-8222-222222222222": {
        id: "22222222-2222-4222-8222-222222222222",
        display_name: "Bob",
        role: "student",
        created_at: "2026-12-07T08:00:00Z",
        updated_at: "2026-12-07T08:00:00Z",
      },
      "33333333-3333-4333-8333-333333333333": {
        id: "33333333-3333-4333-8333-333333333333",
        display_name: "Admin",
        role: "admin",
        created_at: "2026-12-07T08:00:00Z",
        updated_at: "2026-12-07T08:00:00Z",
      },
      "44444444-4444-4444-8444-444444444444": {
        id: "44444444-4444-4444-8444-444444444444",
        display_name: "Unverified",
        role: "student",
        created_at: "2026-12-07T08:00:00Z",
        updated_at: "2026-12-07T08:00:00Z",
      },
    },
    problems: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        slug: "array-linear-search",
        title: "Linear Search",
        category: "dsa",
        is_published: true,
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        slug: "unpublished-algo",
        title: "Hidden Draft",
        category: "dsa",
        is_published: false,
      },
    ],
    progress: [
      {
        id: "p1111111-1111-4111-8111-111111111111",
        user_id: "11111111-1111-4111-8111-111111111111",
        problem_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        status: "in_progress",
        last_step_index: 2,
        completed_at: null,
        created_at: "2026-12-07T08:05:00Z",
        updated_at: "2026-12-07T08:06:00Z",
      },
      {
        id: "p2222222-2222-4222-8222-222222222222",
        user_id: "22222222-2222-4222-8222-222222222222",
        problem_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        status: "completed",
        last_step_index: 5,
        completed_at: "2026-12-07T08:10:00Z",
        created_at: "2026-12-07T08:05:00Z",
        updated_at: "2026-12-07T08:10:00Z",
      },
    ],
  };
}

function createMockSupabaseFactory(store: MockStore) {
  return vi.fn((accessToken: string): SupabaseClient => {
    const tokenRecord = store.tokens[accessToken];
    const activeUserId = tokenRecord?.user?.id ?? null;

    const client = {
      auth: {
        getUser: vi.fn(async (tokenArg?: string) => {
          const lookup = store.tokens[tokenArg ?? accessToken];
          if (!lookup) {
            return { data: { user: null }, error: { message: "Invalid JWT", status: 401 } };
          }
          if (lookup.error) {
            return { data: { user: null }, error: lookup.error };
          }
          return { data: { user: lookup.user }, error: null };
        }),
      },
      from(table: string) {
        if (table === "profiles") {
          let eqId: string | null = null;
          let pendingUpdate: { display_name?: string | null } | null = null;

          const executeSelect = () => {
            // Simulate RLS: authenticated user can only select own profile
            const row = eqId && eqId === activeUserId ? store.profiles[eqId] ?? null : null;
            return Promise.resolve({ data: row, error: null });
          };

          const chain: Record<string, unknown> = {
            select() {
              return chain;
            },
            eq(col: string, val: string) {
              if (col === "id") eqId = val;
              return chain;
            },
            update(patch: { display_name?: string | null }) {
              pendingUpdate = patch;
              return chain;
            },
            maybeSingle() {
              return executeSelect();
            },
            single() {
              if (pendingUpdate) {
                if (!eqId || eqId !== activeUserId || !store.profiles[eqId]) {
                  return Promise.resolve({
                    data: null,
                    error: { code: "PGRST116", message: "0 rows" },
                  });
                }
                const updated: UserProfile = {
                  ...store.profiles[eqId],
                  display_name: pendingUpdate.display_name ?? null,
                  updated_at: "2026-12-07T09:00:00Z",
                };
                store.profiles[eqId] = updated;
                return Promise.resolve({ data: updated, error: null });
              }
              return executeSelect();
            },
          };
          return chain;
        }

        if (table === "problems") {
          let eqSlug: string | null = null;
          const chain: Record<string, unknown> = {
            select() {
              return chain;
            },
            eq(col: string, val: string) {
              if (col === "slug") eqSlug = val;
              return chain;
            },
            maybeSingle() {
              // Simulate problems_select_published RLS
              const found =
                store.problems.find((p) => p.slug === eqSlug && p.is_published) ?? null;
              return Promise.resolve({ data: found, error: null });
            },
          };
          return chain;
        }

        if (table === "user_progress") {
          const chain: Record<string, unknown> = {
            select() {
              return chain;
            },
            eq() {
              return chain;
            },
            order() {
              // Simulate RLS: return only rows owned by activeUserId for published problems
              const rows = store.progress
                .filter((row) => row.user_id === activeUserId)
                .map((row) => {
                  const problem = store.problems.find(
                    (p) => p.id === row.problem_id && p.is_published
                  );
                  return problem ? { ...row, problem } : null;
                })
                .filter((row): row is NonNullable<typeof row> => row !== null);
              return Promise.resolve({ data: rows, error: null });
            },
          };
          return chain;
        }

        throw new Error(`Unexpected table query: ${table}`);
      },
      rpc(
        fnName: string,
        args: {
          p_problem_id: string;
          p_status: "not_started" | "in_progress" | "completed";
          p_last_step_index: number;
          p_reset: boolean;
        }
      ) {
        return {
          single() {
            if (fnName !== "upsert_user_progress") {
              return Promise.resolve({
                data: null,
                error: { code: "42883", message: `Unknown RPC ${fnName}` },
              });
            }
            if (!activeUserId) {
              return Promise.resolve({
                data: null,
                error: { code: "42501", message: "Authentication required" },
              });
            }

            const problem = store.problems.find(
              (p) => p.id === args.p_problem_id && p.is_published
            );
            if (!problem) {
              return Promise.resolve({
                data: null,
                error: { code: "42501", message: "Problem not found or unavailable" },
              });
            }

            const existingIndex = store.progress.findIndex(
              (row) => row.user_id === activeUserId && row.problem_id === args.p_problem_id
            );

            if (existingIndex === -1) {
              const created: MockProgressRow = {
                id: `p-${store.progress.length + 1}`,
                user_id: activeUserId,
                problem_id: args.p_problem_id,
                status: args.p_reset ? "not_started" : args.p_status,
                last_step_index: args.p_reset ? 0 : args.p_last_step_index,
                completed_at: !args.p_reset && args.p_status === "completed" ? "2026-12-07T09:00:00Z" : null,
                created_at: "2026-12-07T09:00:00Z",
                updated_at: "2026-12-07T09:00:00Z",
              };
              store.progress.push(created);
              return Promise.resolve({ data: created, error: null });
            }

            const existing = store.progress[existingIndex];
            const nextStatus = args.p_reset
              ? "not_started"
              : existing.status === "completed"
                ? "completed"
                : args.p_status === "not_started"
                  ? existing.status
                  : args.p_status;
            const nextStep = args.p_reset
              ? 0
              : args.p_status === "not_started"
                ? existing.last_step_index
                : args.p_last_step_index;
            const nextCompletedAt = args.p_reset
              ? null
              : nextStatus === "completed"
                ? existing.completed_at ?? "2026-12-07T09:00:00Z"
                : null;

            const updated: MockProgressRow = {
              ...existing,
              status: nextStatus,
              last_step_index: nextStep,
              completed_at: nextCompletedAt,
              updated_at: "2026-12-07T09:05:00Z",
            };
            store.progress[existingIndex] = updated;
            return Promise.resolve({ data: updated, error: null });
          },
        };
      },
    };

    return client as unknown as SupabaseClient;
  });
}

describe("Stage 2 Backend Authentication, Profile, and Progress APIs", () => {
  it("preserves guest access on public /health and /api/traces endpoints", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const app = createApp({ createUserScopedClient: factory });

    const healthRes = await sendRequest(app, "GET", "/health");
    expect(healthRes.status).toBe(200);

    const tracesRes = await sendRequest<{ traces: unknown[] }>(app, "GET", "/api/traces");
    expect(tracesRes.status).toBe(200);
    expect(tracesRes.body.traces).toHaveLength(6);
    expect(factory).not.toHaveBeenCalled();
  });

  it("rejects missing and malformed Authorization Bearer tokens with HTTP 401", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const app = createApp({ createUserScopedClient: factory });

    const missingProfile = await sendRequest(app, "GET", "/api/me");
    expect(missingProfile.status).toBe(401);

    const missingProgress = await sendRequest(app, "GET", "/api/progress");
    expect(missingProgress.status).toBe(401);

    for (const badHeader of [
      "Basic dXNlcjpwYXNz",
      "Bearer",
      "Bearer   ",
      "Bearer token-with extra-part",
      "Token token-alice",
    ]) {
      const res = await sendRequest(app, "GET", "/api/me", {
        headers: { authorization: badHeader },
      });
      expect(res.status).toBe(401);
    }

    expect(factory).not.toHaveBeenCalled();
  });

  it("rejects invalid and expired tokens verified via Supabase getUser(accessToken)", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const app = createApp({ createUserScopedClient: factory });

    const invalidRes = await sendRequest(app, "GET", "/api/me", {
      headers: { authorization: "Bearer unknown-token" },
    });
    expect(invalidRes.status).toBe(401);

    const expiredRes = await sendRequest(app, "GET", "/api/me", {
      headers: { authorization: "Bearer token-expired" },
    });
    expect(expiredRes.status).toBe(401);

    expect(factory).toHaveBeenCalledTimes(2);
    const firstClient = factory.mock.results[0].value;
    expect(firstClient.auth.getUser).toHaveBeenCalledWith("unknown-token");
  });

  it("rejects unverified emails and anonymous sessions with HTTP 403", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const app = createApp({ createUserScopedClient: factory });

    const unverifiedRes = await sendRequest<{ message: string }>(app, "GET", "/api/me", {
      headers: { authorization: "Bearer token-unverified" },
    });
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.message).toMatch(/verified/i);

    const anonRes = await sendRequest(app, "GET", "/api/progress", {
      headers: { authorization: "Bearer token-anon-user" },
    });
    expect(anonRes.status).toBe(403);
  });

  it("allows authenticated verified users to access /api/me and update only display_name", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const app = createApp({ createUserScopedClient: factory });

    const meRes = await sendRequest<{
      profile: UserProfile;
      user: { id: string; email: string };
    }>(app, "GET", "/api/me", {
      headers: { authorization: "Bearer token-alice" },
    });
    expect(meRes.status).toBe(200);
    expect(meRes.body.profile.id).toBe("11111111-1111-4111-8111-111111111111");
    expect(meRes.body.profile.role).toBe("student");
    expect(meRes.body.user.email).toBe("alice@example.com");

    const patchOk = await sendRequest<{ profile: UserProfile }>(app, "PATCH", "/api/me", {
      headers: { authorization: "Bearer token-alice" },
      body: { display_name: "  Alice Updated  " },
    });
    expect(patchOk.status).toBe(200);
    expect(patchOk.body.profile.display_name).toBe("Alice Updated");

    for (const forbiddenBody of [
      { id: "22222222-2222-4222-8222-222222222222" },
      { role: "admin" },
      { created_at: "2020-01-01T00:00:00Z" },
      { updated_at: "2020-01-01T00:00:00Z" },
      { display_name: "Alice", role: "admin" },
    ]) {
      const forbiddenRes = await sendRequest(app, "PATCH", "/api/me", {
        headers: { authorization: "Bearer token-alice" },
        body: forbiddenBody,
      });
      expect(forbiddenRes.status).toBe(400);
    }
  });

  it("blocks non-admin users from admin-protected routes and allows admin role", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const adminTestApp = express();
    const requireAuth = createRequireAuth({ createUserScopedClient: factory });

    adminTestApp.get("/api/admin/check", requireAuth, requireRole("admin"), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const studentAttempt = await sendRequest(adminTestApp, "GET", "/api/admin/check", {
      headers: { authorization: "Bearer token-alice" },
    });
    expect(studentAttempt.status).toBe(403);

    const adminAttempt = await sendRequest<{ ok: boolean }>(
      adminTestApp,
      "GET",
      "/api/admin/check",
      {
        headers: { authorization: "Bearer token-admin" },
      }
    );
    expect(adminAttempt.status).toBe(200);
    expect(adminAttempt.body.ok).toBe(true);
  });

  it("isolates Alice and Bob progress, rejects client user_id, and hides unpublished problems", async () => {
    const store = createDefaultStore();
    const factory = createMockSupabaseFactory(store);
    const app = createApp({ createUserScopedClient: factory });

    // Alice only sees her own progress (never Bob's)
    const aliceProgress = await sendRequest<{ progress: MockProgressRow[] }>(
      app,
      "GET",
      "/api/progress",
      {
        headers: {
          authorization: "Bearer token-alice",
          "x-user-id": "22222222-2222-4222-8222-222222222222",
        },
      }
    );
    expect(aliceProgress.status).toBe(200);
    expect(aliceProgress.body.progress).toHaveLength(1);
    expect(aliceProgress.body.progress[0].user_id).toBe(
      "11111111-1111-4111-8111-111111111111"
    );

    // Client-supplied user_id in PUT body is rejected
    const forgedUserRes = await sendRequest(app, "PUT", "/api/progress/array-linear-search", {
      headers: { authorization: "Bearer token-alice" },
      body: {
        user_id: "22222222-2222-4222-8222-222222222222",
        status: "completed",
        last_step_index: 3,
      },
    });
    expect(forgedUserRes.status).toBe(400);

    // Unpublished problems are hidden (404)
    const unpublishedRes = await sendRequest(app, "PUT", "/api/progress/unpublished-algo", {
      headers: { authorization: "Bearer token-alice" },
      body: {
        status: "in_progress",
        last_step_index: 1,
      },
    });
    expect(unpublishedRes.status).toBe(404);

    // Legitimate Alice update preserves Bob's separate progress row
    const aliceUpdate = await sendRequest<{ progress: MockProgressRow }>(
      app,
      "PUT",
      "/api/progress/array-linear-search",
      {
        headers: { authorization: "Bearer token-alice" },
        body: {
          status: "completed",
          last_step_index: 4,
        },
      }
    );
    expect(aliceUpdate.status).toBe(200);
    expect(aliceUpdate.body.progress.user_id).toBe(
      "11111111-1111-4111-8111-111111111111"
    );
    expect(aliceUpdate.body.progress.status).toBe("completed");
    expect(
      store.progress.find((r) => r.user_id === "22222222-2222-4222-8222-222222222222")
        ?.last_step_index
    ).toBe(5);
  });

  it("never invokes the admin client for student requests and enforces CORS allowlist", async () => {
    const previousSecret = process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SECRET_KEY;

    try {
      const store = createDefaultStore();
      const factory = createMockSupabaseFactory(store);
      const app = createApp({
        createUserScopedClient: factory,
        corsOrigins: ["http://localhost:5173"],
      });

      const res = await sendRequest(app, "GET", "/api/me", {
        headers: {
          authorization: "Bearer token-alice",
          origin: "http://localhost:5173",
        },
      });
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
      expect(factory).toHaveBeenCalledWith("token-alice");

      const disallowed = await sendRequest(app, "GET", "/api/me", {
        headers: {
          authorization: "Bearer token-alice",
          origin: "https://evil.example",
        },
      });
      expect(disallowed.status).toBe(403);
    } finally {
      if (previousSecret !== undefined) {
        process.env.SUPABASE_SECRET_KEY = previousSecret;
      }
    }
  });
});
