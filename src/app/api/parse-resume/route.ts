import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import {
  extractUploadForGemini,
  generateShareToken,
  parseResumeWithGemini,
} from "@/lib/resume-ai";

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const saveAsMaster = formData.get("saveAsMaster") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a resume file (PDF, DOCX, or TXT)." },
        { status: 400 }
      );
    }

    const upload = await extractUploadForGemini(file);
    const parsedResume = await parseResumeWithGemini(upload);

    let savedRecord = null;
    if (saveAsMaster) {
      // Demote any existing master resume for this user
      await supabase
        .from("resumes")
        .update({ is_master: false })
        .eq("user_id", user.id)
        .eq("is_master", true);

      const { data, error } = await supabase
        .from("resumes")
        .insert([
          {
            user_id: user.id,
            title: parsedResume.title,
            personal_details: parsedResume.personalDetails,
            experiences: parsedResume.experiences,
            projects: parsedResume.projects,
            educations: parsedResume.educations,
            skills: parsedResume.skills,
            is_master: true,
            share_token: generateShareToken(),
            updated_at: new Date().toISOString(),
          },
        ])
        .select()
        .single();

      if (error) {
        console.error("Save master resume error:", error);
        return NextResponse.json(
          { error: `Parsed resume, but failed to save: ${error.message}` },
          { status: 500 }
        );
      }

      savedRecord = data;
    }

    return NextResponse.json({
      resume: parsedResume,
      savedRecord,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to parse resume.";
    console.error("Parse Resume Error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
