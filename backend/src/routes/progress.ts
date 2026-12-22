import { Router, type Response } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/requireAuth.js";

const UpsertProgressBodySchema = z
  .object({
    status: z.enum(["not_started", "in_progress", "completed"]).default("not_started"),
    last_step_index: z.number().int().min(0).default(0),
    reset: z.boolean().optional().default(false),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.status === "not_started" && value.last_step_index !== 0) {
      ctx.addIssue({
        code: "custom",
        message: "status 'not_started' requires last_step_index = 0.",
      });
    }
    if (value.reset && (value.status !== "not_started" || value.last_step_index !== 0)) {
      ctx.addIssue({
        code: "custom",
        message:
          "When reset is true, status must be 'not_started' and last_step_index must be 0.",
      });
    }
  });

export function createProgressRouter(): Router {
  const router = Router();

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
        .from("user_progress")
        .select(
          "id, user_id, problem_id, status, last_step_index, completed_at, created_at, updated_at, problem:problems!inner(id, slug, title, category)"
        )
        .eq("user_id", auth.user.id)
        .order("updated_at", { ascending: false });

      if (error) {
        console.error("Failed to fetch user progress:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to retrieve user progress.",
        });
      }

      return res.status(200).json({ progress: data ?? [] });
    } catch (error) {
      console.error("Unexpected error fetching user progress:", error);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to retrieve user progress.",
      });
    }
  });

  router.put("/:slug", async (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
    }

    const rawSlug = req.params.slug;
    const slug = (Array.isArray(rawSlug) ? rawSlug[0] : rawSlug)?.trim() ?? "";
    if (!slug) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Problem slug is required.",
      });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Request body must be a JSON object.",
      });
    }

    const parsed = UpsertProgressBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Invalid progress payload.",
        details: parsed.error.flatten(),
      });
    }

    try {
      // User-scoped lookup respects problems_select_published RLS; unpublished
      // or unknown slugs return null identically.
      const { data: problem, error: problemError } = await auth.supabase
        .from("problems")
        .select("id, slug")
        .eq("slug", slug)
        .maybeSingle();

      if (problemError) {
        console.error("Failed to resolve problem slug:", problemError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to resolve problem.",
        });
      }

      if (!problem) {
        return res.status(404).json({
          error: "Not Found",
          message: `Problem "${slug}" was not found.`,
        });
      }

      const { data: progress, error: rpcError } = await auth.supabase
        .rpc("upsert_user_progress", {
          p_problem_id: problem.id,
          p_status: parsed.data.status,
          p_last_step_index: parsed.data.last_step_index,
          p_reset: parsed.data.reset,
        })
        .single();

      if (rpcError) {
        if (rpcError.code === "22023" || rpcError.code === "22004") {
          return res.status(400).json({
            error: "Bad Request",
            message: rpcError.message || "Invalid progress update parameters.",
          });
        }
        if (rpcError.code === "42501") {
          return res.status(403).json({
            error: "Forbidden",
            message: "Not permitted to update progress for this problem.",
          });
        }
        console.error("Failed to save user progress:", rpcError);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to save user progress.",
        });
      }

      return res.status(200).json({ progress });
    } catch (error) {
      console.error("Unexpected error saving user progress:", error);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to save user progress.",
      });
    }
  });

  return router;
}
