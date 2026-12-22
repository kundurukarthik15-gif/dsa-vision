import { Router, type Response } from "express";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/requireAuth.js";

const UpdateProfileSchema = z
  .object({
    display_name: z
      .union([z.string().trim().max(100), z.null()])
      .transform((value) => (value === "" ? null : value)),
  })
  .strict();

export function createProfileRouter(): Router {
  const router = Router();

  router.get("/", (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
    }

    return res.status(200).json({
      profile: auth.profile,
      user: {
        id: auth.user.id,
        email: auth.user.email,
      },
    });
  });

  router.patch("/", async (req: AuthenticatedRequest, res: Response) => {
    const auth = req.auth;
    if (!auth) {
      return res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Request body must be a JSON object containing only 'display_name'.",
      });
    }

    const parsed = UpdateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Only 'display_name' (string up to 100 chars or null) can be updated.",
        details: parsed.error.flatten(),
      });
    }

    try {
      const { data, error } = await auth.supabase
        .from("profiles")
        .update({ display_name: parsed.data.display_name })
        .eq("id", auth.user.id)
        .select("id, display_name, role, created_at, updated_at")
        .single();

      if (error) {
        if (error.code === "42501") {
          return res.status(403).json({
            error: "Forbidden",
            message: "Not permitted to update profile.",
          });
        }
        console.error("Failed to update profile:", error);
        return res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to update profile.",
        });
      }

      if (!data) {
        return res.status(404).json({
          error: "Not Found",
          message: "User profile not found.",
        });
      }

      return res.status(200).json({ profile: data });
    } catch (error) {
      console.error("Unexpected error updating profile:", error);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to update profile.",
      });
    }
  });

  return router;
}
