import { Router, type NextFunction, type Response } from "express";
import { z } from "zod";
import {
  AnalysisSchema,
  SupportedCodeLanguageSchema,
} from "../../../shared/analysisSchema.js";
import { VisualizerConfigSchema } from "../../../shared/visualizerConfig.js";
import type { AuthenticatedRequest } from "../middleware/requireAuth.js";

const UuidSchema = z.string().uuid();

const CreateProjectSchema = z.object({
  title: z.string().trim().min(1, "Project title is required.").max(120),
  language: SupportedCodeLanguageSchema,
  code: z.string().trim().min(1, "Source code is required.").max(20000),
  instructions: z.string().max(300).nullable().optional(),
  latest_analysis: AnalysisSchema.nullable().optional(),
  latest_config: VisualizerConfigSchema.nullable().optional(),
  visualizer_id: z.string().uuid().nullable().optional(),
});

const UpdateProjectSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    language: SupportedCodeLanguageSchema.optional(),
    code: z.string().trim().min(1).max(20000).optional(),
    instructions: z.string().max(300).nullable().optional(),
    latest_analysis: AnalysisSchema.nullable().optional(),
    latest_config: VisualizerConfigSchema.nullable().optional(),
    visualizer_id: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable field is required.",
  });

const PROJECT_SELECT_COLUMNS =
  "id, title, language, code, instructions, latest_analysis, latest_config, visualizer_id, created_at, updated_at";

export interface ProjectsRouterDeps {
  requireAuth: (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => void | Promise<void>;
}

export function createProjectsRouter(deps: ProjectsRouterDeps): Router {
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

    try {
      const { data, error } = await auth.supabase
        .from("projects")
        .select(PROJECT_SELECT_COLUMNS)
        .eq("user_id", auth.user.id)
        .order("updated_at", { ascending: false })
        .limit(50);

      if (error) {
        console.error("Failed to list projects:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to load projects.",
        });
      }

      return res.status(200).json({ projects: data ?? [] });
    } catch (err) {
      console.error("Unexpected error listing projects:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to load projects.",
      });
    }
  });

  router.get("/:id", async (req: AuthenticatedRequest, res: Response) => {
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
        message: "Project not found.",
      });
    }

    try {
      const { data, error } = await auth.supabase
        .from("projects")
        .select(`${PROJECT_SELECT_COLUMNS}, user_id`)
        .eq("id", id)
        .maybeSingle();

      if (error) {
        console.error("Failed to load project:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to load project.",
        });
      }

      if (!data) {
        return res.status(404).json({
          error: "Not Found",
          message: "Project not found.",
        });
      }

      if (data.user_id !== auth.user.id) {
        return res.status(403).json({
          error: "Forbidden",
          message: "You do not have permission to access this project.",
        });
      }

      const { user_id: _ownerId, ...project } = data;
      return res.status(200).json({ project });
    } catch (err) {
      console.error("Unexpected error fetching project:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to load project.",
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

    const parsed = CreateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Invalid project payload.",
        details: parsed.error.flatten(),
      });
    }

    const body = parsed.data;
    try {
      const { data, error } = await auth.supabase
        .from("projects")
        .insert({
          user_id: auth.user.id,
          title: body.title,
          language: body.language,
          code: body.code,
          instructions: body.instructions ?? null,
          latest_analysis: body.latest_analysis ?? null,
          latest_config: body.latest_config ?? null,
          visualizer_id: body.visualizer_id ?? null,
        })
        .select(PROJECT_SELECT_COLUMNS)
        .single();

      if (error) {
        if (error.code === "42501") {
          return res.status(403).json({
            error: "Forbidden",
            message: "Not permitted to create project.",
          });
        }
        console.error("Failed to create project:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to save project.",
        });
      }

      return res.status(201).json({ project: data });
    } catch (err) {
      console.error("Unexpected error creating project:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to save project.",
      });
    }
  });

  router.patch("/:id", async (req: AuthenticatedRequest, res: Response) => {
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
        message: "Project not found.",
      });
    }

    const parsed = UpdateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Invalid project update payload.",
        details: parsed.error.flatten(),
      });
    }

    try {
      const { data: existing, error: fetchError } = await auth.supabase
        .from("projects")
        .select("id, user_id")
        .eq("id", id)
        .maybeSingle();

      if (fetchError) {
        console.error("Failed to check project ownership:", fetchError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to update project.",
        });
      }

      if (!existing) {
        return res.status(404).json({
          error: "Not Found",
          message: "Project not found.",
        });
      }

      if (existing.user_id !== auth.user.id) {
        return res.status(403).json({
          error: "Forbidden",
          message: "You do not have permission to update this project.",
        });
      }

      const { data, error } = await auth.supabase
        .from("projects")
        .update(parsed.data)
        .eq("id", id)
        .eq("user_id", auth.user.id)
        .select(PROJECT_SELECT_COLUMNS)
        .single();

      if (error) {
        console.error("Failed to update project:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to update project.",
        });
      }

      return res.status(200).json({ project: data });
    } catch (err) {
      console.error("Unexpected error updating project:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to update project.",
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
        message: "Project not found.",
      });
    }

    try {
      const { data: existing, error: fetchError } = await auth.supabase
        .from("projects")
        .select("id, user_id")
        .eq("id", id)
        .maybeSingle();

      if (fetchError) {
        console.error("Failed to check project ownership:", fetchError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to delete project.",
        });
      }

      if (!existing) {
        return res.status(404).json({
          error: "Not Found",
          message: "Project not found.",
        });
      }

      if (existing.user_id !== auth.user.id) {
        return res.status(403).json({
          error: "Forbidden",
          message: "You do not have permission to delete this project.",
        });
      }

      const { error: deleteError } = await auth.supabase
        .from("projects")
        .delete()
        .eq("id", id)
        .eq("user_id", auth.user.id);

      if (deleteError) {
        console.error("Failed to delete project:", deleteError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to delete project.",
        });
      }

      return res.status(200).json({ deleted: true, id });
    } catch (err) {
      console.error("Unexpected error deleting project:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to delete project.",
      });
    }
  });

  return router;
}
