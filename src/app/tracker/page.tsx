"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Briefcase,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Kanban,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { authFetch, getAuthHeaders, supabase } from "@/lib/supabase";
import { downloadResumePdf } from "@/lib/pdf-export";
import { AppNavbar } from "@/components/AppNavbar";
import { SheetsSyncPanel } from "@/components/SheetsSyncPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EMPTY_PERSONAL_DETAILS,
  type ApplicationRecord,
  type ApplicationStatus,
  type ResumeRecord,
} from "@/types/resume";
import { cn } from "@/lib/utils";

interface LinkedResumeSummary {
  resume_id: string;
  title: string;
  share_token?: string | null;
  ats_score?: number | null;
}

interface ApplicationWithResume extends ApplicationRecord {
  resume?: LinkedResumeSummary | null;
}

const STATUS_META: Record<
  ApplicationStatus,
  { label: string; badgeClass: string; columnAccent: string }
> = {
  saved: {
    label: "Saved",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    columnAccent: "border-t-slate-400",
  },
  applied: {
    label: "Applied",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900",
    columnAccent: "border-t-blue-500",
  },
  interview: {
    label: "Interview",
    badgeClass:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900",
    columnAccent: "border-t-violet-500",
  },
  offer: {
    label: "Offer",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900",
    columnAccent: "border-t-emerald-500",
  },
  rejected: {
    label: "Rejected",
    badgeClass:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900",
    columnAccent: "border-t-red-500",
  },
  ghosted: {
    label: "Ghosted",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900",
    columnAccent: "border-t-amber-500",
  },
};

