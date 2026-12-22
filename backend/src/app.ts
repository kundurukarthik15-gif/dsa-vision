import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { z } from "zod";
import {
  getTrace,
  getTraceEntries,
  generateLinearSearchTrace,
  validateTrace,
} from "../../shared/index.js";
import { createAnonClient, createUserScopedClient } from "./supabase/client.js";
import { createRequireAuth } from "./middleware/requireAuth.js";
import { createProfileRouter } from "./routes/profile.js";
import { createProgressRouter } from "./routes/progress.js";
import { createGeneratorRouter } from "./routes/generator.js";
import { createVisualizersRouter } from "./routes/visualizers.js";
import { createProjectsRouter } from "./routes/projects.js";
import { createExecutionRunsRouter } from "./routes/executionRuns.js";
import { createAnalyzeRouter } from "./routes/analyze.js";
import { createAssistantRouter } from "./routes/assistant.js";
import { createCatalogRouter } from "./routes/catalog.js";
import { createPracticeRouter } from "./routes/practice.js";
import {
  generateVisualizerConfig,
  type GeneratorDependencies,
} from "./generator/traceGenerator.js";
import type { analyzeCode } from "./analyzer/codeAnalyzer.js";
import type { chatWithCoDeveloper } from "./assistant/coDeveloper.js";

export interface AppDependencies {
  getTrace: typeof getTrace;
  getTraceEntries: typeof getTraceEntries;
  generateLinearSearchTrace: typeof generateLinearSearchTrace;
  validateTrace: typeof validateTrace;
  createUserScopedClient: typeof createUserScopedClient;
  createAnonClient?: typeof createAnonClient;
  generateVisualizerConfig?: typeof generateVisualizerConfig;
  analyzeCode?: typeof analyzeCode;
  chatWithCoDeveloper?: typeof chatWithCoDeveloper;
  generatorDeps?: GeneratorDependencies;
  corsOrigins?: string[];
}

function parseCorsOrigins(rawOrigin: string | undefined): string[] {
  const source = rawOrigin && rawOrigin.trim() !== "" ? rawOrigin : "http://localhost:5173";
  return source
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");
}

const CustomLinearSearchRequestSchema = z
  .object({
    values: z.array(z.number().int()).optional(),
    array: z.array(z.number().int()).optional(),
    target: z.number().int(),
  })
  .refine((data) => data.values !== undefined || data.array !== undefined, {
    message: "Request body must include 'values' or 'array' as an array of integers.",
  });

export function createApp(customDeps: Partial<AppDependencies> = {}) {
  const deps: AppDependencies = {
    getTrace,
    getTraceEntries,
    generateLinearSearchTrace,
    validateTrace,
    createUserScopedClient,
    createAnonClient,
    ...customDeps,
  };
  const allowedOrigins = deps.corsOrigins ?? parseCorsOrigins(process.env.CORS_ORIGIN);
  const requireAuth = createRequireAuth({
    createUserScopedClient: deps.createUserScopedClient,
  });
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("CORS origin not allowed"));
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json());

  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  app.get("/api/traces", (_req: Request, res: Response) => {
    try {
      const entries = deps.getTraceEntries();
      const traces = entries.map(({ id, label, group }) => ({
        id,
        label,
        group,
      }));
      res.status(200).json({ traces });
    } catch (error) {
      console.error("Failed to retrieve algorithm traces:", error);
      res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to retrieve algorithm traces.",
      });
    }
  });

  // POST endpoint for custom trace generation
  app.post("/api/traces/:id/generate", (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    if (id !== "array-linear-search" && id !== "linear-search") {
      return res.status(404).json({
        error: "Not Found",
        message: `Algorithm "${id}" does not support custom generation.`,
      });
    }

    const parseResult = CustomLinearSearchRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: "Bad Request",
        message:
          "Invalid input: 'values' must be an array of integers and 'target' must be an integer.",
        details: parseResult.error.flatten(),
      });
    }

    const { target } = parseResult.data;
    const array = (parseResult.data.values ?? parseResult.data.array)!;

    try {
      const trace = deps.generateLinearSearchTrace({ array, target });
      const validated = deps.validateTrace(trace);
      return res.status(200).json({ trace: validated });
    } catch (error) {
      console.error(`Failed to generate custom trace for "${id}":`, error);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to generate custom trace.",
      });
    }
  });

  app.get("/api/traces/:id", (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!id || typeof id !== "string") {
      return res.status(400).json({
        error: "Bad Request",
        message: "Invalid or missing trace ID.",
      });
    }

    try {
      const trace = deps.getTrace(id);
      res.status(200).json({ trace });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Unknown algorithm ID")) {
        return res.status(404).json({
          error: "Not Found",
          message: `Algorithm trace with id "${id}" was not found.`,
        });
      }

      console.error(`Internal error processing algorithm trace "${id}":`, error);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to load algorithm trace.",
      });
    }
  });

  app.use(
    "/api/generator",
    createGeneratorRouter({
      generateVisualizerConfig: deps.generateVisualizerConfig,
      generatorDeps: deps.generatorDeps,
    })
  );
  app.use(
    "/api/catalog",
    createCatalogRouter({
      generateVisualizerConfig: deps.generateVisualizerConfig,
      generatorDeps: deps.generatorDeps,
    })
  );
  app.use("/api/practice", createPracticeRouter());
  app.use(
    "/api/analyze",
    createAnalyzeRouter({
      analyzeCode: deps.analyzeCode,
      generatorDeps: deps.generatorDeps,
    })
  );
  app.use(
    "/api/assistant",
    createAssistantRouter({
      chatWithCoDeveloper: deps.chatWithCoDeveloper,
      generatorDeps: deps.generatorDeps,
    })
  );
  app.use(
    "/api/visualizers",
    createVisualizersRouter({
      requireAuth,
      createAnonClient: deps.createAnonClient,
    })
  );
  app.use("/api/projects", createProjectsRouter({ requireAuth }));
  app.use("/api/execution-runs", createExecutionRunsRouter({ requireAuth }));
  app.use("/api/me", requireAuth, createProfileRouter());
  app.use("/api/progress", requireAuth, createProgressRouter());

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Error && err.message === "CORS origin not allowed") {
      return res.status(403).json({
        error: "Forbidden",
        message: "Origin not allowed by CORS policy.",
      });
    }

    const maybeHttpErr = err as { status?: unknown };
    if (err instanceof SyntaxError && maybeHttpErr.status === 400) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Malformed JSON request body.",
      });
    }

    console.error("Unhandled Express error:", err);
    return res.status(500).json({
      error: "Internal Server Error",
      message: "An unexpected error occurred.",
    });
  });

  return app;
}

export const app = createApp();
