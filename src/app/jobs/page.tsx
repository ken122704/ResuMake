"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
  X,
  Check,
  Puzzle,
} from "lucide-react";
import { getAuthHeaders, supabase } from "@/lib/supabase";
import { downloadResumePdf } from "@/lib/pdf-export";
import { AppNavbar } from "@/components/AppNavbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import type {
  JobMatchRecord,
  JobMatchStatus,
  ResumeContent,
  ResumeRecord,
} from "@/types/resume";
import { cn } from "@/lib/utils";

const SOURCE_LABELS: Record<string, string> = {
  onlinejobs: "OnlineJobs.ph",
  jobstreet: "JobStreet",
  indeed: "Indeed",
  jsearch: "JSearch (Indeed/LinkedIn)",
  remoteok: "RemoteOK",
  remotive: "Remotive",
  arbeitnow: "Arbeitnow",
};

interface QuickTailorResult {
  jobId: string;
  resumeId: string;
  tailoredResume: ResumeContent;
  atsScore: number;
  tailoredPitch: string;
  sharePath: string;
  jobUrl: string;
}

export default function JobsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<JobMatchRecord[]>([]);
  const [masterResumeId, setMasterResumeId] = useState<string | null>(null);
  const [jsearchConfigured, setJsearchConfigured] = useState(false);

  const [syncQuery, setSyncQuery] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [minScore, setMinScore] = useState(0);
  const [statusTab, setStatusTab] = useState<"active" | "saved" | "applied" | "dismissed">(
    "active"
  );

  const [tailoringJobId, setTailoringJobId] = useState<string | null>(null);
  const [quickResult, setQuickResult] = useState<QuickTailorResult | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedPitch, setCopiedPitch] = useState(false);

  useEffect(() => {
    const loadJobs = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const authHeaders = await getAuthHeaders();
      const [jobsRes, resumeRes] = await Promise.all([
        fetch("/api/jobs", { headers: authHeaders }),
        supabase
          .from("resumes")
          .select("resume_id,is_master")
          .order("is_master", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(1),
      ]);

      if (jobsRes.ok) {
        const json = await jobsRes.json();
        setJobs((json.jobs || []) as JobMatchRecord[]);
        setJsearchConfigured(Boolean(json.jsearchConfigured));
      }

      if (resumeRes.data && resumeRes.data.length > 0) {
        setMasterResumeId(resumeRes.data[0].resume_id);
      }

      setLoading(false);
    };

    loadJobs();
  }, [router]);

  const handleSyncJobs = async () => {
    setIsSyncing(true);
    setSyncNotice(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/jobs/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ query: syncQuery.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to sync jobs.");
      }

      setJobs((data.jobs || []) as JobMatchRecord[]);
      setJsearchConfigured(Boolean(data.jsearchConfigured));
      const sources = Array.isArray(data.sourcesUsed) ? data.sourcesUsed.join(", ") : "";
      setSyncNotice(
        `Scored ${data.syncedCount || 0} best matches${sources ? ` from ${sources}` : ""}.`
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not sync jobs.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleStatusChange = async (id: string, status: JobMatchStatus) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status } : j)));
    const authHeaders = await getAuthHeaders();
    await fetch("/api/jobs", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ id, status }),
    });
  };

  const handleQuickTailor = async (job: JobMatchRecord) => {
    if (!masterResumeId) {
      alert(
        "Please upload or create at least one Master Resume first so AI can tailor it for this job."
      );
      router.push("/dashboard");
      return;
    }

    setTailoringJobId(job.id);
    setQuickResult(null);

    try {
      const authHeaders = await getAuthHeaders();
      const jd =
        job.job_description?.trim() ||
        `Role: ${job.role}\nCompany: ${job.company}\nLocation: ${job.location || "Remote"}\nSkills: ${(job.matched_skills || []).concat(job.missing_skills || []).join(", ")}`;

      const res = await fetch("/api/optimize-resume", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          resumeId: masterResumeId,
          jobDescription: jd,
          jobUrl: job.job_url,
          platform: SOURCE_LABELS[job.source] || job.source,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to tailor resume.");
      }

      const saved = data.savedResume as ResumeRecord;
      setQuickResult({
        jobId: job.id,
        resumeId: saved.resume_id,
        tailoredResume: data.tailoredResume as ResumeContent,
        atsScore: data.atsFeedback?.score ?? job.match_score,
        tailoredPitch: data.tailoredPitch || "",
        sharePath: data.sharePath || "",
        jobUrl: job.job_url,
      });

      await handleStatusChange(job.id, "saved");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not tailor resume.");
    } finally {
      setTailoringJobId(null);
    }
  };

  const handleDownloadQuickPdf = async () => {
    if (!quickResult) return;
    setExportingPdf(true);
    try {
      await downloadResumePdf(quickResult.tailoredResume);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopyPitch = async () => {
    if (!quickResult) return;
    const fullShareUrl =
      typeof window !== "undefined" && quickResult.sharePath
        ? `${window.location.origin}${quickResult.sharePath}`
        : quickResult.sharePath;
    const text = fullShareUrl
      ? `${quickResult.tailoredPitch}\n\nResume: ${fullShareUrl}`
      : quickResult.tailoredPitch;
    await navigator.clipboard.writeText(text);
    setCopiedPitch(true);
    setTimeout(() => setCopiedPitch(false), 2000);
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (statusTab === "active" && job.status === "dismissed") return false;
      if (statusTab === "saved" && job.status !== "saved") return false;
      if (statusTab === "applied" && job.status !== "applied") return false;
      if (statusTab === "dismissed" && job.status !== "dismissed") return false;

      if (sourceFilter !== "all" && job.source !== sourceFilter) return false;
      if (job.match_score < minScore) return false;
      if (!q) return true;

      return (
        job.role.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        (job.location || "").toLowerCase().includes(q) ||
        (job.matched_skills || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [jobs, search, sourceFilter, minScore, statusTab]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-slate-500">Loading Best Matches...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 md:p-8 dark:bg-slate-950">
      <div className="max-w-[1440px] mx-auto space-y-5 sm:space-y-6">
        <AppNavbar />

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
              <Compass className="h-6 w-6 sm:h-7 sm:w-7 text-blue-600 shrink-0" />
              Best-Match Jobs
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1">
              AI-ranked jobs matched against your Master Resume &amp; skills — synced from
              live job APIs and your OnlineJobs.ph / JobStreet / Indeed Chrome Copilot.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <Input
              value={syncQuery}
              onChange={(e) => setSyncQuery(e.target.value)}
              placeholder="Optional role keyword (e.g. React, VA)"
              className="w-full sm:w-60 bg-white dark:bg-slate-900"
            />
            <Button
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
              onClick={handleSyncJobs}
              disabled={isSyncing}
            >
              <RefreshCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
              {isSyncing ? "Scanning & Scoring..." : "Sync Best Matches"}
            </Button>
          </div>
        </div>

        {/* Source & Extension Tip Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          <div className="flex items-center gap-2">
            <Puzzle className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span>
              <strong>OnlineJobs.ph, JobStreet &amp; Indeed:</strong> Open any search page
              with the <strong>ResuMake Chrome Extension</strong> and click{" "}
              <em>Scan Page Matches</em> to rank listings live &amp; sync them here.
              {!jsearchConfigured &&
                " (Optional: add RAPIDAPI_KEY to .env.local to also sync Indeed/LinkedIn via JSearch.)"}
            </span>
          </div>
          <Link href="/profile#extension" className="font-semibold underline shrink-0">
            Extension Setup →
          </Link>
        </div>

        {syncNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {syncNotice}
          </div>
        )}

        {/* Quick Tailor Success Banner */}
        {quickResult && (
          <Card className="border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-900">
            <CardContent className="pt-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Tailored Harvard Resume Ready (ATS {quickResult.atsScore}%) · Auto-added
                  to Tracker!
                </div>
                <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                  Download your pure-black ATS PDF or copy the OnlineJobs pitch, then open
                  the job posting to apply.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                  onClick={handleDownloadQuickPdf}
                  disabled={exportingPdf}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  {exportingPdf ? "Exporting..." : "Download ATS PDF"}
                </Button>
                <Button size="sm" variant="outline" onClick={handleCopyPitch}>
                  {copiedPitch ? (
                    <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {copiedPitch ? "Copied Pitch!" : "Copy Pitch + Link"}
                </Button>
                <Link href={`/builder/${quickResult.resumeId}`}>
                  <Button size="sm" variant="outline">
                    Edit Resume
                  </Button>
                </Link>
                <a
                  href={quickResult.jobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button size="sm" variant="secondary">
                    Open Job
                    <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </a>
                <button
                  type="button"
                  onClick={() => setQuickResult(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:min-w-[200px] sm:flex-1 sm:max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, company, skill..."
                className="pl-8"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex gap-2">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="h-8 w-full sm:w-auto rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                <option value="all">All Sources</option>
                {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="h-8 w-full sm:w-auto rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                <option value={0}>Any Match %</option>
                <option value={60}>60%+ Match</option>
                <option value={75}>75%+ Match</option>
                <option value={85}>85%+ Match</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg w-full md:w-auto">
            {(["active", "saved", "applied", "dismissed"] as const).map((tab) => (
              <Button
                key={tab}
                size="xs"
                variant={statusTab === tab ? "secondary" : "ghost"}
                onClick={() => setStatusTab(tab)}
                className={cn(
                  "capitalize",
                  statusTab === tab && "bg-white dark:bg-slate-900 shadow-xs"
                )}
              >
                {tab}
              </Button>
            ))}
          </div>
        </div>

        {/* Job Matches Grid */}
        {filteredJobs.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-16 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center dark:bg-blue-950">
                <Compass className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold">No job matches to show yet</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Click <strong>Sync Best Matches</strong> above to pull and rank remote
                jobs against your Master Resume, or scan OnlineJobs.ph / JobStreet /
                Indeed using the Chrome Extension.
              </p>
              <Button
                className="bg-blue-600 hover:bg-blue-700 text-white"
                onClick={handleSyncJobs}
                disabled={isSyncing}
              >
                {isSyncing ? "Syncing..." : "Sync Best Matches Now"}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredJobs.map((job) => (
              <Card key={job.id} className="flex flex-col justify-between">
                <CardContent className="pt-1 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          {SOURCE_LABELS[job.source] || job.source}
                        </span>
                        {job.location && (
                          <span className="text-xs text-slate-500 truncate max-w-[200px]">
                            {job.location}
                          </span>
                        )}
                        {job.salary && (
                          <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                            {job.salary}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {job.role}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {job.company}
                      </p>
                    </div>

                    <div
                      className={cn(
                        "shrink-0 rounded-xl px-3 py-1.5 text-center border",
                        job.match_score >= 80
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-300"
                          : job.match_score >= 65
                            ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/50 dark:border-blue-900 dark:text-blue-300"
                            : "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/50 dark:border-amber-900 dark:text-amber-300"
                      )}
                    >
                      <div className="text-lg font-extrabold leading-none">
                        {job.match_score}%
                      </div>
                      <div className="text-[10px] uppercase tracking-wide mt-0.5">
                        Match
                      </div>
                    </div>
                  </div>

                  {job.match_reason && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {job.match_reason}
                    </p>
                  )}

                  {(job.matched_skills?.length > 0 || job.missing_skills?.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {(job.matched_skills || []).slice(0, 6).map((skill) => (
                        <span
                          key={`m-${skill}`}
                          className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300"
                        >
                          ✓ {skill}
                        </span>
                      ))}
                      {(job.missing_skills || []).slice(0, 4).map((skill) => (
                        <span
                          key={`g-${skill}`}
                          className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300"
                        >
                          Gap: {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                        onClick={() => handleQuickTailor(job)}
                        disabled={tailoringJobId === job.id}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {tailoringJobId === job.id
                          ? "Tailoring..."
                          : "Auto-Tailor Resume"}
                      </Button>

                      <a
                        href={job.job_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button size="sm" variant="outline" className="gap-1.5">
                          Open &amp; Apply
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    </div>

                    <div className="flex items-center gap-1">
                      {job.status !== "applied" && (
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => handleStatusChange(job.id, "applied")}
                        >
                          Mark Applied
                        </Button>
                      )}
                      {job.status !== "dismissed" && (
                        <Button
                          size="xs"
                          variant="ghost"
                          className="text-slate-400 hover:text-red-500"
                          onClick={() => handleStatusChange(job.id, "dismissed")}
                          title="Dismiss match"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
