import { NextResponse } from "next/server";
import { getAuthenticatedSupabase } from "@/lib/supabase-server";
import { handleCorsPreflight, withCors } from "@/lib/cors";
import {
  fetchArbeitnowJobs,
  fetchJSearchJobs,
  fetchRemoteOkJobs,
  fetchRemotiveJobs,
  scoreJobsAgainstProfile,
} from "@/lib/job-matcher";
import type { ResumeRecord, UserProfileRecord } from "@/types/resume";

export async function OPTIONS(req: Request) {
  return handleCorsPreflight(req);
}

export async function POST(req: Request) {
  try {
    const { supabase, user } = await getAuthenticatedSupabase(req);
    if (!supabase || !user) {
      return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);
    }

    let customQuery = "";
    try {
      const body = (await req.json()) as { query?: string };
      customQuery = (body?.query || "").trim();
    } catch {
      // Optional body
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

    const typedProfile = (profile || null) as Partial<UserProfileRecord> | null;
    const masterResume =
      resumes && resumes.length > 0 ? (resumes[0] as ResumeRecord) : null;

    const searchQuery =
      customQuery ||
      typedProfile?.target_roles?.[0] ||
      masterResume?.experiences?.[0]?.position ||
      "developer";
    const locationQuery =
      typedProfile?.preferred_locations?.[0] || "Philippines remote";

    const [remoteOk, remotive, arbeitnow, jsearch] = await Promise.all([
      fetchRemoteOkJobs(),
      fetchRemotiveJobs(searchQuery),
      fetchArbeitnowJobs(),
      fetchJSearchJobs(searchQuery, locationQuery),
    ]);

    const sourcesUsed: string[] = [];
    if (remoteOk.length > 0) sourcesUsed.push("RemoteOK");
    if (remotive.length > 0) sourcesUsed.push("Remotive");
    if (arbeitnow.length > 0) sourcesUsed.push("Arbeitnow");
    if (jsearch.length > 0) sourcesUsed.push("JSearch");

    const combined = [...jsearch, ...remotive, ...remoteOk, ...arbeitnow];
    const { scored } = await scoreJobsAgainstProfile({
      jobs: combined,
      resume: masterResume,
      profile: typedProfile,
      maxToScore: 20,
    });

    if (scored.length > 0) {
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
        console.error("Upsert job matches error:", upsertError);
        return withCors(
          NextResponse.json({ error: upsertError.message }, { status: 500 }),
          req
        );
      }
    }

    const { data: latestJobs } = await supabase
      .from("job_matches")
      .select("*")
      .eq("user_id", user.id)
      .order("match_score", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);

    return withCors(
      NextResponse.json({
        syncedCount: scored.length,
        sourcesUsed,
        jsearchConfigured: Boolean(process.env.RAPIDAPI_KEY?.trim()),
        jobs: latestJobs || [],
      }),
      req
    );
  } catch (error) {
    console.error("POST /api/jobs/sync error:", error);
    return withCors(
      NextResponse.json({ error: "Failed to sync jobs." }, { status: 500 }),
      req
    );
  }
}
