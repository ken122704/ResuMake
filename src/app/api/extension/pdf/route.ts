import React from "react";
import { NextResponse } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { buildCorsHeaders, handleCorsPreflight, withCors } from "@/lib/cors";
import { ResumePdfDocument } from "@/components/resume/ResumePdfDocument";
import {
  EMPTY_PERSONAL_DETAILS,
  type ResumeContent,
  type ResumeRecord,
} from "@/types/resume";

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

/**
 * Generates and streams a vector pure-black Harvard ATS PDF directly from the server
 * so the Chrome Extension can attach it to JobStreet / Indeed / ATS file inputs.
 */
export async function GET(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    const url = new URL(req.url);
    const resumeId = url.searchParams.get("resumeId")?.trim();

    let record: ResumeRecord | null = null;
    if (resumeId) {
      const { data } = await supabase
        .from("resumes")
        .select("*")
        .eq("resume_id", resumeId)
        .eq("user_id", user.id)
        .maybeSingle();
      record = (data as ResumeRecord | null) || null;
    } else {
      const { data } = await supabase
        .from("resumes")
        .select("*")
        .eq("user_id", user.id)
        .order("is_master", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1);
      record = data && data.length > 0 ? (data[0] as ResumeRecord) : null;
    }

    if (!record) {
      return withCors(
        NextResponse.json({ error: "Resume not found." }, { status: 404 }),
        req
      );
    }

    const resumeContent: ResumeContent = {
      title: record.title || "Resume",
      personalDetails: {
        ...EMPTY_PERSONAL_DETAILS,
        ...(record.personal_details || {}),
      },
      experiences: Array.isArray(record.experiences) ? record.experiences : [],
      projects: Array.isArray(record.projects) ? record.projects : [],
      educations: Array.isArray(record.educations) ? record.educations : [],
      skills: record.skills || "",
    };

    const element = React.createElement(ResumePdfDocument, {
      resume: resumeContent,
    }) as unknown as React.ReactElement<DocumentProps>;

    const buffer = await renderToBuffer(element);
    const baseName = (
      resumeContent.personalDetails.fullName ||
      resumeContent.title ||
      "Resume"
    )
      .replace(/[^a-zA-Z0-9\s_-]/g, "")
      .trim()
      .replace(/\s+/g, "_");
    const filename = `${baseName || "Resume"}_ATS.pdf`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        ...buildCorsHeaders(req),
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Resume-Filename": filename,
      },
    });
  } catch (error) {
    console.error("GET /api/extension/pdf error:", error);
    return withCors(
      NextResponse.json({ error: "Failed to render PDF." }, { status: 500 }),
      req
    );
  }
}