const KANBAN_COLUMNS: ApplicationStatus[] = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function TrackerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<ApplicationWithResume[]>([]);
  const [resumes, setResumes] = useState<LinkedResumeSummary[]>([]);

  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban");
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [showAddForm, setShowAddForm] = useState(false);
  const [showSheetsPanel, setShowSheetsPanel] = useState(false);
  const [sheetsConnected, setSheetsConnected] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [exportingResumeId, setExportingResumeId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");

  // Edit application modal state
  const [editingApp, setEditingApp] = useState<ApplicationWithResume | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editCompany, setEditCompany] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editPlatform, setEditPlatform] = useState("");
  const [editJobUrl, setEditJobUrl] = useState("");
  const [editSalary, setEditSalary] = useState("");
  const [editStatus, setEditStatus] = useState<ApplicationStatus>("applied");
  const [editResumeId, setEditResumeId] = useState("");
  const [editAppliedDate, setEditAppliedDate] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // New application form state
  const [newCompany, setNewCompany] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newPlatform, setNewPlatform] = useState("OnlineJobs.ph");
  const [newJobUrl, setNewJobUrl] = useState("");
  const [newSalary, setNewSalary] = useState("");
  const [newStatus, setNewStatus] = useState<ApplicationStatus>("applied");
  const [newResumeId, setNewResumeId] = useState("");
  const [newNotes, setNewNotes] = useState("");

  useEffect(() => {
    const loadTracker = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const authHeaders = await getAuthHeaders();
      const [appRes, resumeRes] = await Promise.all([
        fetch("/api/applications", { headers: authHeaders }),
        supabase
          .from("resumes")
          .select("resume_id,title,share_token,ats_score")
          .order("created_at", { ascending: false }),
      ]);

      if (appRes.ok) {
        const json = await appRes.json();
        setApplications((json.applications || []) as ApplicationWithResume[]);
      }

      if (resumeRes.data) {
        setResumes(resumeRes.data as LinkedResumeSummary[]);
      }

      setLoading(false);
    };

    loadTracker();
  }, [router]);

  const platforms = useMemo(() => {
    const set = new Set<string>();
    applications.forEach((a) => {
      if (a.platform) set.add(a.platform);
    });
    return Array.from(set).sort();
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((app) => {
      if (platformFilter !== "all" && app.platform !== platformFilter) return false;
      if (statusFilter !== "all" && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        app.company.toLowerCase().includes(q) ||
        app.role.toLowerCase().includes(q) ||
        (app.platform || "").toLowerCase().includes(q) ||
        (app.notes || "").toLowerCase().includes(q)
      );
    });
  }, [applications, search, platformFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = applications.length;
    const applied = applications.filter((a) => a.status === "applied").length;
    const interview = applications.filter((a) => a.status === "interview").length;
    const offer = applications.filter((a) => a.status === "offer").length;
    const rejected = applications.filter((a) => a.status === "rejected").length;
    const scored = applications.filter((a) => typeof a.ats_score === "number");
    const avgAts =
      scored.length > 0
        ? Math.round(
            scored.reduce((sum, a) => sum + (a.ats_score || 0), 0) / scored.length
          )
        : null;
    return { total, applied, interview, offer, rejected, avgAts };
  }, [applications]);

  const handleStatusChange = async (id: string, nextStatus: ApplicationStatus) => {
    const previous = applications;
    setApplications((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: nextStatus,
              applied_at:
                nextStatus === "applied" && !item.applied_at
                  ? new Date().toISOString()
                  : item.applied_at,
            }
          : item
      )
    );

    const authHeaders = await getAuthHeaders();
    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ status: nextStatus }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.application) {
        setApplications((prev) =>
          prev.map((item) => (item.id === id ? json.application : item))
        );
      }
    } else {
      setApplications(previous);
      alert("Failed to update status.");
    }
  };

  const handleSaveNotes = async (id: string) => {
    const authHeaders = await getAuthHeaders();
    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ notes: notesDraft }),
    });

    if (res.ok) {
      const json = await res.json();
      setApplications((prev) =>
        prev.map((item) => (item.id === id ? json.application : item))
      );
      setEditingNotesId(null);
    } else {
      alert("Failed to save notes.");
    }
  };

  const openEditModal = (app: ApplicationWithResume) => {
    setEditingApp(app);
    setEditCompany(app.company || "");
    setEditRole(app.role || "");
    setEditPlatform(app.platform || "Direct");
    setEditJobUrl(app.job_url || "");
    setEditSalary(app.salary_range || "");
    setEditStatus(app.status);
    setEditResumeId(app.resume_id || "");
    setEditAppliedDate(
      app.applied_at ? new Date(app.applied_at).toISOString().slice(0, 10) : ""
    );
    setEditNotes(app.notes || "");
  };

  const handleUpdateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp || !editCompany.trim() || !editRole.trim()) return;

    setIsUpdating(true);
    try {
      const res = await authFetch(`/api/applications/${editingApp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: editCompany.trim(),
          role: editRole.trim(),
          platform: editPlatform.trim() || "Direct",
          job_url: editJobUrl.trim() || null,
          salary_range: editSalary.trim() || null,
          status: editStatus,
          resume_id: editResumeId || null,
          applied_at: editAppliedDate
            ? new Date(`${editAppliedDate}T00:00:00.000Z`).toISOString()
            : null,
          notes: editNotes.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update application.");
      }

      if (data.application) {
        setApplications((prev) =>
          prev.map((item) => (item.id === editingApp.id ? data.application : item))
        );
      }
      setEditingApp(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not update application.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Remove this application from your tracker?")) return;
    const authHeaders = await getAuthHeaders();
    const res = await fetch(`/api/applications/${id}`, {
      method: "DELETE",
      headers: authHeaders,
    });

    if (res.ok) {
      setApplications((prev) => prev.filter((item) => item.id !== id));
    } else {
      alert("Failed to delete application.");
    }
  };

  const handleAddApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newRole.trim()) return;

    setIsSubmitting(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          company: newCompany,
          role: newRole,
          platform: newPlatform,
          job_url: newJobUrl || null,
          salary_range: newSalary || null,
          status: newStatus,
          resume_id: newResumeId || null,
          notes: newNotes || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add application.");
      }

      const added = data.application as ApplicationWithResume;
      setApplications((prev) => {
        const filtered = prev.filter((a) => a.id !== added.id);
        return [added, ...filtered];
      });

      setNewCompany("");
      setNewRole("");
      setNewJobUrl("");
      setNewSalary("");
      setNewNotes("");
      setNewResumeId("");
      setShowAddForm(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not add application.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadLinkedPdf = async (resumeId: string) => {
    setExportingResumeId(resumeId);
    try {
      const { data, error } = await supabase
        .from("resumes")
        .select("*")
        .eq("resume_id", resumeId)
        .single();

      if (error || !data) {
        throw new Error("Could not load linked resume.");
      }

      const rec = data as ResumeRecord;
      await downloadResumePdf({
        title: rec.title || "Resume",
        personalDetails: {
          ...EMPTY_PERSONAL_DETAILS,
          ...(rec.personal_details || {}),
        },
        experiences: Array.isArray(rec.experiences) ? rec.experiences : [],
        projects: Array.isArray(rec.projects) ? rec.projects : [],
        educations: Array.isArray(rec.educations) ? rec.educations : [],
        skills: rec.skills || "",
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : "PDF export failed.");
    } finally {
      setExportingResumeId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-slate-500">Loading Application Tracker...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 md:p-8 dark:bg-slate-950">
      <div className="max-w-[1440px] mx-auto space-y-5 sm:space-y-6">
        <AppNavbar />

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2.5">
              <Briefcase className="h-6 w-6 sm:h-7 sm:w-7 text-blue-600 shrink-0" />
              Application Tracker
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1">
              Automatically populated whenever you optimize a resume or apply via the
              copilot.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 w-full md:w-auto">
            <Button
              variant="outline"
              onClick={() => setShowSheetsPanel((prev) => !prev)}
              className="w-full sm:w-auto gap-1.5"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Google Sheets Sync
              {sheetsConnected && (
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              )}
            </Button>
            <Link href="/optimize" className="w-full sm:w-auto">
              <Button variant="outline" className="w-full sm:w-auto gap-1.5">
                <Sparkles className="h-4 w-4 text-blue-600" />
                Optimize for New Job
              </Button>
            </Link>
            <Button
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
              onClick={() => setShowAddForm((prev) => !prev)}
            >
              {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showAddForm ? "Close Form" : "Add Application"}
            </Button>
          </div>
        </div>

        {/* Google Sheets 2-Way Sync Panel */}
        {showSheetsPanel && (
          <SheetsSyncPanel
            onSynced={(apps) => setApplications(apps as ApplicationWithResume[])}
            onStatusChange={setSheetsConnected}
          />
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Card size="sm">
            <CardContent className="pt-1">
              <div className="text-xs text-slate-500">Total Tracked</div>
              <div className="text-2xl font-bold mt-0.5">{stats.total}</div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="pt-1">
              <div className="text-xs text-slate-500">Applied</div>
              <div className="text-2xl font-bold text-blue-600 mt-0.5">
                {stats.applied}
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="pt-1">
              <div className="text-xs text-slate-500">Interviews</div>
              <div className="text-2xl font-bold text-violet-600 mt-0.5">
                {stats.interview}
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="pt-1">
              <div className="text-xs text-slate-500">Offers</div>
              <div className="text-2xl font-bold text-emerald-600 mt-0.5">
                {stats.offer}
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="pt-1">
              <div className="text-xs text-slate-500">Rejected</div>
              <div className="text-2xl font-bold text-red-600 mt-0.5">
                {stats.rejected}
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="pt-1">
              <div className="text-xs text-slate-500">Avg ATS Score</div>
              <div className="text-2xl font-bold mt-0.5">
                {stats.avgAts !== null ? `${stats.avgAts}%` : "—"}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Add Application Form */}
        {showAddForm && (
          <Card>
            <CardHeader className="border-b">
              <CardTitle>Add Job Application Manually</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={handleAddApplication}
                className="grid grid-cols-1 md:grid-cols-3 gap-4"
              >
                <div className="space-y-1.5">
                  <Label>Company *</Label>
                  <Input
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="Acme Corp"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Role *</Label>
                  <Input
                    required
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    placeholder="Full Stack Developer"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Platform</Label>
                  <select
                    value={newPlatform}
                    onChange={(e) => setNewPlatform(e.target.value)}
                    className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="OnlineJobs.ph">OnlineJobs.ph</option>
                    <option value="JobStreet">JobStreet</option>
                    <option value="Indeed">Indeed</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="RemoteOK">RemoteOK</option>
                    <option value="Direct">Direct / Email</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Job URL</Label>
                  <Input
                    type="url"
                    value={newJobUrl}
                    onChange={(e) => setNewJobUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Salary Range</Label>
                  <Input
                    value={newSalary}
                    onChange={(e) => setNewSalary(e.target.value)}
                    placeholder="$1,500/mo or PHP 70k"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <select
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as ApplicationStatus)
                    }
                    className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    {(Object.keys(STATUS_META) as ApplicationStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Linked Resume</Label>
                  <select
                    value={newResumeId}
                    onChange={(e) => setNewResumeId(e.target.value)}
                    className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="">None</option>
                    {resumes.map((r) => (
                      <option key={r.resume_id} value={r.resume_id}>
                        {r.title || "Untitled Resume"}
                        {typeof r.ats_score === "number"
                          ? ` (ATS ${r.ats_score}%)`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 md:col-span-3">
                  <Label>Notes</Label>
                  <Textarea
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Recruiter name, interview date, follow-up reminder..."
                    className="min-h-16"
                  />
                </div>
                <div className="md:col-span-3 flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowAddForm(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving..." : "Save to Tracker"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Filters & View Switcher */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, role, notes..."
                className="pl-8"
              />
            </div>

            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="h-8 w-full sm:w-auto rounded-lg border border-input bg-background px-2.5 text-sm"
            >
              <option value="all">All Platforms</option>
              {platforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            {viewMode === "table" && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 w-full sm:w-auto rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                <option value="all">All Statuses</option>
                {(Object.keys(STATUS_META) as ApplicationStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg w-full sm:w-auto">
            <Button
              size="xs"
              variant={viewMode === "kanban" ? "secondary" : "ghost"}
              onClick={() => setViewMode("kanban")}
              className={cn(viewMode === "kanban" && "bg-white dark:bg-slate-900 shadow-xs")}
            >
              <Kanban className="mr-1 h-3.5 w-3.5" />
              Kanban
            </Button>
            <Button
              size="xs"
              variant={viewMode === "table" ? "secondary" : "ghost"}
              onClick={() => setViewMode("table")}
              className={cn(viewMode === "table" && "bg-white dark:bg-slate-900 shadow-xs")}
            >
              <Table2 className="mr-1 h-3.5 w-3.5" />
              Table
            </Button>
          </div>
        </div>

        {/* Empty State */}
        {applications.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-16 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center dark:bg-blue-950">
                <Briefcase className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold">No applications tracked yet</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Optimize your resume for a job and ResuMake will automatically add it
                here, or add your first application manually.
              </p>
              <div className="flex justify-center gap-2 pt-2">
                <Link href="/optimize">
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                    Optimize for a Job
                  </Button>
                </Link>
                <Button variant="outline" onClick={() => setShowAddForm(true)}>
                  + Add Manually
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : viewMode === "kanban" ? (
          /* KANBAN BOARD */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
            {KANBAN_COLUMNS.map((colStatus) => {
              const colItems = filteredApps.filter((app) =>
                colStatus === "rejected"
                  ? app.status === "rejected" || app.status === "ghosted"
                  : app.status === colStatus
              );

              return (
                <div
                  key={colStatus}
                  className={cn(
                    "rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 border-t-4 p-3 space-y-3 min-h-[320px]",
                    STATUS_META[colStatus].columnAccent
                  )}
                >
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                      {colStatus === "rejected"
                        ? "Rejected / Ghosted"
                        : STATUS_META[colStatus].label}
                    </h2>
                    <span className="rounded-full bg-white dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {colItems.length}
                    </span>
                  </div>

                  <div className="space-y-2.5 max-h-[60vh] overflow-y-auto overscroll-contain pr-1">
                    {colItems.map((app) => (
                      <Card key={app.id} size="sm" className="gap-2">
                        <CardContent className="space-y-2 pt-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-slate-900 dark:text-white leading-snug line-clamp-2">
                                {app.role}
                              </div>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {app.company}
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditModal(app)}
                                className="text-slate-400 hover:text-blue-600 p-0.5"
                                title="Edit Application"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(app.id)}
                                className="text-slate-300 hover:text-red-500 p-0.5"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-slate-600 dark:text-slate-300 font-medium">
                              {app.platform || "Direct"}
                            </span>
                            {typeof app.ats_score === "number" && (
                              <span className="rounded bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                                ATS {app.ats_score}%
                              </span>
                            )}
                            {app.salary_range && (
                              <span className="rounded bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-blue-700 dark:text-blue-300 truncate max-w-[140px]">
                                {app.salary_range}
                              </span>
                            )}
                          </div>

                          {/* Status Selector */}
                          <select
                            value={app.status}
                            onChange={(e) =>
                              handleStatusChange(
                                app.id,
                                e.target.value as ApplicationStatus
                              )
                            }
                            className="w-full h-7 rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {(Object.keys(STATUS_META) as ApplicationStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  Status: {STATUS_META[st].label}
                                </option>
                              )
                            )}
                          </select>

                          {/* Notes */}
                          {editingNotesId === app.id ? (
                            <div className="space-y-1.5">
                              <Textarea
                                value={notesDraft}
                                onChange={(e) => setNotesDraft(e.target.value)}
                                className="min-h-14 text-xs"
                                placeholder="Add follow-up notes..."
                              />
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => setEditingNotesId(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  size="xs"
                                  onClick={() => handleSaveNotes(app.id)}
                                >
                                  Save
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNotesId(app.id);
                                setNotesDraft(app.notes || "");
                              }}
                              className="w-full text-left text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 line-clamp-2"
                            >
                              {app.notes ? `Note: ${app.notes}` : "+ Add note"}
                            </button>
                          )}

                          {/* Footer Actions */}
                          <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
                            <span>
                              {app.applied_at
                                ? `Applied ${formatDate(app.applied_at)}`
                                : `Saved ${formatDate(app.created_at)}`}
                            </span>
                            <div className="flex items-center gap-1">
                              {app.resume_id && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadLinkedPdf(app.resume_id!)
                                    }
                                    disabled={exportingResumeId === app.resume_id}
                                    className="p-1 text-slate-500 hover:text-blue-600"
                                    title="Download Tailored ATS PDF"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                  <Link
                                    href={`/builder/${app.resume_id}`}
                                    className="p-1 text-slate-500 hover:text-blue-600"
                                    title="Open Tailored Resume"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                  </Link>
                                </>
                              )}
                              {app.job_url && (
                                <a
                                  href={app.job_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 text-slate-500 hover:text-blue-600"
                                  title="Open Job Posting"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TABLE VIEW */
          <Card className="py-0 overflow-hidden">
            <CardContent className="p-0 max-h-[60vh] overflow-y-auto overflow-x-auto overscroll-contain">
              <table className="w-full min-w-[720px] text-sm text-left">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b text-xs uppercase text-slate-500 shadow-[0_1px_0_0_rgba(226,232,240,1)] dark:shadow-[0_1px_0_0_rgba(30,41,59,1)]">
                  <tr>
                    <th className="py-3 px-4">Role & Company</th>
                    <th className="py-3 px-3">Platform</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">ATS</th>
                    <th className="py-3 px-3">Applied</th>
                    <th className="py-3 px-3">Resume</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredApps.map((app) => (
                    <tr
                      key={app.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {app.role}
                        </div>
                        <div className="text-xs text-slate-500">
                          {app.company}
                          {app.salary_range ? ` · ${app.salary_range}` : ""}
                        </div>
                        {app.notes && (
                          <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                            {app.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                        {app.platform}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={app.status}
                          onChange={(e) =>
                            handleStatusChange(
                              app.id,
                              e.target.value as ApplicationStatus
                            )
                          }
                          className={cn(
                            "h-7 rounded-md border px-2 text-xs font-medium",
                            STATUS_META[app.status].badgeClass
                          )}
                        >
                          {(Object.keys(STATUS_META) as ApplicationStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {STATUS_META[st].label}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-xs font-semibold">
                        {typeof app.ats_score === "number" ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {app.ats_score}%
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(app.applied_at || app.created_at)}
                      </td>
                      <td className="py-3 px-3">
                        {app.resume_id ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleDownloadLinkedPdf(app.resume_id!)}
                              disabled={exportingResumeId === app.resume_id}
                            >
                              <Download className="mr-1 h-3 w-3" />
                              PDF
                            </Button>
                            <Link href={`/builder/${app.resume_id}`}>
                              <Button size="xs" variant="ghost">
                                Edit
                              </Button>
                            </Link>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(app)}
                            className="p-1.5 text-slate-500 hover:text-blue-600"
                            title="Edit Application"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {app.job_url && (
                            <a
                              href={app.job_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-slate-500 hover:text-blue-600"
                              title="Open Job Posting"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(app.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Edit Application Modal */}
      {editingApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !isUpdating && setEditingApp(null)}
        >
          <Card
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <CardHeader className="flex flex-row items-center justify-between border-b">
              <CardTitle>Edit Application</CardTitle>
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={handleUpdateApplication}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                <div className="space-y-1.5">
                  <Label>Company *</Label>
                  <Input
                    required
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Role *</Label>
                  <Input
                    required
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Platform</Label>
                  <Input
                    value={editPlatform}
                    onChange={(e) => setEditPlatform(e.target.value)}
                    placeholder="OnlineJobs.ph, JobStreet, Indeed..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as ApplicationStatus)
                    }
                    className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    {(Object.keys(STATUS_META) as ApplicationStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Salary Range</Label>
                  <Input
                    value={editSalary}
                    onChange={(e) => setEditSalary(e.target.value)}
                    placeholder="$1,500/mo or PHP 70k"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Date Applied</Label>
                  <Input
                    type="date"
                    value={editAppliedDate}
                    onChange={(e) => setEditAppliedDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Job URL</Label>
                  <Input
                    type="url"
                    value={editJobUrl}
                    onChange={(e) => setEditJobUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Linked Resume</Label>
                  <select
                    value={editResumeId}
                    onChange={(e) => setEditResumeId(e.target.value)}
                    className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="">None</option>
                    {resumes.map((r) => (
                      <option key={r.resume_id} value={r.resume_id}>
                        {r.title || "Untitled Resume"}
                        {typeof r.ats_score === "number"
                          ? ` (ATS ${r.ats_score}%)`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Recruiter name, interview date, follow-up reminder..."
                    className="min-h-20"
                  />
                </div>
                <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingApp(null)}
                    disabled={isUpdating}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                    disabled={isUpdating}
                  >
                    {isUpdating ? "Saving..." : "Save Changes"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
