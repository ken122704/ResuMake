"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Sparkles,
  Check,
  AlertTriangle,
  ArrowRight,
  GitCompare,
  MessageSquareText,
} from "lucide-react";
import { getAuthHeaders, supabase } from "@/lib/supabase";
import { downloadResumePdf } from "@/lib/pdf-export";
import { AppNavbar } from "@/components/AppNavbar";
import { ResumePreview } from "@/components/resume/ResumePreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type AtsFeedback,
  type ResumeContent,
  type ResumeRecord,
  parseBulletLines,
} from "@/types/resume";
import { cn } from "@/lib/utils";

interface OptimizationResponse {
  originalResume: ResumeContent;
  tailoredResume: ResumeContent;
  savedResume: ResumeRecord;
  savedMasterRecord: ResumeRecord | null;
  application: { id: string; status: string } | null;
  atsFeedback: AtsFeedback;
  extractedJob: {
    company: string;
    role: string;
    location: string;
    salary: string;
    platform: string;
  };
  tailoredPitch: string;
  sharePath: string;
}

function OptimizeWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialResumeId = searchParams.get("resumeId");

  const [loading, setLoading] = useState(true);
  const [savedResumes, setSavedResumes] = useState<ResumeRecord[]>([]);

  const [sourceMode, setSourceMode] = useState<"upload" | "saved">(
    initialResumeId ? "saved" : "upload"
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saveBaseAsMaster, setSaveBaseAsMaster] = useState(true);
  const [selectedResumeId, setSelectedResumeId] = useState<string>(
    initialResumeId || ""
  );

  const [jobDescription, setJobDescription] = useState("");
  const [jobUrl, setJobUrl] = useState("");

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OptimizationResponse | null>(null);

  const [activeTab, setActiveTab] = useState<"preview" | "diff" | "pitch">("preview");
  const [isExporting, setIsExporting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const loadSessionAndResumes = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const { data } = await supabase
        .from("resumes")
        .select("*")
        .order("is_master", { ascending: false })
        .order("created_at", { ascending: false });

      if (data && data.length > 0) {
        const list = data as ResumeRecord[];
        setSavedResumes(list);

        if (initialResumeId) {
          setSelectedResumeId(initialResumeId);
          setSourceMode("saved");
        } else {
          const master = list.find((r) => r.is_master) || list[0];
          setSelectedResumeId(master.resume_id);
        }
      }

      setLoading(false);
    };

    loadSessionAndResumes();
  }, [router, initialResumeId]);

  const handleOptimize = async () => {
    setError(null);

    if (!jobDescription.trim()) {
      setError("Please paste the target Job Description first.");
      return;
    }

    if (sourceMode === "upload" && !selectedFile) {
      setError("Please upload your current resume (PDF, DOCX, or TXT).");
      return;
    }

    if (sourceMode === "saved" && !selectedResumeId) {
      setError("Please choose one of your saved resumes.");
      return;
    }

    setIsOptimizing(true);

    try {
      const authHeaders = await getAuthHeaders();
      const formData = new FormData();
      formData.append("jobDescription", jobDescription.trim());
      if (jobUrl.trim()) formData.append("jobUrl", jobUrl.trim());

      if (sourceMode === "upload" && selectedFile) {
        formData.append("file", selectedFile);
        formData.append("saveBaseAsMaster", String(saveBaseAsMaster));
      } else {
        formData.append("resumeId", selectedResumeId);
      }

      const res = await fetch("/api/optimize-resume", {
        method: "POST",
        headers: authHeaders,
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Optimization failed. Please try again.");
      }

      const typed = data as OptimizationResponse;
      setResult(typed);
      setActiveTab("preview");

      // Refresh saved resumes list so the new tailored copy appears immediately
      setSavedResumes((prev) => {
        const additions: ResumeRecord[] = [typed.savedResume];
        if (typed.savedMasterRecord) additions.push(typed.savedMasterRecord);
        return [...additions, ...prev];
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong while optimizing."
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!result) return;
    setIsExporting(true);
    try {
      await downloadResumePdf(result.tailoredResume);
    } finally {
      setIsExporting(false);
    }
  };

  const copyToClipboard = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      alert("Could not copy automatically. Please copy manually.");
    }
  };

  const shareUrl =
    result && typeof window !== "undefined"
      ? `${window.location.origin}${result.sharePath}`
      : result?.sharePath || "";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-slate-500">Loading AI Optimizer...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 md:p-8 dark:bg-slate-950">
      <div className="max-w-[1440px] mx-auto">
        <AppNavbar />

        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 sm:h-7 sm:w-7 text-blue-600 shrink-0" />
            Auto-Optimize Resume for a Job
          </h1>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1">
            Upload your resume (PDF/DOCX) or pick your Master Resume, paste the job
            description, and ResuMake will create a new tailored pure-black Harvard ATS
            copy + OnlineJobs pitch + tracker entry.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: Inputs */}
          <Card className="xl:col-span-5">
            <CardHeader className="border-b">
              <CardTitle>1. Attach Resume & Job Description</CardTitle>
              <CardDescription>
                Your original resume is never overwritten — we always save a new tailored
                copy.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 pt-4">
              {/* Source Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setSourceMode("upload")}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium transition-colors",
                    sourceMode === "upload"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
                  )}
                >
                  <FileUp className="h-4 w-4" />
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode("saved")}
                  disabled={savedResumes.length === 0}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium transition-colors disabled:opacity-50",
                    sourceMode === "saved"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
                  )}
                >
                  <FileText className="h-4 w-4" />
                  Saved Resume ({savedResumes.length})
                </button>
              </div>

              {/* Upload Panel */}
              {sourceMode === "upload" ? (
                <div className="space-y-3">
                  <Label htmlFor="resume-file">Current Resume (PDF, DOCX, or TXT)</Label>
                  <label
                    htmlFor="resume-file"
                    className={cn(
                      "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 cursor-pointer transition-colors text-center",
                      selectedFile
                        ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20"
                        : "border-slate-300 hover:border-blue-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                    )}
                  >
                    <FileUp className="h-7 w-7 text-blue-600" />
                    {selectedFile ? (
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">
                          {selectedFile.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {(selectedFile.size / 1024).toFixed(1)} KB — click to replace
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="font-medium text-slate-700 dark:text-slate-200 text-sm">
                          Click to upload your current resume
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          PDF, DOCX, or TXT up to 10 MB
                        </p>
                      </div>
                    )}
                    <input
                      id="resume-file"
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="hidden"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveBaseAsMaster}
                      onChange={(e) => setSaveBaseAsMaster(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Also save parsed original as my Master Resume
                  </label>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="saved-resume-select">Select Base Resume</Label>
                  <select
                    id="saved-resume-select"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {savedResumes.map((r) => (
                      <option key={r.resume_id} value={r.resume_id}>
                        {r.is_master ? "★ [Master] " : ""}
                        {r.title || "Untitled Resume"}
                        {r.ats_score ? ` (ATS ${r.ats_score}%)` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Job URL */}
              <div className="space-y-2">
                <Label htmlFor="job-url">Job Link (Optional)</Label>
                <Input
                  id="job-url"
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://www.onlinejobs.ph/jobseekers/job/..."
                />
                <p className="text-xs text-slate-500">
                  Auto-detects OnlineJobs.ph, JobStreet, Indeed, LinkedIn, and links to
                  your tracker.
                </p>
              </div>

              {/* Job Description */}
              <div className="space-y-2">
                <Label htmlFor="job-description">Target Job Description *</Label>
                <Textarea
                  id="job-description"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the full job posting (role title, responsibilities, required skills, qualifications)..."
                  className="min-h-56"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}

              <Button
                size="lg"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                onClick={handleOptimize}
                disabled={isOptimizing}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {isOptimizing
                  ? "Parsing & Tailoring with Gemini AI..."
                  : "Auto-Optimize Resume"}
              </Button>
            </CardContent>
          </Card>

          {/* RIGHT: Output Workspace */}
          <div className="xl:col-span-7 space-y-6">
            {!result ? (
              <Card className="border-dashed">
                <CardContent className="py-20 text-center space-y-3">
                  <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center dark:bg-blue-950">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Your tailored Harvard ATS resume will appear here
                  </h2>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    We preserve your real work history without inventing fake experience,
                    reframe your bullets with exact JD keywords, score your ATS match, and
                    draft a pitch ready for OnlineJobs.ph or JobStreet.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* ATS Score & Status Banner */}
                <Card>
                  <CardContent className="pt-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Saved as new tailored copy</span>
                          {result.application && (
                            <>
                              <span>·</span>
                              <Link
                                href="/tracker"
                                className="underline hover:text-emerald-800 dark:hover:text-emerald-300"
                              >
                                View in Tracker
                              </Link>
                            </>
                          )}
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                          {result.extractedJob.role} — {result.extractedJob.company}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Platform: {result.extractedJob.platform}
                          {result.extractedJob.location
                            ? ` · ${result.extractedJob.location}`
                            : ""}
                          {result.extractedJob.salary
                            ? ` · ${result.extractedJob.salary}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-xs uppercase tracking-wide text-slate-500 font-medium">
                            ATS Match
                          </div>
                          <div
                            className={cn(
                              "text-3xl font-extrabold",
                              result.atsFeedback.score >= 80
                                ? "text-emerald-600"
                                : result.atsFeedback.score >= 65
                                  ? "text-amber-600"
                                  : "text-red-600"
                            )}
                          >
                            {result.atsFeedback.score}%
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Keywords & Summary */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mb-2">
                          <Check className="h-3.5 w-3.5" />
                          Matched Keywords ({result.atsFeedback.matchedKeywords.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {result.atsFeedback.matchedKeywords.slice(0, 14).map((kw) => (
                            <span
                              key={kw}
                              className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-300"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 flex items-center gap-1 mb-2">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Skill Gaps ({result.atsFeedback.missingKeywords.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {result.atsFeedback.missingKeywords.length > 0 ? (
                            result.atsFeedback.missingKeywords.slice(0, 12).map((kw) => (
                              <span
                                key={kw}
                                className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs text-amber-800 dark:bg-amber-950/50 dark:border-amber-900 dark:text-amber-300"
                              >
                                {kw}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-500">
                              No major keyword gaps detected.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {result.atsFeedback.changesSummary.length > 0 && (
                      <div className="pt-2 border-t">
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                          What Changed
                        </div>
                        <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                          {result.atsFeedback.changesSummary.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 pt-3 border-t">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant={activeTab === "preview" ? "secondary" : "ghost"}
                          onClick={() => setActiveTab("preview")}
                        >
                          <FileText className="mr-1.5 h-4 w-4" />
                          Harvard Preview
                        </Button>
                        <Button
                          size="sm"
                          variant={activeTab === "diff" ? "secondary" : "ghost"}
                          onClick={() => setActiveTab("diff")}
                        >
                          <GitCompare className="mr-1.5 h-4 w-4" />
                          Before / After
                        </Button>
                        <Button
                          size="sm"
                          variant={activeTab === "pitch" ? "secondary" : "ghost"}
                          onClick={() => setActiveTab("pitch")}
                        >
                          <MessageSquareText className="mr-1.5 h-4 w-4" />
                          Pitch & Link
                        </Button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none bg-blue-600 hover:bg-blue-700 text-white"
                          onClick={handleDownloadPdf}
                          disabled={isExporting}
                        >
                          <Download className="mr-1.5 h-4 w-4" />
                          {isExporting ? "Exporting..." : "Download ATS PDF"}
                        </Button>
                        <Link
                          href={`/builder/${result.savedResume.resume_id}`}
                          className="flex-1 sm:flex-none"
                        >
                          <Button size="sm" variant="outline" className="w-full">
                            Edit in Builder
                            <ArrowRight className="ml-1.5 h-4 w-4" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* TAB 1: Pure-Black Harvard Preview */}
                {activeTab === "preview" && (
                  <div className="overflow-x-auto flex justify-center pb-8">
                    <ResumePreview
                      personalDetails={result.tailoredResume.personalDetails}
                      experiences={result.tailoredResume.experiences}
                      projects={result.tailoredResume.projects}
                      educations={result.tailoredResume.educations}
                      skills={result.tailoredResume.skills}
                    />
                  </div>
                )}

                {/* TAB 2: Before / After Diff */}
                {activeTab === "diff" && (
                  <Card>
                    <CardHeader className="border-b">
                      <CardTitle>Before vs. After Optimization</CardTitle>
                      <CardDescription>
                        Review every adjustment Gemini made to your experience, projects,
                        and skills.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-4">
                      {/* Skills Diff */}
                      <div>
                        <h3 className="text-sm font-semibold mb-2">Skills</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-lg border p-3 bg-slate-50 dark:bg-slate-900">
                            <div className="font-semibold text-slate-500 mb-1">Original</div>
                            <p className="whitespace-pre-line text-slate-700 dark:text-slate-300">
                              {result.originalResume.skills || "—"}
                            </p>
                          </div>
                          <div className="rounded-lg border border-emerald-200 p-3 bg-emerald-50/40 dark:bg-emerald-950/20 dark:border-emerald-900">
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                              Optimized
                            </div>
                            <p className="whitespace-pre-line text-slate-900 dark:text-slate-100">
                              {result.tailoredResume.skills || "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Experience Diff */}
                      <div>
                        <h3 className="text-sm font-semibold mb-2">Experience Bullets</h3>
                        <div className="space-y-3">
                          {result.tailoredResume.experiences.map((optExp, idx) => {
                            const origExp =
                              result.originalResume.experiences.find(
                                (e) =>
                                  e.company.toLowerCase() ===
                                    optExp.company.toLowerCase() &&
                                  e.position.toLowerCase() ===
                                    optExp.position.toLowerCase()
                              ) || result.originalResume.experiences[idx];

                            return (
                              <div
                                key={optExp.id}
                                className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
                              >
                                <div className="rounded-lg border p-3 bg-slate-50 dark:bg-slate-900">
                                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                                    Original: {origExp?.position || optExp.position}
                                  </div>
                                  <div className="text-slate-500 mb-1.5">
                                    {origExp?.company || optExp.company}
                                  </div>
                                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                                    {parseBulletLines(origExp?.description).map((b, i) => (
                                      <li key={i}>{b}</li>
                                    ))}
                                  </ul>
                                </div>
                                <div className="rounded-lg border border-emerald-200 p-3 bg-emerald-50/40 dark:bg-emerald-950/20 dark:border-emerald-900">
                                  <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                                    Optimized: {optExp.position}
                                  </div>
                                  <div className="text-emerald-700/80 dark:text-emerald-400/80 mb-1.5">
                                    {optExp.company}
                                  </div>
                                  <ul className="list-disc pl-4 space-y-1 text-slate-900 dark:text-slate-100">
                                    {parseBulletLines(optExp.description).map((b, i) => (
                                      <li key={i}>{b}</li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* TAB 3: OnlineJobs Pitch & Share Link */}
                {activeTab === "pitch" && (
                  <Card>
                    <CardHeader className="border-b">
                      <CardTitle>Tailored Application Pitch & Share Link</CardTitle>
                      <CardDescription>
                        Ready to paste into OnlineJobs.ph, JobStreet, or email applications.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5 pt-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>Shareable Pure-Black Harvard Resume Link</Label>
                          <div className="flex gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => copyToClipboard("link", shareUrl)}
                            >
                              {copiedKey === "link" ? (
                                <Check className="mr-1 h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="mr-1 h-3 w-3" />
                              )}
                              {copiedKey === "link" ? "Copied" : "Copy Link"}
                            </Button>
                            <Link href={result.sharePath} target="_blank">
                              <Button size="xs" variant="ghost">
                                <ExternalLink className="h-3 w-3" />
                              </Button>
                            </Link>
                          </div>
                        </div>
                        <Input readOnly value={shareUrl} className="font-mono text-xs" />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>Tailored Pitch / Cover Message</Label>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              copyToClipboard(
                                "pitch",
                                `${result.tailoredPitch}\n\nResume: ${shareUrl}`
                              )
                            }
                          >
                            {copiedKey === "pitch" ? (
                              <Check className="mr-1 h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="mr-1 h-3 w-3" />
                            )}
                            {copiedKey === "pitch" ? "Copied" : "Copy Pitch + Link"}
                          </Button>
                        </div>
                        <Textarea
                          readOnly
                          value={result.tailoredPitch}
                          className="min-h-48 text-sm leading-relaxed"
                        />
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function OptimizePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
          <p className="text-slate-500">Loading AI Optimizer...</p>
        </div>
      }
    >
      <OptimizeWorkspace />
    </Suspense>
  );
}
