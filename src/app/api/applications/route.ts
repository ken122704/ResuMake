import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { handleCorsPreflight, withCors } from "@/lib/cors";
import { detectPlatformFromUrl } from "@/lib/resume-ai";
import { autoPushApplicationToSheet } from "@/lib/sheets-sync";
import type { ApplicationStatus } from "@/types/resume";

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

const VALID_STATUSES: ApplicationStatus[] = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
  "ghosted",
];

function sanitizeStatus(value: unknown): ApplicationStatus {
  if (typeof value === "string" && VALID_STATUSES.includes(value as ApplicationStatus)) {
    return value as ApplicationStatus;
  }
  return "saved";
}

export async function GET(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("applications")
      .select(
        "*, resume:resumes(resume_id,title,share_token,ats_score,target_role,target_company)"
      )
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      console.error("Fetch applications error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ applications: data || [] });
  } catch (error) {
    console.error("GET /api/applications error:", error);
    return NextResponse.json(
      { error: "Failed to load applications." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      company?: string;
      role?: string;
      platform?: string;
      job_url?: string | null;
      job_description?: string | null;
      salary_range?: string | null;
      ats_score?: number | null;
      resume_id?: string | null;
      status?: ApplicationStatus;
      notes?: string | null;
      applied_at?: string | null;
    };

    const company = (body.company || "").trim();
    const role = (body.role || "").trim();

    if (!company || !role) {
      return NextResponse.json(
        { error: "Company and role are required." },
        { status: 400 }
      );
    }

    const jobUrl = body.job_url?.trim() || null;
    const status = sanitizeStatus(body.status);
    const platform =
      body.platform?.trim() || detectPlatformFromUrl(jobUrl) || "Direct";
    const nowIso = new Date().toISOString();
    const appliedAt =
      body.applied_at ?? (status === "applied" ? nowIso : null);

    // Deduplicate by (user_id, job_url) if job_url is provided
    if (jobUrl) {
      const { data: existing } = await supabase
        .from("applications")
        .select("*")
        .eq("user_id", user.id)
        .eq("job_url", jobUrl)
        .maybeSingle();

      if (existing) {
        const { data: updated, error: updateError } = await supabase
          .from("applications")
          .update({
            company,
            role,
            platform,
            resume_id: body.resume_id ?? existing.resume_id,
            job_description: body.job_description ?? existing.job_description,
            salary_range: body.salary_range ?? existing.salary_range,
            ats_score: body.ats_score ?? existing.ats_score,
            status,
            notes: body.notes ?? existing.notes,
            applied_at: existing.applied_at ?? appliedAt,
            updated_at: nowIso,
          })
          .eq("id", existing.id)
          .eq("user_id", user.id)
          .select(
            "*, resume:resumes(resume_id,title,share_token,ats_score,target_role,target_company)"
          )
          .single();

        if (updateError) {
          return NextResponse.json({ error: updateError.message }, { status: 500 });
        }

        void autoPushApplicationToSheet({
          supabase,
          userId: user.id,
          application: updated,
        });

        return withCors(
          NextResponse.json({ application: updated, deduplicated: true }),
          req
        );
      }
    }

    const { data, error } = await supabase
      .from("applications")
      .insert([
        {
          user_id: user.id,
          company,
          role,
          platform,
          job_url: jobUrl,
          job_description: body.job_description?.trim() || null,
          salary_range: body.salary_range?.trim() || null,
          ats_score:
            typeof body.ats_score === "number" ? body.ats_score : null,
          resume_id: body.resume_id || null,
          status,
          notes: body.notes?.trim() || null,
          applied_at: appliedAt,
          updated_at: nowIso,
        },
      ])
      .select(
        "*, resume:resumes(resume_id,title,share_token,ats_score,target_role,target_company)"
      )
      .single();

    if (error) {
      console.error("Insert application error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    void autoPushApplicationToSheet({
      supabase,
      userId: user.id,
      application: data,
    });

    return withCors(NextResponse.json({ application: data }, { status: 201 }), req);
  } catch (error) {
    console.error("POST /api/applications error:", error);
    return withCors(
      NextResponse.json(
        { error: "Failed to save application." },
        { status: 500 }
      ),
      req
    );
  }
}
