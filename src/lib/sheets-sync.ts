import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApplicationRecord, ApplicationStatus } from "@/types/resume";
import { detectPlatformFromUrl } from "@/lib/resume-ai";

export interface SheetRowInput {
  rowNumber?: number;
  company?: string;
  role?: string;
  platform?: string;
  status?: string;
  job_url?: string;
  salary_range?: string;
  applied_at?: string;
  ats_score?: string | number;
  notes?: string;
}

export function isValidAppsScriptUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "script.google.com" ||
        parsed.hostname === "script.googleusercontent.com")
    );
  } catch {
    return false;
  }
}

export function normalizeSheetStatus(raw: string | null | undefined): ApplicationStatus {
  const s = (raw || "").trim().toLowerCase();
  if (!s) return "applied";
  if (s.includes("offer") || s.includes("hired") || s.includes("accept")) return "offer";
  if (
    s.includes("interview") ||
    s.includes("screen") ||
    s.includes("assessment") ||
    s.includes("test") ||
    s.includes("call") ||
    s.includes("shortlist")
  ) {
    return "interview";
  }
  if (
    s.includes("reject") ||
    s.includes("declin") ||
    s.includes("not selected") ||
    s.includes("fail") ||
    s.includes("closed")
  ) {
    return "rejected";
  }
  if (s.includes("ghost") || s.includes("no response") || s.includes("no reply")) {
    return "ghosted";
  }
  if (
    s.includes("save") ||
    s.includes("wish") ||
    s.includes("to apply") ||
    s.includes("draft") ||
    s.includes("bookmarked")
  ) {
    return "saved";
  }
  return "applied";
}

export function parseFlexibleDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function parseAtsScore(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(100, Math.round(raw)));
  }
  if (typeof raw === "string") {
    const match = raw.match(/\d{1,3}/);
    if (match) {
      const n = Number(match[0]);
      if (Number.isFinite(n) && n >= 0 && n <= 100) return n;
    }
  }
  return null;
}

export async function pullApplicationsFromSheet(params: {
  webhookUrl: string;
  secret?: string | null;
}): Promise<{
  sheetName: string;
  headers: string[];
  rows: Array<{
    company: string;
    role: string;
    platform: string;
    status: ApplicationStatus;
    job_url: string | null;
    salary_range: string | null;
    applied_at: string | null;
    ats_score: number | null;
    notes: string | null;
  }>;
}> {
  if (!isValidAppsScriptUrl(params.webhookUrl)) {
    throw new Error(
      "Webhook URL must be a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec)."
    );
  }

  const url = new URL(params.webhookUrl.trim());
  if (params.secret?.trim()) {
    url.searchParams.set("secret", params.secret.trim());
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    redirect: "follow",
  });

  const text = await res.text();
  let json: {
    ok?: boolean;
    error?: string;
    sheetName?: string;
    headers?: string[];
    rows?: SheetRowInput[];
  };

  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      "Google Apps Script returned HTML instead of JSON. Make sure Web App access is set to 'Anyone' and you used the /exec URL."
    );
  }

  if (!json.ok) {
    throw new Error(json.error || "Apps Script rejected the sync request.");
  }

  const rows = (json.rows || [])
    .filter((r) => Boolean((r.company || "").trim() || (r.role || "").trim()))
    .map((r) => {
      const company = (r.company || "").trim();
      const role = (r.role || "").trim();
      const jobUrl = (r.job_url || "").trim() || null;
      const status = normalizeSheetStatus(r.status);
      const platform =
        (r.platform || "").trim() || detectPlatformFromUrl(jobUrl) || "Direct";
      const appliedAt = parseFlexibleDate(r.applied_at);

      return {
        company: company || "Unknown Company",
        role: role || "Untitled Role",
        platform,
        status,
        job_url: jobUrl,
        salary_range: (r.salary_range || "").trim() || null,
        applied_at: appliedAt,
        ats_score: parseAtsScore(r.ats_score),
        notes: (r.notes || "").trim() || null,
      };
    });

  return {
    sheetName: json.sheetName || "Sheet1",
    headers: json.headers || [],
    rows,
  };
}

export async function pushBulkApplicationsToSheet(params: {
  webhookUrl: string;
  secret?: string | null;
  applications: Partial<ApplicationRecord>[];
}): Promise<{ inserted: number; updated: number; sheetName: string }> {
  if (!isValidAppsScriptUrl(params.webhookUrl)) {
    throw new Error("Invalid Google Apps Script Web App URL.");
  }

  const res = await fetch(params.webhookUrl.trim(), {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      secret: params.secret?.trim() || "",
      action: "bulk_upsert",
      applications: params.applications,
    }),
  });

  const text = await res.text();
  let json: {
    ok?: boolean;
    error?: string;
    inserted?: number;
    updated?: number;
    sheetName?: string;
  };
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      "Google Apps Script returned an unexpected response. Verify deployment access is 'Anyone'."
    );
  }

  if (!json.ok) {
    throw new Error(json.error || "Failed to push rows to Google Sheets.");
  }

  return {
    inserted: json.inserted || 0,
    updated: json.updated || 0,
    sheetName: json.sheetName || "Sheet1",
  };
}

/**
 * Best-effort auto-push hook: whenever an application is created/updated in ResuMake,
 * mirror it to the user's connected Google Sheet if auto-sync is enabled.
 */
export async function autoPushApplicationToSheet(params: {
  supabase: SupabaseClient;
  userId: string;
  application: Partial<ApplicationRecord>;
}): Promise<void> {
  try {
    const { data: profile } = await params.supabase
      .from("user_profiles")
      .select("sheets_webhook_url,sheets_secret,sheets_auto_sync")
      .eq("user_id", params.userId)
      .maybeSingle();

    if (
      !profile?.sheets_webhook_url ||
      profile.sheets_auto_sync === false ||
      !isValidAppsScriptUrl(profile.sheets_webhook_url)
    ) {
      return;
    }

    await fetch(profile.sheets_webhook_url.trim(), {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        secret: profile.sheets_secret?.trim() || "",
        action: "upsert",
        application: params.application,
      }),
    });
  } catch (err) {
    console.error("Google Sheets auto-push warning:", err);
  }
}
