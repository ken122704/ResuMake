import { GoogleGenerativeAI } from "@google/generative-ai";
import type {
  JobMatchSource,
  ResumeRecord,
  UserProfileRecord,
} from "@/types/resume";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export interface RawJobListing {
  externalId: string;
  source: JobMatchSource;
  company: string;
  role: string;
  location: string;
  salary: string;
  jobUrl: string;
  jobDescription: string;
}

export interface ScoredJobListing extends RawJobListing {
  matchScore: number;
  matchReason: string;
  matchedSkills: string[];
  missingSkills: string[];
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 8000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "User-Agent": "ResuMake-JobMatcher/1.0",
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRemoteOkJobs(): Promise<RawJobListing[]> {
  const data = await fetchJsonWithTimeout<Array<Record<string, unknown>>>(
    "https://remoteok.com/api"
  );
  if (!Array.isArray(data)) return [];

  return data
    .filter((item) => item && typeof item.position === "string" && item.url)
    .slice(0, 40)
    .map((item) => {
      const minSal = Number(item.salary_min);
      const maxSal = Number(item.salary_max);
      const salary =
        minSal > 0 && maxSal > 0
          ? `$${minSal.toLocaleString()} - $${maxSal.toLocaleString()}/yr`
          : "";
      const tags = Array.isArray(item.tags) ? item.tags.join(", ") : "";
      const rawDesc =
        typeof item.description === "string" ? stripHtml(item.description) : "";

      return {
        externalId: String(item.id || item.slug || item.url),
        source: "remoteok" as const,
        company: String(item.company || "Remote Company").trim(),
        role: String(item.position).trim(),
        location: String(item.location || "Remote").trim(),
        salary,
        jobUrl: String(item.apply_url || item.url).trim(),
        jobDescription: `${tags ? `Tags: ${tags}. ` : ""}${rawDesc}`.slice(0, 3000),
      };
    });
}

export async function fetchRemotiveJobs(searchQuery: string): Promise<RawJobListing[]> {
  const url = searchQuery
    ? `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(searchQuery)}&limit=30`
    : "https://remotive.com/api/remote-jobs?limit=30";

  const data = await fetchJsonWithTimeout<{ jobs?: Array<Record<string, unknown>> }>(
    url
  );
  if (!data?.jobs || !Array.isArray(data.jobs)) return [];

  return data.jobs.slice(0, 30).map((item) => ({
    externalId: String(item.id || item.url),
    source: "remotive" as const,
    company: String(item.company_name || "Remote Company").trim(),
    role: String(item.title || "Role").trim(),
    location: String(item.candidate_required_location || "Remote").trim(),
    salary: String(item.salary || "").trim(),
    jobUrl: String(item.url || "").trim(),
    jobDescription: stripHtml(String(item.description || "")).slice(0, 3000),
  }));
}

export async function fetchArbeitnowJobs(): Promise<RawJobListing[]> {
  const data = await fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
    "https://www.arbeitnow.com/api/job-board-api"
  );
  if (!data?.data || !Array.isArray(data.data)) return [];

  return data.data.slice(0, 30).map((item) => {
    const tags = Array.isArray(item.tags) ? item.tags.join(", ") : "";
    return {
      externalId: String(item.slug || item.url),
      source: "arbeitnow" as const,
      company: String(item.company_name || "Company").trim(),
      role: String(item.title || "Role").trim(),
      location: item.remote
        ? `Remote (${String(item.location || "Global")})`
        : String(item.location || "Global"),
      salary: "",
      jobUrl: String(item.url || "").trim(),
      jobDescription: `${tags ? `Tags: ${tags}. ` : ""}${stripHtml(String(item.description || ""))}`.slice(
        0,
        3000
      ),
    };
  });
}

/**
 * Optional RapidAPI JSearch integration (aggregates Indeed, LinkedIn, Glassdoor, ZipRecruiter).
 * Automatically runs when RAPIDAPI_KEY is present in .env.local.
 */
