import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { handleCorsPreflight, withCors } from "@/lib/cors";
import {
  extractUploadForGemini,
  generateShareToken,
  optimizeResumeWithGemini,
  parseResumeWithGemini,
} from "@/lib/resume-ai";
import { autoPushApplicationToSheet } from "@/lib/sheets-sync";

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}
import {
  EMPTY_PERSONAL_DETAILS,
  type ResumeContent,
  type ResumeRecord,
} from "@/types/resume";

function recordToResumeContent(record: ResumeRecord): ResumeContent {
  return {
    title: record.title || "Untitled Resume",
    personalDetails: {
      ...EMPTY_PERSONAL_DETAILS,
      ...(record.personal_details || {}),
    },
    experiences: Array.isArray(record.experiences) ? record.experiences : [],
    projects: Array.isArray(record.projects) ? record.projects : [],
    educations: Array.isArray(record.educations) ? record.educations : [],
    skills: record.skills || "",
  };
}

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    const contentType = req.headers.get("content-type") || "";
    let file: File | null = null;
    let resumeId: string | null = null;
    let jobDescription = "";
    let jobUrl: string | null = null;
    let platform: string | null = null;
    let saveBaseAsMaster = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawFile = formData.get("file");
      if (rawFile instanceof File && rawFile.size > 0) {
        file = rawFile;
      }
      resumeId = (formData.get("resumeId") as string | null)?.trim() || null;
      jobDescription = ((formData.get("jobDescription") as string | null) || "").trim();
      jobUrl = (formData.get("jobUrl") as string | null)?.trim() || null;
      platform = (formData.get("platform") as string | null)?.trim() || null;
      saveBaseAsMaster = formData.get("saveBaseAsMaster") === "true";
    } else {
      const body = (await req.json()) as {
        resumeId?: string;
        jobDescription?: string;
        jobUrl?: string;
        platform?: string;
      };
      resumeId = body.resumeId?.trim() || null;
      jobDescription = (body.jobDescription || "").trim();
      jobUrl = body.jobUrl?.trim() || null;
      platform = body.platform?.trim() || null;
    }

    if (!jobDescription) {
      return NextResponse.json(
        { error: "Job description is required." },
        { status: 400 }
      );
    }

    if (!file && !resumeId) {
      return NextResponse.json(
        { error: "Please upload a resume file or select an existing saved resume." },
        { status: 400 }
      );
    }

    // 1. Resolve the base resume (uploaded file OR existing DB resume)
    let originalResume: ResumeContent;
    let parentResumeId: string | null = resumeId;
    let savedMasterRecord: ResumeRecord | null = null;

    if (file) {
      const upload = await extractUploadForGemini(file);
      originalResume = await parseResumeWithGemini(upload);

      if (saveBaseAsMaster) {
        await supabase
          .from("resumes")
          .update({ is_master: false })
          .eq("user_id", user.id)
          .eq("is_master", true);

        const { data: masterRow, error: masterError } = await supabase
          .from("resumes")
          .insert([
            {
              user_id: user.id,
              title: originalResume.title,
              personal_details: originalResume.personalDetails,
              experiences: originalResume.experiences,
              projects: originalResume.projects,
              educations: originalResume.educations,
              skills: originalResume.skills,
              is_master: true,
              share_token: generateShareToken(),
              updated_at: new Date().toISOString(),
            },
          ])
          .select()
          .single();

        if (!masterError && masterRow) {
          savedMasterRecord = masterRow as ResumeRecord;
          parentResumeId = masterRow.resume_id;
        }
      }
    } else {
      const { data: existing, error: fetchError } = await supabase
        .from("resumes")
        .select("*")
        .eq("resume_id", resumeId!)
        .eq("user_id", user.id)
        .single();

      if (fetchError || !existing) {
        return NextResponse.json(
          { error: "Selected base resume was not found." },
          { status: 404 }
        );
      }

      originalResume = recordToResumeContent(existing as ResumeRecord);
      parentResumeId = existing.resume_id;
    }

    // 2. Optimize resume with Gemini against the Job Description
    const { optimizedResume, atsFeedback, extractedJob, tailoredPitch } =
      await optimizeResumeWithGemini({
        resume: originalResume,
        jobDescription,
        jobUrl,
        platform,
      });

    // 3. Save as a NEW tailored resume copy (never overwrites original)
    const shareToken = generateShareToken();
    const { data: savedResume, error: saveError } = await supabase
      .from("resumes")
      .insert([
        {
          user_id: user.id,
          title: optimizedResume.title,
          personal_details: optimizedResume.personalDetails,
          experiences: optimizedResume.experiences,
          projects: optimizedResume.projects,
          educations: optimizedResume.educations,
          skills: optimizedResume.skills,
          is_master: false,
          parent_resume_id: parentResumeId,
          target_company: extractedJob.company,
          target_role: extractedJob.role,
          job_description: jobDescription,
          ats_score: atsFeedback.score,
          ats_feedback: atsFeedback,
          tailored_pitch: tailoredPitch,
          share_token: shareToken,
          updated_at: new Date().toISOString(),
        },
      ])
      .select()
      .single();

    if (saveError || !savedResume) {
      console.error("Save tailored resume error:", saveError);
      return NextResponse.json(
        { error: `Failed to save tailored resume: ${saveError?.message || "Unknown error"}` },
        { status: 500 }
      );
    }

    // 4. Auto-add (or update by job_url) into Application Tracker as 'saved'
    let application = null;
    if (jobUrl) {
      const { data: existingApp } = await supabase
        .from("applications")
        .select("*")
        .eq("user_id", user.id)
        .eq("job_url", jobUrl)
        .maybeSingle();

      if (existingApp) {
        const { data: updatedApp } = await supabase
          .from("applications")
          .update({
            resume_id: savedResume.resume_id,
            company: extractedJob.company,
            role: extractedJob.role,
            platform: extractedJob.platform,
            job_description: jobDescription,
            salary_range: extractedJob.salary || existingApp.salary_range,
            ats_score: atsFeedback.score,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingApp.id)
          .select()
          .single();

        application = updatedApp;
      }
    }

    if (!application) {
      const { data: insertedApp, error: appError } = await supabase
        .from("applications")
        .insert([
          {
            user_id: user.id,
            resume_id: savedResume.resume_id,
            company: extractedJob.company,
            role: extractedJob.role,
            platform: extractedJob.platform,
            job_url: jobUrl,
            job_description: jobDescription,
            salary_range: extractedJob.salary || null,
            ats_score: atsFeedback.score,
            status: "saved",
            updated_at: new Date().toISOString(),
          },
        ])
        .select()
        .single();

      if (appError) {
        console.error("Auto-tracker insert warning:", appError);
      } else {
        application = insertedApp;
      }
    }

    if (application) {
      void autoPushApplicationToSheet({
        supabase,
        userId: user.id,
        application,
      });
    }

    return withCors(
      NextResponse.json({
        originalResume,
        tailoredResume: optimizedResume,
        savedResume,
        savedMasterRecord,
        application,
        atsFeedback,
        extractedJob,
        tailoredPitch,
        sharePath: `/r/${shareToken}`,
      }),
      req
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to optimize resume.";
    console.error("Optimize Resume Error:", error);
    return withCors(NextResponse.json({ error: message }, { status: 500 }), req);
  }
}
