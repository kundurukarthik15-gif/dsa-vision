import { Router, type NextFunction, type Response } from "express";
import { z } from "zod";
import {
  AnalysisSchema,
  SupportedCodeLanguageSchema,
} from "../../../shared/analysisSchema.js";
import { VisualizerConfigSchema } from "../../../shared/visualizerConfig.js";
import type { AuthenticatedRequest } from "../middleware/requireAuth.js";

const UuidSchema = z.string().uuid();

const CreateExecutionRunSchema = z.object({
  project_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1, "Run title is required.").max(120),
  algorithm: z.string().trim().min(1).max(80),
  template: z.string().trim().min(1).max(40),
  language: SupportedCodeLanguageSchema,
  source_code: z.string().trim().min(1, "Source code is required.").max(20000),
  instructions: z.string().max(300).nullable().optional(),
  verification_source: z.string().max(40).nullable().optional(),
  config: VisualizerConfigSchema,
  analysis: AnalysisSchema.nullable().optional(),
});

const RUN_SELECT_COLUMNS =
  "id, project_id, title, algorithm, template, language, source_code, instructions, verification_source, config, analysis, created_at";

export interface ExecutionRunsRouterDeps {
  requireAuth: (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => void | Promise<void>;
}

export function createExecutionRunsRouter(deps: ExecutionRunsRouterDeps): Router {
  const router = Router();
  router.use(deps.requireAuth);

  router.get("/", async (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
    }

    const rawProjectId = req.query.project_id;
    const projectId =
      typeof rawProjectId === "string" && rawProjectId.trim() !== ""
        ? rawProjectId.trim()
        : null;

    if (projectId && !UuidSchema.safeParse(projectId).success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "project_id must be a valid UUID.",
      });
    }

    try {
      let query = auth.supabase
        .from("execution_runs")
        .select(RUN_SELECT_COLUMNS)
        .eq("user_id", auth.user.id);

      if (projectId) {
        query = query.eq("project_id", projectId);
      }

      const { data, error } = await query
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        console.error("Failed to list execution runs:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to load execution runs.",
        });
      }

      return res.status(200).json({ runs: data ?? [] });
    } catch (err) {
      console.error("Unexpected error listing execution runs:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to load execution runs.",
      });
    }
  });

  router.post("/", async (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
    }

    const parsed = CreateExecutionRunSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Invalid execution run payload.",
        details: parsed.error.flatten(),
      });
    }

    const body = parsed.data;
    try {
      const { data, error } = await auth.supabase
        .from("execution_runs")
        .insert({
          user_id: auth.user.id,
          project_id: body.project_id ?? null,
          title: body.title,
          algorithm: body.algorithm,
          template: body.template,
          language: body.language,
          source_code: body.source_code,
          instructions: body.instructions ?? null,
          verification_source:
            body.verification_source ?? body.config.meta.verification?.source ?? null,
          config: body.config,
          analysis: body.analysis ?? null,
        })
        .select(RUN_SELECT_COLUMNS)
        .single();

      if (error) {
        if (error.code === "42501") {
          return res.status(403).json({
            error: "Forbidden",
            message: "Not permitted to save execution run.",
          });
        }
        console.error("Failed to create execution run:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to save execution run.",
        });
      }

      return res.status(201).json({ run: data });
    } catch (err) {
      console.error("Unexpected error saving execution run:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to save execution run.",
      });
    }
  });

  router.delete("/:id", async (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
    }

    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !UuidSchema.safeParse(id).success) {
      return res.status(404).json({
        error: "Not Found",
        message: "Execution run not found.",
      });
    }

    try {
      const { data: existing, error: fetchError } = await auth.supabase
        .from("execution_runs")
        .select("id, user_id")
        .eq("id", id)
        .maybeSingle();

      if (fetchError) {
        console.error("Failed to check execution run ownership:", fetchError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to delete execution run.",
        });
      }

      if (!existing) {
        return res.status(404).json({
          error: "Not Found",
          message: "Execution run not found.",
        });
      }

      if (existing.user_id !== auth.user.id) {
        return res.status(403).json({
          error: "Forbidden",
          message: "You do not have permission to delete this execution run.",
        });
      }

      const { error: deleteError } = await auth.supabase
        .from("execution_runs")
        .delete()
        .eq("id", id)
        .eq("user_id", auth.user.id);

      if (deleteError) {
        console.error("Failed to delete execution run:", deleteError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to delete execution run.",
        });
      }

      return res.status(200).json({ deleted: true, id });
    } catch (err) {
      console.error("Unexpected error deleting execution run:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to delete execution run.",
      });
    }
  });

  return router;
}