export async function fetchJSearchJobs(
  query: string,
  location: string
): Promise<RawJobListing[]> {
  const apiKey = process.env.RAPIDAPI_KEY?.trim();
  if (!apiKey) return [];

  const fullQuery = `${query || "Software Developer"} ${location || "Philippines remote"}`.trim();
  const url = `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(
    fullQuery
  )}&page=1&num_pages=1&date_posted=week`;

  const data = await fetchJsonWithTimeout<{ data?: Array<Record<string, unknown>> }>(
    url,
    {
      headers: {
        "x-rapidapi-key": apiKey,
        "x-rapidapi-host": "jsearch.p.rapidapi.com",
      },
    },
    10000
  );

  if (!data?.data || !Array.isArray(data.data)) return [];

  return data.data.slice(0, 25).map((item) => {
    const minSal = item.job_min_salary;
    const maxSal = item.job_max_salary;
    const currency = String(item.job_salary_currency || "$");
    const period = String(item.job_salary_period || "");
    const salary =
      minSal && maxSal
        ? `${currency}${minSal} - ${currency}${maxSal}${period ? `/${period}` : ""}`
        : "";
    const city = [item.job_city, item.job_country].filter(Boolean).join(", ");
    const locationStr = item.job_is_remote
      ? `Remote${city ? ` (${city})` : ""}`
      : city || "Unspecified";

    return {
      externalId: String(item.job_id || item.job_apply_link),
      source: "jsearch" as const,
      company: String(item.employer_name || "Company").trim(),
      role: String(item.job_title || "Role").trim(),
      location: locationStr,
      salary,
      jobUrl: String(item.job_apply_link || item.job_google_link || "").trim(),
      jobDescription: String(item.job_description || "").slice(0, 3000),
    };
  });
}

