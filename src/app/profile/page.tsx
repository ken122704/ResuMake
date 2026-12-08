"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Copy, Plus, Puzzle, Save, Star, Trash2, UserCog } from "lucide-react";
import { getAuthHeaders, supabase } from "@/lib/supabase";
import { AppNavbar } from "@/components/AppNavbar";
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
import type { CustomQAItem } from "@/types/resume";

interface ProfileResumeItem {
  resume_id: string;
  title: string;
  is_master?: boolean;
  ats_score?: number | null;
}

const DEFAULT_QA_PRESETS: CustomQAItem[] = [
  {
    question: "Why should we hire you?",
    answer: "",
  },
  {
    question: "What is your internet speed and backup power setup?",
    answer: "",
  },
];

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [extNotice, setExtNotice] = useState<string | null>(null);
  const [resumes, setResumes] = useState<ProfileResumeItem[]>([]);

  const [targetRolesInput, setTargetRolesInput] = useState("");
  const [locationsInput, setLocationsInput] = useState("Philippines, Remote");
  const [remoteOnly, setRemoteOnly] = useState(true);

  const [expectedSalary, setExpectedSalary] = useState("");
  const [noticePeriod, setNoticePeriod] = useState("");
  const [workAuthorization, setWorkAuthorization] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [customQa, setCustomQa] = useState<CustomQAItem[]>(DEFAULT_QA_PRESETS);

  useEffect(() => {
    const loadProfile = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/profile", { headers: authHeaders });
      if (res.ok) {
        const json = await res.json();
        const p = json.profile;
        if (p) {
          setTargetRolesInput((p.target_roles || []).join(", "));
          setLocationsInput(
            (p.preferred_locations || ["Philippines", "Remote"]).join(", ")
          );
          setRemoteOnly(Boolean(p.remote_only));
          setExpectedSalary(p.expected_salary || "");
          setNoticePeriod(p.notice_period || "");
          setWorkAuthorization(p.work_authorization || "");
          setLinkedinUrl(p.linkedin_url || "");
          setGithubUrl(p.github_url || "");
          setPortfolioUrl(p.portfolio_url || "");
          if (Array.isArray(p.custom_qa) && p.custom_qa.length > 0) {
            setCustomQa(p.custom_qa);
          }
        }
        setResumes((json.resumes || []) as ProfileResumeItem[]);
      }

      setLoading(false);
    };

    loadProfile();
  }, [router]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          target_roles: targetRolesInput
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          preferred_locations: locationsInput
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          remote_only: remoteOnly,
          expected_salary: expectedSalary,
          notice_period: noticePeriod,
          work_authorization: workAuthorization,
          linkedin_url: linkedinUrl,
          github_url: githubUrl,
          portfolio_url: portfolioUrl,
          custom_qa: customQa,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save profile.");
      }

      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetMaster = async (resumeId: string) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await supabase
      .from("resumes")
      .update({ is_master: false })
      .eq("user_id", user.id)
      .eq("is_master", true);

    await supabase
      .from("resumes")
      .update({ is_master: true })
      .eq("resume_id", resumeId);

    setResumes((prev) =>
      prev.map((r) => ({ ...r, is_master: r.resume_id === resumeId }))
    );
  };

  const updateQa = (index: number, field: keyof CustomQAItem, value: string) => {
    setCustomQa((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const addQa = () => {
    setCustomQa((prev) => [...prev, { question: "", answer: "" }]);
  };

  const removeQa = (index: number) => {
    setCustomQa((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleConnectExtension = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      alert("Please sign in first.");
      return;
    }

    window.postMessage(
      {
        type: "RESUMAKE_EXTENSION_CONNECT",
        apiUrl: window.location.origin,
        accessToken: session.access_token,
      },
      window.location.origin
    );
    setExtNotice(
      "Connection signal sent to the ResuMake Chrome Extension! If it isn't installed yet, load d:\\resumake\\extension in Chrome first."
    );
    setTimeout(() => setExtNotice(null), 5000);
  };

  const handleCopyExtensionToken = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      alert("Please sign in first.");
      return;
    }
    await navigator.clipboard.writeText(session.access_token);
    setExtNotice("Session token copied! Paste it in the Chrome Extension popup.");
    setTimeout(() => setExtNotice(null), 4000);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-slate-500">Loading Profile & Autofill Settings...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 md:p-8 dark:bg-slate-950">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
        <AppNavbar />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
              <UserCog className="h-6 w-6 sm:h-7 sm:w-7 text-blue-600 shrink-0" />
              Profile & Autofill Q&A
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1">
              Powers automated best-match job scoring and 1-click autofill across
              OnlineJobs.ph, JobStreet, and Indeed.
            </p>
          </div>
          {savedNotice && (
            <div className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Saved!
            </div>
          )}
        </div>

        {/* Master Resume Selection */}
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Master Resume</CardTitle>
            <CardDescription>
              Used as your baseline when scoring job matches and generating tailored
              copies.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {resumes.length === 0 ? (
              <div className="text-sm text-slate-500 flex items-center justify-between">
                <span>No resumes yet. Upload or create your Master Resume first.</span>
                <Link href="/dashboard">
                  <Button size="sm" variant="outline">
                    Go to Workspace
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {resumes.slice(0, 8).map((r) => (
                  <div
                    key={r.resume_id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border px-3 py-2 bg-white dark:bg-slate-950"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Star
                        className={
                          r.is_master
                            ? "h-4 w-4 text-amber-500 fill-amber-500 shrink-0"
                            : "h-4 w-4 text-slate-300 shrink-0"
                        }
                      />
                      <span className="text-sm font-medium truncate">
                        {r.title || "Untitled Resume"}
                      </span>
                      {r.is_master && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Active Master
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!r.is_master && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleSetMaster(r.resume_id)}
                        >
                          Set as Master
                        </Button>
                      )}
                      <Link href={`/builder/${r.resume_id}`}>
                        <Button size="xs" variant="ghost">
                          Edit
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <form onSubmit={handleSaveProfile} className="space-y-6">
          {/* Job Discovery Preferences */}
          <Card>
            <CardHeader className="border-b">
              <CardTitle>Job Matching Preferences</CardTitle>
              <CardDescription>
                Tell ResuMake which roles and locations to prioritize when scanning job
                boards.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <Label>Target Roles (comma-separated)</Label>
                <Input
                  value={targetRolesInput}
                  onChange={(e) => setTargetRolesInput(e.target.value)}
                  placeholder="Full Stack Developer, React Developer, Next.js Engineer, Virtual Assistant"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Preferred Locations (comma-separated)</Label>
                  <Input
                    value={locationsInput}
                    onChange={(e) => setLocationsInput(e.target.value)}
                    placeholder="Philippines, Remote, Worldwide"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={remoteOnly}
                      onChange={(e) => setRemoteOnly(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Prioritize remote jobs
                  </label>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Autofill Profile Details */}
          <Card>
            <CardHeader className="border-b">
              <CardTitle>Autofill Details</CardTitle>
              <CardDescription>
                Reused automatically for application forms and screening questions.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              <div className="space-y-1.5">
                <Label>Expected Salary</Label>
                <Input
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                  placeholder="$1,500/month or PHP 75,000/month"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Notice Period / Availability</Label>
                <Input
                  value={noticePeriod}
                  onChange={(e) => setNoticePeriod(e.target.value)}
                  placeholder="Immediate / 2 weeks"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label>Work Authorization</Label>
                <Input
                  value={workAuthorization}
                  onChange={(e) => setWorkAuthorization(e.target.value)}
                  placeholder="Authorized to work in the Philippines & remote international contractors"
                />
              </div>
              <div className="space-y-1.5">
                <Label>LinkedIn URL</Label>
                <Input
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/yourprofile"
                />
              </div>
              <div className="space-y-1.5">
                <Label>GitHub URL</Label>
                <Input
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/yourusername"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label>Portfolio / Website URL</Label>
                <Input
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://yourportfolio.com"
                />
              </div>
            </CardContent>
          </Card>

          {/* Custom Screening Q&A Bank */}
          <Card>
            <CardHeader className="border-b">
              <CardTitle>Screening Question & Answer Bank</CardTitle>
              <CardDescription>
                Pre-write answers to recurring OnlineJobs.ph, JobStreet, and Indeed
                questions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {customQa.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border p-3.5 space-y-2.5 bg-white dark:bg-slate-950 relative"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs text-slate-500">Question #{idx + 1}</Label>
                    <button
                      type="button"
                      onClick={() => removeQa(idx)}
                      className="text-slate-400 hover:text-red-500 p-1"
                      title="Remove Q&A"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Input
                    value={item.question}
                    onChange={(e) => updateQa(idx, "question", e.target.value)}
                    placeholder="e.g., What are your hours of availability (EST/PST/PHT)?"
                  />
                  <Textarea
                    value={item.answer}
                    onChange={(e) => updateQa(idx, "answer", e.target.value)}
                    placeholder="Your saved answer..."
                    className="min-h-20"
                  />
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                className="w-full border-dashed gap-1.5"
                onClick={addQa}
              >
                <Plus className="h-4 w-4" />
                Add Screening Question
              </Button>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="lg"
              className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
              disabled={saving}
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Profile Settings"}
            </Button>
          </div>
        </form>

        {/* Chrome Extension Copilot Connection */}
        <Card id="extension">
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2">
              <Puzzle className="h-5 w-5 text-blue-600" />
              ResuMake Chrome Extension Copilot (OnlineJobs.ph · JobStreet · Indeed)
            </CardTitle>
            <CardDescription>
              Scan live job boards for Best Match % badges, auto-tailor &amp; attach your
              pure-black Harvard PDF, autofill OnlineJobs pitches, and auto-log
              applications to your Tracker.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <ol className="list-decimal pl-5 text-sm text-slate-600 dark:text-slate-300 space-y-1">
              <li>
                Open <code className="text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">chrome://extensions</code> in Chrome and enable <strong>Developer mode</strong>.
              </li>
              <li>
                Click <strong>Load unpacked</strong> and select the{" "}
                <code className="text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded break-all">d:\resumake\extension</code> folder.
              </li>
              <li>
                Click <strong>Connect Extension</strong> below (or copy your token into the extension popup).
              </li>
            </ol>

            {extNotice && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                {extNotice}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                onClick={handleConnectExtension}
              >
                <Puzzle className="h-4 w-4" />
                Connect Chrome Extension
              </Button>
              <Button
                type="button"
                variant="outline"
                className="gap-1.5"
                onClick={handleCopyExtensionToken}
              >
                <Copy className="h-4 w-4" />
                Copy Session Token
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
