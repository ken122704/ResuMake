import crypto from "crypto";
import { GoogleGenerativeAI } from "@google/generative-ai";
import mammoth from "mammoth";
import {
  EMPTY_PERSONAL_DETAILS,
  type AtsFeedback,
  type EducationItem,
  type ExperienceItem,
  type PersonalDetails,
  type ProjectItem,
  type ResumeContent,
} from "@/types/resume";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export type ExtractedUpload =
  | { kind: "pdf"; base64: string; mimeType: "application/pdf"; filename: string }
  | { kind: "text"; text: string; filename: string };

export interface ExtractedJobMetadata {
  company: string;
  role: string;
  location: string;
  salary: string;
  platform: string;
}

export interface OptimizeResumeResult {
  optimizedResume: ResumeContent;
  atsFeedback: AtsFeedback;
  extractedJob: ExtractedJobMetadata;
  tailoredPitch: string;
}

export function generateShareToken(): string {
  return crypto.randomBytes(12).toString("base64url");
}

export function detectPlatformFromUrl(jobUrl?: string | null): string {
  if (!jobUrl) return "Direct";
  const lower = jobUrl.toLowerCase();
  if (lower.includes("onlinejobs.ph")) return "OnlineJobs.ph";
  if (lower.includes("jobstreet")) return "JobStreet";
  if (lower.includes("indeed.")) return "Indeed";
  if (lower.includes("linkedin.com")) return "LinkedIn";
  if (lower.includes("greenhouse.io")) return "Greenhouse";
  if (lower.includes("lever.co")) return "Lever";
  if (lower.includes("workday")) return "Workday";
  if (lower.includes("remoteok")) return "RemoteOK";
  if (lower.includes("remotive")) return "Remotive";
  if (lower.includes("kalibrr")) return "Kalibrr";
  return "Direct";
}

export async function extractUploadForGemini(file: File): Promise<ExtractedUpload> {
  if (file.size === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("File is too large. Maximum allowed size is 10 MB.");
  }

  const filename = file.name || "resume";
  const lowerName = filename.toLowerCase();
  const mime = (file.type || "").toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) {
    return {
      kind: "pdf",
      base64: buffer.toString("base64"),
      mimeType: "application/pdf",
      filename,
    };
  }

  if (
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx")
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.trim();
    if (!text) {
      throw new Error("Could not extract readable text from this DOCX file.");
    }
    return { kind: "text", text, filename };
  }

  if (mime.startsWith("text/") || lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
    const text = buffer.toString("utf-8").trim();
    if (!text) {
      throw new Error("Text file is empty.");
    }
    return { kind: "text", text, filename };
  }

  throw new Error("Unsupported file format. Please upload a PDF, DOCX, or TXT resume.");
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

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asString(item)).filter(Boolean);
}

