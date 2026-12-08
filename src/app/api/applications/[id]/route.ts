import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { autoPushApplicationToSheet } from "@/lib/sheets-sync";
import type { ApplicationStatus } from "@/types/resume";

const VALID_STATUSES: ApplicationStatus[] = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
  "ghosted",
];

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;

    const { data: existing, error: fetchError } = await supabase
      .from("applications")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 }
      );
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.company === "string" && body.company.trim()) {
      updates.company = body.company.trim();
    }
    if (typeof body.role === "string" && body.role.trim()) {
      updates.role = body.role.trim();
    }
    if (typeof body.platform === "string" && body.platform.trim()) {
      updates.platform = body.platform.trim();
    }
    if (body.job_url !== undefined) {
      updates.job_url =
        typeof body.job_url === "string" ? body.job_url.trim() || null : null;
    }
    if (body.salary_range !== undefined) {
      updates.salary_range =
        typeof body.salary_range === "string"
          ? body.salary_range.trim() || null
          : null;
    }
    if (body.notes !== undefined) {
      updates.notes =
        typeof body.notes === "string" ? body.notes.trim() || null : null;
    }
    if (body.resume_id !== undefined) {
      updates.resume_id =
        typeof body.resume_id === "string" ? body.resume_id || null : null;
    }
    if (
      typeof body.status === "string" &&
      VALID_STATUSES.includes(body.status as ApplicationStatus)
    ) {
      updates.status = body.status;
      if (body.status === "applied" && !existing.applied_at) {
        updates.applied_at = new Date().toISOString();
      }
    }
    if (body.applied_at !== undefined) {
      updates.applied_at =
        typeof body.applied_at === "string" ? body.applied_at : null;
    }

    const { data, error } = await supabase
      .from("applications")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id)
      .select(
        "*, resume:resumes(resume_id,title,share_token,ats_score,target_role,target_company)"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    void autoPushApplicationToSheet({
      supabase,
      userId: user.id,
      application: data,
    });

    return NextResponse.json({ application: data });
  } catch (error) {
    console.error("PATCH /api/applications/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update application." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const { error } = await supabase
      .from("applications")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/applications/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete application." },
      { status: 500 }
    );
  }
}
