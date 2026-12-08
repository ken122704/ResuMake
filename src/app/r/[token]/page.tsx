"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { downloadResumePdf } from "@/lib/pdf-export";
import { ResumePreview } from "@/components/resume/ResumePreview";
import { Button } from "@/components/ui/button";
import {
  EMPTY_PERSONAL_DETAILS,
  type ResumeContent,
  type ResumeRecord,
} from "@/types/resume";

function toResumeContent(row: Partial<ResumeRecord>): ResumeContent {
  return {
    title: row.title || "Resume",
    personalDetails: {
      ...EMPTY_PERSONAL_DETAILS,
      ...(row.personal_details || {}),
    },
    experiences: Array.isArray(row.experiences) ? row.experiences : [],
    projects: Array.isArray(row.projects) ? row.projects : [],
    educations: Array.isArray(row.educations) ? row.educations : [],
    skills: row.skills || "",
  };
}

export default function SharedResumePage() {
  const params = useParams();
  const token = params.token as string;

  const [resume, setResume] = useState<ResumeContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const loadSharedResume = async () => {
      // 1. Try public SECURITY DEFINER RPC (works for anonymous recruiters)
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        "get_shared_resume",
        { p_token: token }
      );

      if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
        setResume(toResumeContent(rpcData[0] as Partial<ResumeRecord>));
        setLoading(false);
        return;
      }

      // 2. Fallback for logged-in resume owner before 002_public_share.sql is run
      const { data: directData } = await supabase
        .from("resumes")
        .select("resume_id,title,personal_details,experiences,projects,educations,skills")
        .eq("share_token", token)
        .maybeSingle();

      if (directData) {
        setResume(toResumeContent(directData as Partial<ResumeRecord>));
      } else {
        setNotFound(true);
      }
      setLoading(false);
    };

    if (token) {
      loadSharedResume();
    }
  }, [token]);

  const handleDownload = async () => {
    if (!resume) return;
    setIsExporting(true);
    try {
      await downloadResumePdf(resume);
    } finally {
      setIsExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="text-slate-600">Loading resume...</p>
      </div>
    );
  }

  if (notFound || !resume) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 p-6 text-center">
        <h1 className="text-xl font-bold text-slate-900">Resume Link Unavailable</h1>
        <p className="text-slate-600 mt-2 max-w-md text-sm">
          This shared resume link may have been deleted or public sharing has not been
          enabled in Supabase yet.
        </p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 py-4 sm:py-8 px-3 sm:px-4 print:bg-white print:p-0">
      <div className="max-w-[210mm] mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="text-sm font-medium text-slate-600 truncate">
          {resume.personalDetails.fullName || resume.title}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={handleDownload} disabled={isExporting}>
            <Download className="mr-1.5 h-4 w-4" />
            {isExporting ? "Exporting..." : "Download ATS PDF"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      <div className="flex justify-center">
        <ResumePreview
          personalDetails={resume.personalDetails}
          experiences={resume.experiences}
          projects={resume.projects}
          educations={resume.educations}
          skills={resume.skills}
        />
      </div>
    </main>
  );
}
