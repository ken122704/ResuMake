import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { handleCorsPreflight, withCors } from "@/lib/cors";
import type { JobMatchStatus } from "@/types/resume";

const VALID_STATUSES: JobMatchStatus[] = ["new", "saved", "applied", "dismissed"];

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

export async function GET(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const source = url.searchParams.get("source");

    let query = supabase
      .from("job_matches")
      .select("*")
      .eq("user_id", user.id)
      .order("match_score", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);

    if (status && VALID_STATUSES.includes(status as JobMatchStatus)) {
      query = query.eq("status", status);
    }
    if (source && source !== "all") {
      query = query.eq("source", source);
    }

    const { data, error } = await query;
    if (error) {
      return withCors(NextResponse.json({ error: error.message }, { status: 500 }), req);
    }

    return withCors(
      NextResponse.json({
        jobs: data || [],
        jsearchConfigured: Boolean(process.env.RAPIDAPI_KEY?.trim()),
      }),
      req
    );
  } catch (error) {
    console.error("GET /api/jobs error:", error);
    return withCors(
      NextResponse.json({ error: "Failed to load job matches." }, { status: 500 }),
      req
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    const body = (await req.json()) as { id?: string; status?: JobMatchStatus };
    if (!body.id || !body.status || !VALID_STATUSES.includes(body.status)) {
      return withCors(
        NextResponse.json({ error: "Valid job id and status are required." }, { status: 400 }),
        req
      );
    }

    const { data, error } = await supabase
      .from("job_matches")
      .update({ status: body.status })
      .eq("id", body.id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) {
      return withCors(NextResponse.json({ error: error.message }, { status: 500 }), req);
    }

    return withCors(NextResponse.json({ job: data }), req);
  } catch (error) {
    console.error("PATCH /api/jobs error:", error);
    return withCors(
      NextResponse.json({ error: "Failed to update job match." }, { status: 500 }),
      req
    );
  }
}
