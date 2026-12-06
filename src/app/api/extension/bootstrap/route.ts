import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { handleCorsPreflight, withCors } from "@/lib/cors";

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

/**
 * Bootstrap endpoint for the ResuMake Chrome Extension:
 * Returns authenticated user info, active Master Resume, and Autofill Profile/Q&A.
 */
export async function GET(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    const [{ data: profile }, { data: resumes }] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("resumes")
        .select(
          "resume_id,title,is_master,personal_details,skills,ats_score,share_token,target_company,target_role,created_at"
        )
        .eq("user_id", user.id)
        .order("is_master", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const list = resumes || [];
    const masterResume = list.find((r) => r.is_master) || list[0] || null;

    return withCors(
      NextResponse.json({
        user: {
          id: user.id,
          email: user.email,
        },
        masterResume,
        profile: profile || null,
        recentResumes: list,
      }),
      req
    );
  } catch (error) {
    console.error("GET /api/extension/bootstrap error:", error);
    return withCors(
      NextResponse.json({ error: "Failed to bootstrap extension." }, { status: 500 }),
      req
    );
  }
}
