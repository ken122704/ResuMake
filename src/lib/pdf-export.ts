"use client";

import type { DocumentProps } from "@react-pdf/renderer";
import React from "react";
import type { ResumeContent } from "@/types/resume";

function buildSafeFilename(resume: ResumeContent): string {
  const base =
    resume.personalDetails.fullName?.trim() ||
    resume.title?.trim() ||
    "ResuMake_Resume";

  const sanitized = base
    .replace(/[^a-zA-Z0-9\s_-]/g, "")
    .trim()
    .replace(/\s+/g, "_");

  return `${sanitized || "Resume"}_ATS.pdf`;
}

/**
 * Generates a vector, text-selectable, ATS-readable Harvard PDF Blob using @react-pdf/renderer.
 */
export async function generateResumePdfBlob(resume: ResumeContent): Promise<Blob> {
  const [{ pdf }, { ResumePdfDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/resume/ResumePdfDocument"),
  ]);

  const element = React.createElement(
    ResumePdfDocument,
    { resume }
  ) as unknown as React.ReactElement<DocumentProps>;
  return pdf(element).toBlob();
}

/**
 * Generates and downloads a pure-black Harvard ATS PDF directly in the browser.
 */
export async function downloadResumePdf(resume: ResumeContent): Promise<void> {
  const blob = await generateResumePdfBlob(resume);
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = buildSafeFilename(resume);
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
