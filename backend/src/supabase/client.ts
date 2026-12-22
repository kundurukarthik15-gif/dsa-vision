import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function requireServerEnv(name: string): string {
  const value = process.env[name];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(
      `Missing required server environment variable "${name}". Configure it in backend/.env.`
    );
  }
  return value.trim();
}

/**
 * Creates a per-request, user-scoped Supabase client using the public
 * publishable key and the caller's verified Bearer access token so Postgres
 * evaluates RLS policies under the authenticated user.
 */
export function createUserScopedClient(accessToken: string): SupabaseClient {
  const token = typeof accessToken === "string" ? accessToken.trim() : "";
  if (token === "") {
    throw new Error("createUserScopedClient requires a non-empty access token.");
  }

  const supabaseUrl = requireServerEnv("SUPABASE_URL");
  const publishableKey = requireServerEnv("SUPABASE_PUBLISHABLE_KEY");

  return createClient(supabaseUrl, publishableKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Creates a stateless anonymous Supabase client using only the public
 * publishable key so public routes evaluate RLS as `anon` without ever
 * touching `SUPABASE_SECRET_KEY`.
 */
export function createAnonClient(): SupabaseClient {
  const supabaseUrl = requireServerEnv("SUPABASE_URL");
  const publishableKey = requireServerEnv("SUPABASE_PUBLISHABLE_KEY");

  return createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

let adminClientInstance: SupabaseClient | null = null;

/**
 * Lazily creates a server-only administrative Supabase client using
 * `SUPABASE_SECRET_KEY`. This client bypasses RLS and must never be used
 * for ordinary student requests.
 */
export function createAdminClient(): SupabaseClient {
  if (adminClientInstance) {
    return adminClientInstance;
  }

  const supabaseUrl = requireServerEnv("SUPABASE_URL");
  const secretKey = requireServerEnv("SUPABASE_SECRET_KEY");

  adminClientInstance = createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return adminClientInstance;
}