function normalizeResumeContent(raw: unknown, fallbackTitle = "Uploaded Resume"): ResumeContent {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pdRaw = (
    obj.personalDetails && typeof obj.personalDetails === "object"
      ? obj.personalDetails
      : {}
  ) as Record<string, unknown>;

  const personalDetails: PersonalDetails = {
    fullName: asString(pdRaw.fullName) || EMPTY_PERSONAL_DETAILS.fullName,
    email: asString(pdRaw.email) || EMPTY_PERSONAL_DETAILS.email,
    phone: asString(pdRaw.phone) || EMPTY_PERSONAL_DETAILS.phone,
    location: asString(pdRaw.location) || EMPTY_PERSONAL_DETAILS.location,
    profileLink: asString(pdRaw.profileLink) || EMPTY_PERSONAL_DETAILS.profileLink,
  };

  const rawExperiences = Array.isArray(obj.experiences) ? obj.experiences : [];
  const experiences: ExperienceItem[] = rawExperiences
    .map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        id: asString(rec.id) || `exp-${idx + 1}`,
        company: asString(rec.company),
        position: asString(rec.position),
        startDate: asString(rec.startDate),
        endDate: asString(rec.endDate),
        description: asString(rec.description),
      };
    })
    .filter((exp) => exp.company || exp.position || exp.description);

  const rawProjects = Array.isArray(obj.projects) ? obj.projects : [];
  const projects: ProjectItem[] = rawProjects
    .map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        id: asString(rec.id) || `proj-${idx + 1}`,
        name: asString(rec.name),
        technologies: asString(rec.technologies),
        link: asString(rec.link),
        description: asString(rec.description),
      };
    })
    .filter((proj) => proj.name || proj.technologies || proj.description);

  const rawEducations = Array.isArray(obj.educations) ? obj.educations : [];
  const educations: EducationItem[] = rawEducations
    .map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        id: asString(rec.id) || `edu-${idx + 1}`,
        school: asString(rec.school),
        degree: asString(rec.degree),
        startDate: asString(rec.startDate),
        endDate: asString(rec.endDate),
      };
    })
    .filter((edu) => edu.school || edu.degree);

  const skills = Array.isArray(obj.skills)
    ? obj.skills.map((s) => asString(s)).filter(Boolean).join(", ")
    : asString(obj.skills);

  const title =
    asString(obj.title) ||
    (personalDetails.fullName ? `${personalDetails.fullName} - Master Resume` : fallbackTitle);

  return {
    title,
    personalDetails,
    experiences:
      experiences.length > 0
        ? experiences
        : [{ id: "exp-1", company: "", position: "", startDate: "", endDate: "", description: "" }],
    projects:
      projects.length > 0
        ? projects
        : [{ id: "proj-1", name: "", technologies: "", link: "", description: "" }],
    educations:
      educations.length > 0
        ? educations
        : [{ id: "edu-1", school: "", degree: "", startDate: "", endDate: "" }],
    skills,
  };
}

export async function parseResumeWithGemini(upload: ExtractedUpload): Promise<ResumeContent> {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.1,
    },
  });

  const prompt = `Extract all factual information from the attached resume into this exact JSON structure.
Rules:
- Preserve exact company names, job titles, school names, degrees, dates, project names, links, and skills.
- Format each experience/project "description" as clean newline-separated bullet points (each line starting with "• ").
- Do NOT invent or fabricate any missing data. Use empty strings "" if a field is absent.
- Return ONLY valid JSON matching this schema:
{
  "title": "string (e.g. 'Full Name - Resume')",
  "personalDetails": {
    "fullName": "string",
    "email": "string",
    "phone": "string",
    "location": "string",
    "profileLink": "string (primary portfolio/LinkedIn/GitHub URL)"
  },
  "experiences": [
    {
      "id": "exp-1",
      "company": "string",
      "position": "string",
      "startDate": "string",
      "endDate": "string",
      "description": "string (newline-separated bullets)"
    }
  ],
  "projects": [
    {
      "id": "proj-1",
      "name": "string",
      "technologies": "string",
      "link": "string",
      "description": "string (newline-separated bullets)"
    }
  ],
  "educations": [
    {
      "id": "edu-1",
      "school": "string",
      "degree": "string",
      "startDate": "string",
      "endDate": "string"
    }
  ],
  "skills": "string (concise comma-separated or categorized lines of all skills)"
}`;

  const result =
    upload.kind === "pdf"
      ? await model.generateContent([
          { text: prompt },
          {
            inlineData: {
              mimeType: upload.mimeType,
              data: upload.base64,
            },
          },
        ])
      : await model.generateContent(`${prompt}\n\n--- RESUME CONTENT ---\n${upload.text}`);

  const parsed = JSON.parse(stripJsonFences(result.response.text()));
  return normalizeResumeContent(parsed, upload.filename.replace(/\.[^.]+$/, ""));
}

