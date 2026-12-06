import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { handleCorsPreflight, withCors } from "@/lib/cors";
import { scoreJobsAgainstProfile, type RawJobListing } from "@/lib/job-matcher";
import type {
  JobMatchSource,
  ResumeRecord,
  UserProfileRecord,
} from "@/types/resume";

const VALID_SOURCES: JobMatchSource[] = [
  "onlinejobs",
  "jobstreet",
  "indeed",
  "jsearch",
  "remoteok",
  "remotive",
  "arbeitnow",
];

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

/**
 * Accepts job listings scanned directly from the user's browser tab (OnlineJobs.ph,
 * JobStreet, Indeed) via the ResuMake Chrome Extension, scores them against the
 * user's Master Resume, saves them to job_matches, and returns scores for live badges.
 */
export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    const body = (await req.json()) as {
      source?: JobMatchSource;
      jobs?: Array<{
        externalId?: string;
        company?: string;
        role?: string;
        location?: string;
        salary?: string;
        jobUrl?: string;
        jobDescription?: string;
      }>;
    };

    const source: JobMatchSource =
      body.source && VALID_SOURCES.includes(body.source) ? body.source : "onlinejobs";

    const incoming = Array.isArray(body.jobs) ? body.jobs : [];
    const normalized: RawJobListing[] = incoming
      .filter((j) => j && typeof j.role === "string" && j.role.trim() && j.jobUrl)
      .slice(0, 25)
      .map((j, idx) => ({
        externalId: (j.externalId || j.jobUrl || `ext-${Date.now()}-${idx}`).trim(),
        source,
        company: (j.company || "Employer").trim(),
        role: (j.role || "").trim(),
        location: (j.location || "Remote / Philippines").trim(),
        salary: (j.salary || "").trim(),
        jobUrl: (j.jobUrl || "").trim(),
        jobDescription: (j.jobDescription || "").trim().slice(0, 3000),
      }));

    if (normalized.length === 0) {
      return withCors(
        NextResponse.json({ error: "No valid job listings found on page." }, { status: 400 }),
        req
      );
    }

    const [{ data: profile }, { data: resumes }] = await Promise.all([
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("resumes")
        .select("*")
        .eq("user_id", user.id)
        .order("is_master", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

    const { scored } = await scoreJobsAgainstProfile({
      jobs: normalized,
      resume: resumes && resumes.length > 0 ? (resumes[0] as ResumeRecord) : null,
      profile: (profile || null) as Partial<UserProfileRecord> | null,
      maxToScore: 25,
    });

    const rows = scored.map((job) => ({
      user_id: user.id,
      external_id: job.externalId.slice(0, 240),
      source: job.source,
      company: job.company.slice(0, 200),
      role: job.role.slice(0, 240),
      location: job.location ? job.location.slice(0, 160) : null,
      salary: job.salary ? job.salary.slice(0, 120) : null,
      job_url: job.jobUrl,
      job_description: job.jobDescription || null,
      match_score: job.matchScore,
      match_reason: job.matchReason || null,
      matched_skills: job.matchedSkills,
      missing_skills: job.missingSkills,
    }));

    const { error: upsertError } = await supabase
      .from("job_matches")
      .upsert(rows, { onConflict: "user_id,external_id,source" });

    if (upsertError) {
      console.error("Ingest upsert error:", upsertError);
      return withCors(
        NextResponse.json({ error: upsertError.message }, { status: 500 }),
        req
      );
    }

    return withCors(
      NextResponse.json({
        ingestedCount: scored.length,
        matches: scored.map((j) => ({
          externalId: j.externalId,
          jobUrl: j.jobUrl,
          role: j.role,
          company: j.company,
          matchScore: j.matchScore,
          matchReason: j.matchReason,
          matchedSkills: j.matchedSkills,
        })),
      }),
      req
    );
  } catch (error) {
    console.error("POST /api/jobs/ingest error:", error);
    return withCors(
      NextResponse.json({ error: "Failed to ingest job matches." }, { status: 500 }),
      req
    );
  }
}
