import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { VisualizerConfigSchema } from "../../../shared/visualizerConfig.js";
import type { AuthenticatedRequest } from "../middleware/requireAuth.js";
import { createAnonClient } from "../supabase/client.js";

const UuidSchema = z.string().uuid();

const SaveVisualizerBodySchema = z.object({
  code: z.string().trim().min(1, "Source code is required.").max(20000),
  language: z.enum(["python", "javascript"]),
  config: VisualizerConfigSchema,
  is_public: z.boolean().optional(),
});

export interface VisualizersRouterDeps {
  requireAuth: (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => void | Promise<void>;
  createAnonClient?: typeof createAnonClient;
}

export function createVisualizersRouter(deps: VisualizersRouterDeps): Router {
  const router = Router();
  const getAnonClient = deps.createAnonClient ?? createAnonClient;

  router.post(
    "/",
    deps.requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const auth = req.auth;
      if (!auth) {
        return res.status(401).json({
          error: "Unauthorized",
          message: "Authentication is required.",
        });
      }

      const parsed = SaveVisualizerBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: "Bad Request",
          message: "Invalid visualizer save payload.",
          details: parsed.error.flatten(),
        });
      }

      const { code, language, config, is_public } = parsed.data;

      try {
        const { data, error } = await auth.supabase
          .from("visualizers")
          .insert({
            user_id: auth.user.id,
            title: config.meta.title,
            algorithm: config.meta.algorithm,
            template: config.meta.template,
            language,
            source_code: code,
            config,
            is_public: is_public ?? true,
          })
          .select("id, title, algorithm, template, language, created_at")
          .single();

        if (error) {
          if (error.code === "42501") {
            return res.status(403).json({
              error: "Forbidden",
              message: "Not permitted to save visualizer.",
            });
          }
          console.error("Failed to save visualizer:", error);
          return res.status(500).json({
            error: "Internal Server Error",
            message: "Failed to save visualizer.",
          });
        }

        if (!data) {
          return res.status(500).json({
            error: "Internal Server Error",
            message: "Visualizer insert returned empty result.",
          });
        }

        const url = `/v/${data.id}`;
        const embed = `<iframe src="${url}" width="100%" height="720" style="border:1px solid #1f2937;border-radius:12px" title="DSA Vision Visualizer"></iframe>`;

        return res.status(200).json({
          id: data.id,
          url,
          embed,
          visualizer: data,
        });
      } catch (err) {
        console.error("Unexpected error saving visualizer:", err);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to save visualizer.",
        });
      }
    }
  );

  router.get(
    "/mine",
    deps.requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const auth = req.auth;
      if (!auth) {
        return res.status(401).json({
          error: "Unauthorized",
          message: "Authentication is required.",
        });
      }

      try {
        const { data, error } = await auth.supabase
          .from("visualizers")
          .select("id, title, algorithm, template, language, created_at")
          .eq("user_id", auth.user.id)
          .order("created_at", { ascending: false });

        if (error) {
          console.error("Failed to load user visualizers:", error);
          return res.status(500).json({
            error: "Internal Server Error",
            message: "Failed to load saved visualizers.",
          });
        }

        return res.status(200).json({
          visualizers: data ?? [],
        });
      } catch (err) {
        console.error("Unexpected error loading user visualizers:", err);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to load saved visualizers.",
        });
      }
    }
  );

  router.get("/:id", async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!id || !UuidSchema.safeParse(id).success) {
      return res.status(404).json({
        error: "Not Found",
        message: "Visualizer not found.",
      });
    }

    try {
      const anonClient = getAnonClient();
      const { data, error } = await anonClient
        .from("visualizers")
        .select("id, title, algorithm, template, language, config, created_at")
        .eq("id", id)
        .eq("is_public", true)
        .maybeSingle();

      if (error) {
        console.error("Failed to fetch public visualizer:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to load visualizer.",
        });
      }

      if (!data) {
        return res.status(404).json({
          error: "Not Found",
          message: "Visualizer not found.",
        });
      }

      return res.status(200).json({
        id: data.id,
        title: data.title,
        algorithm: data.algorithm,
        template: data.template,
        language: data.language,
        config: data.config,
        created_at: data.created_at,
      });
    } catch (err) {
      console.error("Unexpected error loading public visualizer:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to load visualizer.",
      });
    }
  });

  router.delete(
    "/:id",
    deps.requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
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
          message: "Visualizer not found.",
        });
      }

      try {
        const { data: existing, error: fetchError } = await auth.supabase
          .from("visualizers")
          .select("id, user_id")
          .eq("id", id)
          .maybeSingle();

        if (fetchError) {
          console.error("Failed to check visualizer ownership:", fetchError);
          return res.status(500).json({
            error: "Internal Server Error",
            message: "Failed to delete visualizer.",
          });
        }

        if (!existing) {
          return res.status(404).json({
            error: "Not Found",
            message: "Visualizer not found.",
          });
        }

        if (existing.user_id !== auth.user.id) {
          return res.status(403).json({
            error: "Forbidden",
            message: "You do not have permission to delete this visualizer.",
          });
        }

        const { error: deleteError } = await auth.supabase
          .from("visualizers")
          .delete()
          .eq("id", id)
          .eq("user_id", auth.user.id);

        if (deleteError) {
          if (deleteError.code === "42501") {
            return res.status(403).json({
              error: "Forbidden",
              message: "You do not have permission to delete this visualizer.",
            });
          }
          console.error("Failed to delete visualizer:", deleteError);
          return res.status(500).json({
            error: "Internal Server Error",
            message: "Failed to delete visualizer.",
          });
        }

        return res.status(200).json({ deleted: true, id });
      } catch (err) {
        console.error("Unexpected error deleting visualizer:", err);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to delete visualizer.",
        });
      }
    }
  );

  return router;
}
