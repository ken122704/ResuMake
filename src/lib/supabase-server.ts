import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

export interface AuthenticatedContext {
  supabase: SupabaseClient | null;
  user: User | null;
}

/**
 * Verifies the caller's Supabase identity for API routes and server handlers.
 * Supports both `Authorization: Bearer <jwt>` (web client & Chrome extension)
 * and `@supabase/ssr` cookie-based sessions.
 */
export async function getAuthenticatedSupabase(
  req?: Request
): Promise<AuthenticatedContext> {
  const authHeader = req?.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const client = createClient(supabaseUrl, supabaseAnonKey, {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      const {
        data: { user },
        error,
      } = await client.auth.getUser(token);

      if (!error && user) {
        return { supabase: client, user };
      }

      if (error) {
        console.warn("Supabase Bearer token verification failed:", error.message);
      }
    }
  }

  const cookieStore = await cookies();
  const ssrClient = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server components cannot mutate cookies directly; safe to ignore.
        }
      },
    },
  });

  const {
    data: { user },
    error,
  } = await ssrClient.auth.getUser();

  if (error || !user) {
    return { supabase: null, user: null };
  }

  return { supabase: ssrClient, user };
}
