import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Returns an Authorization header containing a fresh Supabase JWT.
 * Automatically refreshes the session if the token is expired or near expiry.
 */
export async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  let {
    data: { session },
  } = await supabase.auth.getSession();

  const isExpiringSoon =
    !session?.expires_at || session.expires_at * 1000 < Date.now() + 60_000;

  if (forceRefresh || !session?.access_token || isExpiringSoon) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed.session) {
      session = refreshed.session;
    }
  }

  if (!session?.access_token) {
    return {};
  }

  return {
    Authorization: `Bearer ${session.access_token}`,
  };
}

/**
 * Wrapper around fetch() that attaches a fresh Supabase Bearer token and
 * automatically retries once after refreshing the session on HTTP 401.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  const authHeaders = await getAuthHeaders(false);
  for (const [k, v] of Object.entries(authHeaders)) {
    headers.set(k, v);
  }

  let res = await fetch(input, { ...init, headers });

  if (res.status === 401) {
    const refreshedHeaders = await getAuthHeaders(true);
    if (refreshedHeaders.Authorization) {
      headers.set("Authorization", refreshedHeaders.Authorization);
      res = await fetch(input, { ...init, headers });
    }
  }

  return res;
}
