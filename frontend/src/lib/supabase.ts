import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function requireFrontendEnv(name: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(
      `Missing required frontend environment variable "${name}". Configure it in frontend/.env.local.`
    );
  }
  return value.trim();
}

const supabaseUrl = requireFrontendEnv(
  'VITE_SUPABASE_URL',
  import.meta.env.VITE_SUPABASE_URL
);
const supabasePublishableKey = requireFrontendEnv(
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabasePublishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
