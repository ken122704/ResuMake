import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import type { CustomQAItem } from "@/types/resume";

export async function GET(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [{ data: profile }, { data: resumes }] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("resumes")
        .select("resume_id,title,is_master,target_role,target_company,ats_score,created_at")
        .eq("user_id", user.id)
        .order("is_master", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

    return NextResponse.json({
      profile: profile || {
        user_id: user.id,
        target_roles: [],
        preferred_locations: ["Philippines", "Remote"],
        remote_only: true,
        expected_salary: "",
        notice_period: "",
        work_authorization: "",
        linkedin_url: "",
        github_url: "",
        portfolio_url: "",
        custom_qa: [],
      },
      resumes: resumes || [],
    });
  } catch (error) {
    console.error("GET /api/profile error:", error);
    return NextResponse.json(
      { error: "Failed to load profile." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      target_roles?: string[];
      preferred_locations?: string[];
      remote_only?: boolean;
      expected_salary?: string | null;
      notice_period?: string | null;
      work_authorization?: string | null;
      linkedin_url?: string | null;
      github_url?: string | null;
      portfolio_url?: string | null;
      custom_qa?: CustomQAItem[];
    };

    const sanitizeArray = (arr: unknown): string[] =>
      Array.isArray(arr)
        ? arr
            .map((v) => (typeof v === "string" ? v.trim() : ""))
            .filter(Boolean)
        : [];

    const customQa: CustomQAItem[] = Array.isArray(body.custom_qa)
      ? body.custom_qa
          .map((item) => ({
            question: typeof item?.question === "string" ? item.question.trim() : "",
            answer: typeof item?.answer === "string" ? item.answer.trim() : "",
          }))
          .filter((item) => item.question || item.answer)
      : [];

    const payload = {
      user_id: user.id,
      target_roles: sanitizeArray(body.target_roles),
      preferred_locations: sanitizeArray(body.preferred_locations),
      remote_only: Boolean(body.remote_only),
      expected_salary: body.expected_salary?.trim() || null,
      notice_period: body.notice_period?.trim() || null,
      work_authorization: body.work_authorization?.trim() || null,
      linkedin_url: body.linkedin_url?.trim() || null,
      github_url: body.github_url?.trim() || null,
      portfolio_url: body.portfolio_url?.trim() || null,
      custom_qa: customQa,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("user_profiles")
      .upsert(payload, { onConflict: "user_id" })
      .select()
      .single();

    if (error) {
      console.error("Upsert profile error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ profile: data });
  } catch (error) {
    console.error("PUT /api/profile error:", error);
    return NextResponse.json(
      { error: "Failed to save profile." },
      { status: 500 }
    );
  }
}