function buildCandidateProfileSummary(
  resume: ResumeRecord | null,
  profile: Partial<UserProfileRecord> | null
): { summaryText: string; tokens: string[]; primaryQuery: string } {
  const skillsStr = resume?.skills || "";
  const roles = (profile?.target_roles || []).filter(Boolean);
  const expPositions = Array.isArray(resume?.experiences)
    ? resume.experiences.map((e) => e.position).filter(Boolean)
    : [];
  const projTech = Array.isArray(resume?.projects)
    ? resume.projects.map((p) => p.technologies).filter(Boolean)
    : [];

  const tokenSource = [
    skillsStr,
    roles.join(", "),
    expPositions.join(", "),
    projTech.join(", "),
  ]
    .join(" ")
    .toLowerCase();

  const stopWords = new Set([
    "and",
    "the",
    "for",
    "with",
    "from",
    "that",
    "this",
    "have",
    "will",
    "your",
    "using",
    "built",
    "developed",
    "experience",
    "skills",
  ]);

  const tokens = Array.from(
    new Set(
      tokenSource
        .split(/[^a-z0-9+#.]+/i)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !stopWords.has(t))
    )
  );

  const primaryQuery = roles[0] || expPositions[0] || tokens.slice(0, 2).join(" ") || "developer";

  const summaryText = [
    roles.length > 0 ? `Target Roles: ${roles.join(", ")}` : "",
    profile?.preferred_locations?.length
      ? `Preferred Locations: ${profile.preferred_locations.join(", ")}`
      : "",
    profile?.remote_only ? "Prefers Remote: Yes" : "",
    skillsStr ? `Skills: ${skillsStr}` : "",
    expPositions.length > 0 ? `Past Roles: ${expPositions.join(", ")}` : "",
    projTech.length > 0 ? `Project Tech: ${projTech.join(", ")}` : "",
    Array.isArray(resume?.experiences)
      ? `Experience Highlights: ${resume.experiences
          .slice(0, 3)
          .map((e) => `${e.position} at ${e.company}: ${e.description.slice(0, 240)}`)
          .join(" | ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { summaryText, tokens, primaryQuery };
}

function quickKeywordOverlap(job: RawJobListing, tokens: string[]): {
  heuristicScore: number;
  matched: string[];
} {
  if (tokens.length === 0) return { heuristicScore: 55, matched: [] };
  const haystack = `${job.role} ${job.company} ${job.location} ${job.jobDescription}`.toLowerCase();
  const matched: string[] = [];

  for (const token of tokens) {
    if (haystack.includes(token)) {
      matched.push(token);
    }
  }

  const ratio = matched.length / Math.min(tokens.length, 10);
  const heuristicScore = Math.max(25, Math.min(95, Math.round(35 + ratio * 60)));
  return { heuristicScore, matched: matched.slice(0, 8) };
}

/**
 * 2-Stage Matcher:
 * Stage 1: Fast local skill/title pre-filter down to top `maxToScore` listings.
 * Stage 2: Batched Gemini 2.5 Flash scoring with honest 0–100 score, reason, matched & missing skills.
 */
export async function scoreJobsAgainstProfile(params: {
  jobs: RawJobListing[];
  resume: ResumeRecord | null;
  profile: Partial<UserProfileRecord> | null;
  maxToScore?: number;
}): Promise<{ scored: ScoredJobListing[]; primaryQuery: string }> {
  const { jobs, resume, profile, maxToScore = 18 } = params;
  const { summaryText, tokens, primaryQuery } = buildCandidateProfileSummary(
    resume,
    profile
  );

  const uniqueJobs = Array.from(
    new Map(
      jobs
        .filter((j) => j.jobUrl && j.role)
        .map((j) => [`${j.source}:${j.externalId}`, j])
    ).values()
  );

  if (uniqueJobs.length === 0) {
    return { scored: [], primaryQuery };
  }

  // Stage 1: Pre-rank locally so we only spend Gemini tokens on the most plausible matches
  const preRanked = uniqueJobs
    .map((job) => ({
      job,
      ...quickKeywordOverlap(job, tokens),
    }))
    .sort((a, b) => b.heuristicScore - a.heuristicScore)
    .slice(0, maxToScore);

  if (!summaryText.trim() || !process.env.GEMINI_API_KEY) {
    return {
      primaryQuery,
      scored: preRanked.map((item) => ({
        ...item.job,
        matchScore: item.heuristicScore,
        matchReason:
          item.matched.length > 0
            ? `Matches your skills: ${item.matched.slice(0, 4).join(", ")}.`
            : "Potential role match based on listing title.",
        matchedSkills: item.matched,
        missingSkills: [],
      })),
    };
  }

  // Stage 2: Batched Gemini scoring
  try {
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.15,
      },
    });

    const compactJobs = preRanked.map((item, index) => ({
      index,
      role: item.job.role,
      company: item.job.company,
      location: item.job.location,
      salary: item.job.salary,
      snippet: item.job.jobDescription.slice(0, 700),
    }));

    const prompt = `You are a job-matching assistant. Score how well each job fits the candidate's resume and preferences on a 0–100 scale.
Be realistic and selective:
- 85–100: Strong match on role + core skills + location/remote fit
- 65–84: Solid match with minor skill gaps
- 40–64: Partial match
- 0–39: Weak match

Return ONLY a valid JSON array matching this schema (one object per job index):
[
  {
    "index": 0,
    "matchScore": 86,
    "matchReason": "One crisp sentence explaining why this fits or where the gap is.",
    "matchedSkills": ["React", "TypeScript"],
    "missingSkills": ["Kubernetes"]
  }
]

--- CANDIDATE PROFILE & MASTER RESUME ---
${summaryText}

--- JOBS TO SCORE ---
${JSON.stringify(compactJobs)}`;

    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(stripJsonFences(result.response.text()));
    const scoresByIndex = new Map<
      number,
      {
        matchScore: number;
        matchReason: string;
        matchedSkills: string[];
        missingSkills: string[];
      }
    >();

    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (entry && typeof entry.index === "number") {
          const score = Number(entry.matchScore);
          scoresByIndex.set(entry.index, {
            matchScore: Number.isFinite(score)
              ? Math.max(0, Math.min(100, Math.round(score)))
              : 50,
            matchReason:
              typeof entry.matchReason === "string"
                ? entry.matchReason.trim()
                : "",
            matchedSkills: Array.isArray(entry.matchedSkills)
              ? entry.matchedSkills
                  .filter((s: unknown) => typeof s === "string")
                  .slice(0, 8)
              : [],
            missingSkills: Array.isArray(entry.missingSkills)
              ? entry.missingSkills
                  .filter((s: unknown) => typeof s === "string")
                  .slice(0, 6)
              : [],
          });
        }
      }
    }

    const scored: ScoredJobListing[] = preRanked
      .map((item, idx) => {
        const ai = scoresByIndex.get(idx);
        return {
          ...item.job,
          matchScore: ai ? ai.matchScore : item.heuristicScore,
          matchReason:
            ai?.matchReason ||
            (item.matched.length > 0
              ? `Matches skills: ${item.matched.slice(0, 4).join(", ")}.`
              : "Matches your general profile."),
          matchedSkills: ai?.matchedSkills?.length ? ai.matchedSkills : item.matched,
          missingSkills: ai?.missingSkills || [],
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);

    return { scored, primaryQuery };
  } catch (error) {
    console.error("Gemini batch job scoring fallback:", error);
    return {
      primaryQuery,
      scored: preRanked.map((item) => ({
        ...item.job,
        matchScore: item.heuristicScore,
        matchReason:
          item.matched.length > 0
            ? `Matches your skills: ${item.matched.slice(0, 4).join(", ")}.`
            : "Potential role match.",
        matchedSkills: item.matched,
        missingSkills: [],
      })),
    };
  }
}
