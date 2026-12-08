export interface PersonalDetails {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  profileLink: string;
}

export interface ExperienceItem {
  id: string;
  company: string;
  position: string;
  startDate: string;
  endDate: string;
  description: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  technologies: string;
  link: string;
  description: string;
}

export interface EducationItem {
  id: string;
  school: string;
  degree: string;
  startDate: string;
  endDate: string;
}

export interface AtsFeedback {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  changesSummary: string[];
}

export interface ResumeContent {
  title: string;
  personalDetails: PersonalDetails;
  experiences: ExperienceItem[];
  projects: ProjectItem[];
  educations: EducationItem[];
  skills: string;
}

export interface ResumeRecord {
  resume_id: string;
  user_id: string;
  title: string;
  personal_details: PersonalDetails | null;
  experiences: ExperienceItem[] | null;
  projects: ProjectItem[] | null;
  educations: EducationItem[] | null;
  skills: string | null;
  is_master?: boolean;
  parent_resume_id?: string | null;
  target_company?: string | null;
  target_role?: string | null;
  job_description?: string | null;
  ats_score?: number | null;
  ats_feedback?: AtsFeedback | null;
  tailored_pitch?: string | null;
  share_token?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type ApplicationStatus =
  | "saved"
  | "applied"
  | "interview"
  | "offer"
  | "rejected"
  | "ghosted";

export interface ApplicationRecord {
  id: string;
  user_id: string;
  resume_id: string | null;
  company: string;
  role: string;
  platform: string;
  job_url: string | null;
  job_description: string | null;
  salary_range: string | null;
  ats_score: number | null;
  status: ApplicationStatus;
  notes: string | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
}

export type JobMatchSource =
  | "jsearch"
  | "remoteok"
  | "remotive"
  | "arbeitnow"
  | "onlinejobs"
  | "jobstreet"
  | "indeed";

export type JobMatchStatus = "new" | "saved" | "applied" | "dismissed";

export interface JobMatchRecord {
  id: string;
  user_id: string;
  external_id: string;
  source: JobMatchSource;
  company: string;
  role: string;
  location: string | null;
  salary: string | null;
  job_url: string;
  job_description: string | null;
  match_score: number;
  match_reason: string | null;
  matched_skills: string[];
  missing_skills: string[];
  status: JobMatchStatus;
  created_at: string;
}

export interface CustomQAItem {
  question: string;
  answer: string;
}

export interface UserProfileRecord {
  user_id: string;
  target_roles: string[];
  preferred_locations: string[];
  remote_only: boolean;
  expected_salary: string | null;
  notice_period: string | null;
  work_authorization: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  custom_qa: CustomQAItem[];
  sheets_webhook_url?: string | null;
  sheets_secret?: string | null;
  sheets_auto_sync?: boolean;
  sheets_last_synced_at?: string | null;
  updated_at?: string;
}

export const EMPTY_PERSONAL_DETAILS: PersonalDetails = {
  fullName: "",
  email: "",
  phone: "",
  location: "",
  profileLink: "",
};

/**
 * Splits a raw multiline description into clean ATS bullet points,
 * stripping leading bullet symbols (-, *, •) so UI & PDF render uniform bullets.
 */
export function parseBulletLines(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^(?:[•●▪◦‣–—*-]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);
}

/**
 * Formats a URL for clean display in Harvard ATS resumes (removes http(s):// and trailing slash).
 */
export function formatDisplayUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

/**
 * Ensures a URL has an explicit https:// scheme for clickable links.
 */
export function normalizeHref(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
