"use client";

import { useEffect, useRef, useState } from "react";
import { supabase, getAuthHeaders } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileUp, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import { AppNavbar } from "@/components/AppNavbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ResumeRecord } from "@/types/resume";

export default function DashboardPage() {
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | undefined>("");
  const [isUploadingMaster, setIsUploadingMaster] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  const fetchResumes = async () => {
    const { data, error } = await supabase
      .from("resumes")
      .select("*")
      .order("is_master", { ascending: false })
      .order("created_at", { ascending: false });

    if (!error && data) {
      setResumes(data as ResumeRecord[]);
    }
  };

  useEffect(() => {
    let active = true;

    const finishLogin = async (email: string | undefined) => {
      if (!active) return;
      if (
        typeof window !== "undefined" &&
        window.location.hash.includes("access_token")
      ) {
        window.history.replaceState(null, "", window.location.pathname);
      }
      setUserEmail(email);
      await fetchResumes();
      if (active) setLoading(false);
    };

    const hasOAuthCallbackInUrl =
      typeof window !== "undefined" &&
      (window.location.hash.includes("access_token") ||
        window.location.search.includes("code="));

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === "SIGNED_OUT") {
          router.push("/login");
          return;
        }
        if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
          await finishLogin(session.user.email);
        }
      }
    );

    const processLoginAndFetchData = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session) {
        await finishLogin(session.user.email);
        return;
      }

      // If an OAuth token/code is in the URL, wait briefly for Supabase to finish exchanging it
      if (hasOAuthCallbackInUrl) {
        setTimeout(async () => {
          const {
            data: { session: delayedSession },
          } = await supabase.auth.getSession();
          if (delayedSession) {
            await finishLogin(delayedSession.user.email);
          } else if (active) {
            router.push("/login");
          }
        }, 1500);
        return;
      }

      router.push("/login");
    };

    processLoginAndFetchData();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [router]);

  const handleDelete = async (resumeId: string, e: React.MouseEvent) => {
    e.preventDefault();

    const confirmDelete = window.confirm(
      "Are you sure you want to delete this resume? This action cannot be undone."
    );
    if (!confirmDelete) return;

    const { error } = await supabase
      .from("resumes")
      .delete()
      .eq("resume_id", resumeId);

    if (error) {
      console.error("Error deleting resume:", error);
      alert("Failed to delete resume.");
    } else {
      setResumes((prev) => prev.filter((resume) => resume.resume_id !== resumeId));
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

    const { error } = await supabase
      .from("resumes")
      .update({ is_master: true })
      .eq("resume_id", resumeId);

    if (error) {
      alert("Failed to set master resume.");
      return;
    }

    setResumes((prev) =>
      prev
        .map((r) => ({ ...r, is_master: r.resume_id === resumeId }))
        .sort((a, b) => Number(Boolean(b.is_master)) - Number(Boolean(a.is_master)))
    );
  };

  const handleMasterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingMaster(true);
    try {
      const authHeaders = await getAuthHeaders();
      const formData = new FormData();
      formData.append("file", file);
      formData.append("saveAsMaster", "true");

      const res = await fetch("/api/parse-resume", {
        method: "POST",
        headers: authHeaders,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to parse uploaded resume.");
      }

      await fetchResumes();
      if (data.savedRecord?.resume_id) {
        router.push(`/builder/${data.savedRecord.resume_id}`);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setIsUploadingMaster(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-lg font-medium text-slate-500">Loading your workspace...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 md:p-8 dark:bg-slate-950">
      <div className="w-full max-w-[1440px] mx-auto space-y-6 sm:space-y-8">
        <AppNavbar />

        {/* Page Title & Quick Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              My Workspace
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1 truncate">
              Welcome back, {userEmail}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 w-full md:w-auto">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={handleMasterUpload}
            />
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingMaster}
              className="w-full sm:w-auto gap-1.5"
            >
              <FileUp className="h-4 w-4" />
              {isUploadingMaster ? "Parsing Resume..." : "Upload Master Resume"}
            </Button>
            <Link href="/optimize" className="w-full sm:w-auto">
              <Button className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                <Sparkles className="h-4 w-4" />
                Optimize for a Job
              </Button>
            </Link>
          </div>
        </div>

        {resumes.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Create Blank Resume Card */}
            <Link href="/builder/new">
              <Card className="flex min-h-[180px] sm:min-h-[220px] h-full cursor-pointer flex-col items-center justify-center border-dashed border-2 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-slate-900 transition-colors">
                <CardContent className="flex flex-col items-center justify-center space-y-2 pt-6">
                  <div className="rounded-full bg-blue-100 p-3 dark:bg-blue-900">
                    <Plus className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                  </div>
                  <span className="font-semibold text-slate-900 dark:text-slate-50">
                    Create New Resume
                  </span>
                </CardContent>
              </Card>
            </Link>

            {resumes.map((resume) => (
              <Card
                key={resume.resume_id}
                className="flex min-h-[200px] sm:min-h-[220px] flex-col justify-between group"
              >
                <CardHeader className="space-y-2 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {resume.is_master && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          <Star className="h-3 w-3 fill-current" />
                          Master
                        </span>
                      )}
                      {typeof resume.ats_score === "number" && (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          ATS {resume.ats_score}%
                        </span>
                      )}
                      {resume.parent_resume_id && !resume.is_master && (
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                          Tailored
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {!resume.is_master && (
                        <button
                          type="button"
                          onClick={() => handleSetMaster(resume.resume_id)}
                          className="text-slate-300 hover:text-amber-500 transition-colors p-1"
                          title="Set as Master Resume"
                        >
                          <Star className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleDelete(resume.resume_id, e)}
                        className="text-slate-300 hover:text-red-500 transition-colors p-1"
                        title="Delete Resume"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <CardTitle className="text-lg line-clamp-2">
                      {resume.title || "Untitled Resume"}
                    </CardTitle>
                    {resume.target_company && (
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        Target: {resume.target_role || "Role"} @ {resume.target_company}
                      </p>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="flex gap-2">
                  <Link href={`/builder/${resume.resume_id}`} className="flex-1">
                    <Button variant="secondary" className="w-full">
                      Edit
                    </Button>
                  </Link>
                  <Link href={`/optimize?resumeId=${resume.resume_id}`}>
                    <Button variant="outline" title="Tailor this resume for a job">
                      <Sparkles className="h-4 w-4 text-blue-600" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-white shadow-sm border border-slate-200 rounded-xl dark:bg-slate-900 dark:border-slate-800 px-4">
            <div className="bg-blue-50 text-blue-600 p-5 rounded-full mb-5 dark:bg-blue-900/30 dark:text-blue-400">
              <Sparkles className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              Your workspace is empty
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mb-8 max-w-md">
              Upload your existing PDF/DOCX resume to auto-optimize it against a job
              description, or start fresh with our pure-black Harvard ATS builder.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/optimize">
                <Button
                  size="lg"
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 font-semibold gap-2"
                >
                  <Sparkles className="h-4 w-4" />
                  Upload & Optimize Resume
                </Button>
              </Link>
              <Button
                variant="outline"
                size="lg"
                onClick={() => router.push("/builder/new")}
              >
                + Create From Scratch
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
