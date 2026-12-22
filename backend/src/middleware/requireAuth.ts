import type { NextFunction, Request, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createUserScopedClient } from "../supabase/client.js";

export type UserRole = "student" | "admin";

export interface UserProfile {
  id: string;
  display_name: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface AuthContext {
  accessToken: string;
  user: {
    id: string;
    email: string;
    emailConfirmedAt: string;
  };
  profile: UserProfile;
  supabase: SupabaseClient;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
}

export interface RequireAuthDependencies {
  createUserScopedClient?: (accessToken: string) => SupabaseClient;
}

function extractBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== "string") {
    return null;
  }

  const trimmed = authHeader.trim();
  const match = /^Bearer\s+([^\s]+)$/i.exec(trimmed);
  if (!match || !match[1]) {
    return null;
  }

  return match[1];
}

function isValidRole(value: unknown): value is UserRole {
  return value === "student" || value === "admin";
}

/**
 * Creates Express middleware that validates a Supabase Bearer access token via
 * `supabase.auth.getUser(accessToken)`, enforces verified email status, and
 * loads the authoritative user profile & role using a user-scoped client.
 */
export function createRequireAuth(deps: RequireAuthDependencies = {}) {
  const getUserClient = deps.createUserScopedClient ?? createUserScopedClient;

  return async function requireAuth(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const accessToken = extractBearerToken(req.headers.authorization);
    if (!accessToken) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Missing or malformed Authorization Bearer token.",
      });
      return;
    }

    let supabase: SupabaseClient;
    try {
      supabase = getUserClient(accessToken);
    } catch (error) {
      console.error("Failed to initialize user-scoped Supabase client:", error);
      res.status(500).json({
        error: "Internal Server Error",
        message: "Authentication service unavailable.",
      });
      return;
    }

    let verifiedUser: {
      id: string;
      email?: string | null;
      email_confirmed_at?: string | null;
      is_anonymous?: boolean;
    } | null = null;

    try {
      const { data, error } = await supabase.auth.getUser(accessToken);
      if (error || !data?.user) {
        res.status(401).json({
          error: "Unauthorized",
          message: "Invalid or expired authentication token.",
        });
        return;
      }
      verifiedUser = data.user;
    } catch (error) {
      console.error("Supabase getUser verification failed:", error);
      res.status(401).json({
        error: "Unauthorized",
        message: "Invalid or expired authentication token.",
      });
      return;
    }

    if (verifiedUser.is_anonymous === true) {
      res.status(403).json({
        error: "Forbidden",
        message: "Anonymous sessions are not permitted.",
      });
      return;
    }

    if (!verifiedUser.email || !verifiedUser.email_confirmed_at) {
      res.status(403).json({
        error: "Forbidden",
        message: "Email address must be verified before accessing this resource.",
      });
      return;
    }

    try {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, display_name, role, created_at, updated_at")
        .eq("id", verifiedUser.id)
        .maybeSingle();

      if (profileError) {
        console.error("Failed to load authenticated user profile:", profileError);
        res.status(500).json({
          error: "Internal Server Error",
          message: "Failed to load user profile.",
        });
        return;
      }

      if (!profile || profile.id !== verifiedUser.id || !isValidRole(profile.role)) {
        res.status(403).json({
          error: "Forbidden",
          message: "User profile is missing or invalid.",
        });
        return;
      }

      req.auth = {
        accessToken,
        user: {
          id: verifiedUser.id,
          email: verifiedUser.email,
          emailConfirmedAt: verifiedUser.email_confirmed_at,
        },
        profile: {
          id: profile.id,
          display_name: profile.display_name ?? null,
          role: profile.role,
          created_at: profile.created_at,
          updated_at: profile.updated_at,
        },
        supabase,
      };

      next();
    } catch (error) {
      console.error("Unexpected error loading user profile:", error);
      res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to load user profile.",
      });
    }
  };
}

export const requireAuth = createRequireAuth();

/**
 * Enforces an application role loaded from `public.profiles` (never from client input).
 */
export function requireRole(requiredRole: UserRole) {
  return function checkRole(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void {
    if (!req.auth) {
      res.status(401).json({
        error: "Unauthorized",
        message: "Authentication is required.",
      });
      return;
    }

    if (req.auth.profile.role !== requiredRole) {
      res.status(403).json({
        error: "Forbidden",
        message: "Insufficient permissions for this resource.",
      });
      return;
    }

    next();
  };
}
