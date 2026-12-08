"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { getAuthHeaders, supabase } from "@/lib/supabase";
import { downloadResumePdf } from "@/lib/pdf-export";
import { ResumePreview } from "@/components/resume/ResumePreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  EMPTY_PERSONAL_DETAILS,
  type EducationItem,
  type ExperienceItem,
  type PersonalDetails,
  type ProjectItem,
} from "@/types/resume";

export default function ResumeBuilderPage() {
  const params = useParams();
  const router = useRouter();

  const resumeId = params.id as string;

  const [step, setStep] = useState(1);
  const [mobileView, setMobileView] = useState<"form" | "preview">("form");
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [title, setTitle] = useState("Untitled Resume");
  const [personalDetails, setPersonalDetails] = useState<PersonalDetails>(
    EMPTY_PERSONAL_DETAILS
  );

  const [experiences, setExperiences] = useState<ExperienceItem[]>([
    { id: "1", company: "", position: "", startDate: "", endDate: "", description: "" },
  ]);
  const [educations, setEducations] = useState<EducationItem[]>([
    { id: "1", school: "", degree: "", startDate: "", endDate: "" },
  ]);
  const [skills, setSkills] = useState("");
  const [projects, setProjects] = useState<ProjectItem[]>([
    { id: "1", name: "", technologies: "", link: "", description: "" },
  ]);

  const [isGenerating, setIsGenerating] = useState<string | null>(null);

  const addProject = () =>
    setProjects([
      ...projects,
      { id: Date.now().toString(), name: "", technologies: "", link: "", description: "" },
    ]);
  const updateProject = (id: string, field: keyof ProjectItem, value: string) => {
    setProjects((prev) =>
      prev.map((proj) => (proj.id === id ? { ...proj, [field]: value } : proj))
    );
  };
  const removeProject = (id: string) =>
    setProjects((prev) => prev.filter((proj) => proj.id !== id));

  const addExperience = () =>
    setExperiences([
      ...experiences,
      { id: Date.now().toString(), company: "", position: "", startDate: "", endDate: "", description: "" },
    ]);
  const updateExperience = (id: string, field: keyof ExperienceItem, value: string) => {
    setExperiences((prev) =>
      prev.map((exp) => (exp.id === id ? { ...exp, [field]: value } : exp))
    );
  };
  const removeExperience = (id: string) =>
    setExperiences((prev) => prev.filter((exp) => exp.id !== id));

  const addEducation = () =>
    setEducations([
      ...educations,
      { id: Date.now().toString(), school: "", degree: "", startDate: "", endDate: "" },
    ]);
  const updateEducation = (id: string, field: keyof EducationItem, value: string) => {
    setEducations((prev) =>
      prev.map((edu) => (edu.id === id ? { ...edu, [field]: value } : edu))
    );
  };
  const removeEducation = (id: string) =>
    setEducations((prev) => prev.filter((edu) => edu.id !== id));

  const enhanceDescription = async (
    id: string,
    type: "experience" | "project",
    currentText: string
  ) => {
    if (!currentText.trim()) {
      alert("Please type a few rough notes first so the AI has something to work with!");
      return;
    }

    setIsGenerating(id);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/generate-description", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ prompt: currentText, section: type }),
      });

      if (!res.ok) throw new Error("Failed to generate");

      const data = await res.json();

      if (type === "experience") {
        updateExperience(id, "description", data.text);
      } else {
        updateProject(id, "description", data.text);
      }
    } catch {
      alert("Oops! The AI encountered an error. Please try again.");
    } finally {
      setIsGenerating(null);
    }
  };

  useEffect(() => {
    const initAndFetchResume = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      if (resumeId === "new") {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("resumes")
        .select("*")
        .eq("resume_id", resumeId)
        .single();

      if (data && !error) {
        setTitle(data.title || "Untitled Resume");
        if (data.personal_details) {
          setPersonalDetails({
            ...EMPTY_PERSONAL_DETAILS,
            ...data.personal_details,
          });
        }
        if (Array.isArray(data.experiences) && data.experiences.length > 0) {
          setExperiences(data.experiences);
        }
        if (Array.isArray(data.projects) && data.projects.length > 0) {
          setProjects(data.projects);
        }
        if (Array.isArray(data.educations) && data.educations.length > 0) {
          setEducations(data.educations);
        }
        if (typeof data.skills === "string") {
          setSkills(data.skills);
        }
      }

      setLoading(false);
    };

    initAndFetchResume();
  }, [resumeId, router]);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveFeedback(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setIsSaving(false);
      router.push("/login");
      return;
    }

    const payload = {
      user_id: user.id,
      title,
      personal_details: personalDetails,
      experiences,
      projects,
      educations,
      skills,
      updated_at: new Date().toISOString(),
    };

    if (resumeId === "new") {
      const { data, error } = await supabase
        .from("resumes")
        .insert([payload])
        .select()
        .single();

      if (error) {
        console.error("Insert Error:", error);
        alert(`Failed to save: ${error.message}`);
      } else if (data) {
        setSaveFeedback("Saved!");
        router.replace(`/builder/${data.resume_id}`);
      }
    } else {
      const { error } = await supabase
        .from("resumes")
        .update(payload)
        .eq("resume_id", resumeId)
        .select();

      if (error) {
        console.error("Update Error:", error);
        alert(`Failed to update: ${error.message}`);
      } else {
        setSaveFeedback("Saved!");
        setTimeout(() => setSaveFeedback(null), 2500);
      }
    }

    setIsSaving(false);
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    try {
      await downloadResumePdf({
        title,
        personalDetails,
        experiences,
        projects,
        educations,
        skills,
      });
    } catch (error) {
      console.error("PDF Export Error:", error);
      alert("Failed to generate ATS PDF. You can still use Print as a fallback.");
    } finally {
      setIsExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <p className="text-slate-500">Loading editor...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen lg:h-screen lg:max-h-screen lg:overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col">
      <div className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-4 md:px-10 py-4 sm:py-6 flex flex-col gap-4 sm:gap-6 lg:overflow-hidden">
        {/* Top Header & Save Bar */}
        <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 sm:p-4 rounded-lg shadow-sm border dark:bg-slate-900 dark:border-slate-800 print:hidden">
          <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full sm:max-w-xs font-semibold text-base sm:text-lg border-transparent hover:border-slate-200 focus:border-blue-500"
              placeholder="Resume Title"
            />
            {saveFeedback && (
              <span className="shrink-0 text-xs font-medium text-emerald-600">
                {saveFeedback}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none"
              onClick={() => router.push("/dashboard")}
            >
              Back
            </Button>
            <Button
              size="sm"
              className="flex-1 sm:flex-none bg-blue-600 text-white hover:bg-blue-700"
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? "Saving..." : "Save"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="flex-1 sm:flex-none"
              onClick={handleDownloadPdf}
              disabled={isExporting}
            >
              <Download className="mr-1.5 h-4 w-4" />
              {isExporting ? "Exporting..." : "ATS PDF"}
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => window.print()}
              title="Print Resume"
              aria-label="Print Resume"
            >
              <Printer className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Mobile View Switcher (< lg) */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => setMobileView("form")}
            className={`rounded-md py-2 text-sm font-medium transition-colors ${
              mobileView === "form"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Edit Form (Step {step}/4)
          </button>
          <button
            type="button"
            onClick={() => setMobileView("preview")}
            className={`rounded-md py-2 text-sm font-medium transition-colors ${
              mobileView === "preview"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Live Preview
          </button>
        </div>

        {/* Split Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 lg:overflow-hidden min-h-0">
          {/* LEFT COLUMN: The Form */}
          <div
            className={`${
              mobileView === "form" ? "block" : "hidden"
            } lg:block lg:h-full lg:overflow-y-auto pb-12 lg:pb-32 lg:pr-2 custom-scrollbar print:hidden`}
          >
            <Card>
              <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
                <CardTitle>
                  {step === 1 && "Personal Details"}
                  {step === 2 && "Work Experience"}
                  {step === 3 && "Projects"}
                  {step === 4 && "Education & Skills"}
                </CardTitle>
                <div className="text-sm font-medium text-slate-500">Step {step} of 4</div>
              </CardHeader>
              <CardContent className="pt-6">
                {/* STEP 1: Personal Details */}
                {step === 1 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Full Name</Label>
                      <Input
                        value={personalDetails.fullName}
                        onChange={(e) =>
                          setPersonalDetails({ ...personalDetails, fullName: e.target.value })
                        }
                        placeholder="Enter your full name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Email Address</Label>
                      <Input
                        value={personalDetails.email}
                        onChange={(e) =>
                          setPersonalDetails({ ...personalDetails, email: e.target.value })
                        }
                        placeholder="email@example.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Phone Number</Label>
                      <Input
                        value={personalDetails.phone}
                        onChange={(e) =>
                          setPersonalDetails({ ...personalDetails, phone: e.target.value })
                        }
                        placeholder="+63 912 345 6789"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Location</Label>
                      <Input
                        value={personalDetails.location}
                        onChange={(e) =>
                          setPersonalDetails({ ...personalDetails, location: e.target.value })
                        }
                        placeholder="Manila, Philippines"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label>Portfolio / LinkedIn / GitHub Link</Label>
                      <Input
                        type="text"
                        placeholder="github.com/username"
                        value={personalDetails.profileLink || ""}
                        onChange={(e) =>
                          setPersonalDetails({
                            ...personalDetails,
                            profileLink: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                )}

                {/* STEP 2: Work Experience */}
                {step === 2 && (
                  <div className="space-y-6">
                    {experiences.map((exp) => (
                      <div
                        key={exp.id}
                        className="p-4 border rounded-md relative bg-white dark:bg-slate-950 print:break-inside-avoid"
                      >
                        {experiences.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute top-2 right-2 text-red-500"
                            onClick={() => removeExperience(exp.id)}
                          >
                            Remove
                          </Button>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                          <div className="space-y-2">
                            <Label>Company</Label>
                            <Input
                              value={exp.company}
                              onChange={(e) =>
                                updateExperience(exp.id, "company", e.target.value)
                              }
                              placeholder="Google"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Position</Label>
                            <Input
                              value={exp.position}
                              onChange={(e) =>
                                updateExperience(exp.id, "position", e.target.value)
                              }
                              placeholder="Software Engineer"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Start Date</Label>
                            <Input
                              value={exp.startDate}
                              onChange={(e) =>
                                updateExperience(exp.id, "startDate", e.target.value)
                              }
                              placeholder="Jan 2023"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>End Date</Label>
                            <Input
                              value={exp.endDate}
                              onChange={(e) =>
                                updateExperience(exp.id, "endDate", e.target.value)
                              }
                              placeholder="Present"
                            />
                          </div>

                          <div className="md:col-span-2 space-y-2">
                            <div className="flex justify-between items-center">
                              <Label>Description (one bullet per line)</Label>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  enhanceDescription(exp.id, "experience", exp.description)
                                }
                                disabled={isGenerating === exp.id}
                                className="h-7 text-blue-600 border-blue-200 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/20 dark:border-blue-800"
                              >
                                {isGenerating === exp.id
                                  ? "Generating..."
                                  : "Enhance with AI"}
                              </Button>
                            </div>
                            <Textarea
                              value={exp.description}
                              onChange={(e) =>
                                updateExperience(exp.id, "description", e.target.value)
                              }
                              placeholder="Describe your responsibilities and achievements..."
                              className="h-32"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      className="w-full border-dashed"
                      onClick={addExperience}
                    >
                      + Add Another Job
                    </Button>
                  </div>
                )}

                {/* STEP 3: Projects */}
                {step === 3 && (
                  <div className="space-y-6">
                    {projects.map((proj) => (
                      <div
                        key={proj.id}
                        className="p-4 border rounded-md relative bg-white dark:bg-slate-950 print:break-inside-avoid"
                      >
                        {projects.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute top-2 right-2 text-red-500"
                            onClick={() => removeProject(proj.id)}
                          >
                            Remove
                          </Button>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                          <div className="space-y-2">
                            <Label>Project Name</Label>
                            <Input
                              value={proj.name}
                              onChange={(e) =>
                                updateProject(proj.id, "name", e.target.value)
                              }
                              placeholder="Enter project name"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Technologies Used</Label>
                            <Input
                              value={proj.technologies}
                              onChange={(e) =>
                                updateProject(proj.id, "technologies", e.target.value)
                              }
                              placeholder="React, Next.js, Supabase, Tailwind"
                            />
                          </div>
                          <div className="space-y-2 md:col-span-2">
                            <Label>Project Link (Optional)</Label>
                            <Input
                              value={proj.link}
                              onChange={(e) =>
                                updateProject(proj.id, "link", e.target.value)
                              }
                              placeholder="https://github.com/yourusername/project"
                            />
                          </div>

                          <div className="md:col-span-2 space-y-2">
                            <div className="flex justify-between items-center">
                              <Label>Description (one bullet per line)</Label>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  enhanceDescription(proj.id, "project", proj.description)
                                }
                                disabled={isGenerating === proj.id}
                                className="h-7 text-blue-600 border-blue-200 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/20 dark:border-blue-800"
                              >
                                {isGenerating === proj.id
                                  ? "Generating..."
                                  : "Enhance with AI"}
                              </Button>
                            </div>
                            <Textarea
                              value={proj.description}
                              onChange={(e) =>
                                updateProject(proj.id, "description", e.target.value)
                              }
                              placeholder="Developed a full-stack web application that..."
                              className="h-32"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      className="w-full border-dashed"
                      onClick={addProject}
                    >
                      + Add Another Project
                    </Button>
                  </div>
                )}

                {/* STEP 4: Education & Skills */}
                {step === 4 && (
                  <div className="space-y-8">
                    <div className="space-y-4">
                      <h3 className="font-semibold text-lg border-b pb-2">Education</h3>
                      {educations.map((edu) => (
                        <div
                          key={edu.id}
                          className="p-4 border rounded-md relative bg-white dark:bg-slate-950 print:break-inside-avoid"
                        >
                          {educations.length > 1 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="absolute top-2 right-2 text-red-500"
                              onClick={() => removeEducation(edu.id)}
                            >
                              Remove
                            </Button>
                          )}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                            <div className="space-y-2">
                              <Label>School</Label>
                              <Input
                                value={edu.school}
                                onChange={(e) =>
                                  updateEducation(edu.id, "school", e.target.value)
                                }
                                placeholder="University Name"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Degree</Label>
                              <Input
                                value={edu.degree}
                                onChange={(e) =>
                                  updateEducation(edu.id, "degree", e.target.value)
                                }
                                placeholder="B.S. Computer Science"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Start Date</Label>
                              <Input
                                value={edu.startDate}
                                onChange={(e) =>
                                  updateEducation(edu.id, "startDate", e.target.value)
                                }
                                placeholder="Aug 2019"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>End Date</Label>
                              <Input
                                value={edu.endDate}
                                onChange={(e) =>
                                  updateEducation(edu.id, "endDate", e.target.value)
                                }
                                placeholder="May 2023"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        className="w-full border-dashed"
                        onClick={addEducation}
                      >
                        + Add Another Degree
                      </Button>
                    </div>

                    <div className="space-y-4 pt-4">
                      <h3 className="font-semibold text-lg border-b pb-2">Skills</h3>
                      <div className="space-y-2">
                        <Label>Core Competencies</Label>
                        <Textarea
                          value={skills}
                          onChange={(e) => setSkills(e.target.value)}
                          placeholder="React, Next.js, TypeScript, Node.js (Separate with commas or group by line)"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>

              {/* Form Navigation Buttons */}
              <div className="flex justify-between border-t p-4 bg-slate-50 rounded-b-lg dark:bg-slate-900">
                <Button
                  variant="outline"
                  onClick={() => setStep(step - 1)}
                  disabled={step === 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setStep(step + 1)}
                  disabled={step === 4}
                >
                  Next Step
                </Button>
              </div>
            </Card>
          </div>

          {/* RIGHT COLUMN: Pure-Black Harvard ATS Live Preview */}
          <div
            className={`${
              mobileView === "preview" ? "flex" : "hidden"
            } lg:flex lg:h-full lg:overflow-y-auto overflow-x-auto pb-12 lg:pb-32 w-full justify-center items-start print:pb-0 print:block print:overflow-visible custom-scrollbar`}
          >
            <ResumePreview
              personalDetails={personalDetails}
              experiences={experiences}
              projects={projects}
              educations={educations}
              skills={skills}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