export async function optimizeResumeWithGemini(params: {
  resume: ResumeContent;
  jobDescription: string;
  jobUrl?: string | null;
  platform?: string | null;
}): Promise<OptimizeResumeResult> {
  const { resume, jobDescription, jobUrl, platform } = params;
  const inferredPlatform = platform?.trim() || detectPlatformFromUrl(jobUrl);

  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.25,
    },
  });

  const prompt = `You are a Harvard-style ATS resume strategist and career coach.
Tailor the candidate's existing resume for the target Job Description below.

STRICT INTEGRITY RULES:
1. NEVER fabricate employers, job titles, degrees, schools, certifications, employment dates, or fake metrics/numbers.
2. You MAY rephrase and sharpen existing experience and project bullets using strong action verbs and exact ATS keywords from the Job Description where genuinely supported by the candidate's background.
3. Reorder experiences/projects/skills to surface the most relevant qualifications first, while keeping reverse-chronological work history sensible.
4. Keep bullets concise, high-impact, and single-page Harvard ATS friendly (2–4 strong bullets per role/project, each line starting with "• ").
5. Evaluate an honest ATS match score (0–100) for the OPTIMIZED resume against the Job Description, listing matched keywords, missing keywords (that the candidate truly does not have yet), and a short list of improvements made.
6. Extract job metadata (company, role, location, salary) from the Job Description. If company or role isn't stated, infer a clean label like "Target Company" or "Target Role".
7. Write a concise, natural 2-paragraph "tailoredPitch" (120–180 words) ready for OnlineJobs.ph or a recruiter message referencing the candidate's real matching strengths.

Return ONLY valid JSON matching this exact schema:
{
  "optimizedResume": {
    "title": "string (e.g. 'Role - Company')",
    "personalDetails": {
      "fullName": "string",
      "email": "string",
      "phone": "string",
      "location": "string",
      "profileLink": "string"
    },
    "experiences": [
      {
        "id": "string",
        "company": "string",
        "position": "string",
        "startDate": "string",
        "endDate": "string",
        "description": "string (newline-separated bullets starting with • )"
      }
    ],
    "projects": [
      {
        "id": "string",
        "name": "string",
        "technologies": "string",
        "link": "string",
        "description": "string (newline-separated bullets starting with • )"
      }
    ],
    "educations": [
      {
        "id": "string",
        "school": "string",
        "degree": "string",
        "startDate": "string",
        "endDate": "string"
      }
    ],
    "skills": "string"
  },
  "atsFeedback": {
    "score": 85,
    "matchedKeywords": ["string"],
    "missingKeywords": ["string"],
    "changesSummary": ["string"]
  },
  "extractedJob": {
    "company": "string",
    "role": "string",
    "location": "string",
    "salary": "string",
    "platform": "string"
  },
  "tailoredPitch": "string"
}

--- CANDIDATE CURRENT RESUME (JSON) ---
${JSON.stringify(resume, null, 2)}

--- TARGET JOB DESCRIPTION ---
${jobDescription}
${jobUrl ? `\nJob URL: ${jobUrl}` : ""}
${inferredPlatform ? `\nDetected Platform: ${inferredPlatform}` : ""}`;

  const result = await model.generateContent(prompt);
  const raw = JSON.parse(stripJsonFences(result.response.text())) as Record<string, unknown>;

  const extractedRaw = (
    raw.extractedJob && typeof raw.extractedJob === "object" ? raw.extractedJob : {}
  ) as Record<string, unknown>;

  const extractedJob: ExtractedJobMetadata = {
    company: asString(extractedRaw.company) || "Target Company",
    role: asString(extractedRaw.role) || "Target Role",
    location: asString(extractedRaw.location),
    salary: asString(extractedRaw.salary),
    platform:
      inferredPlatform !== "Direct"
        ? inferredPlatform
        : asString(extractedRaw.platform) || "Direct",
  };

  const defaultTitle = `${extractedJob.role} - ${extractedJob.company}`;
  const optimizedResume = normalizeResumeContent(raw.optimizedResume, defaultTitle);
  if (!optimizedResume.title || optimizedResume.title === defaultTitle) {
    optimizedResume.title = defaultTitle;
  }

  const feedbackRaw = (
    raw.atsFeedback && typeof raw.atsFeedback === "object" ? raw.atsFeedback : {}
  ) as Record<string, unknown>;

  const rawScore = Number(feedbackRaw.score);
  const atsFeedback: AtsFeedback = {
    score: Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 75,
    matchedKeywords: normalizeStringArray(feedbackRaw.matchedKeywords),
    missingKeywords: normalizeStringArray(feedbackRaw.missingKeywords),
    changesSummary: normalizeStringArray(feedbackRaw.changesSummary),
  };

  const tailoredPitch = asString(raw.tailoredPitch);

  return {
    optimizedResume,
    atsFeedback,
    extractedJob,
    tailoredPitch,
  };
}
