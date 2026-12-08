import React from "react";
import { cn } from "@/lib/utils";
import {
  type EducationItem,
  type ExperienceItem,
  type PersonalDetails,
  type ProjectItem,
  formatDisplayUrl,
  normalizeHref,
  parseBulletLines,
} from "@/types/resume";

export interface ResumePreviewProps {
  personalDetails: PersonalDetails;
  experiences: ExperienceItem[];
  projects: ProjectItem[];
  educations: EducationItem[];
  skills: string;
  id?: string;
  className?: string;
}

export function ResumePreview({
  personalDetails,
  experiences,
  projects,
  educations,
  skills,
  id = "resume-preview",
  className,
}: ResumePreviewProps) {
  const contactItems: Array<{ key: string; content: React.ReactNode }> = [];

  if (personalDetails.email?.trim()) {
    contactItems.push({
      key: "email",
      content: <span>{personalDetails.email.trim()}</span>,
    });
  }
  if (personalDetails.phone?.trim()) {
    contactItems.push({
      key: "phone",
      content: <span>{personalDetails.phone.trim()}</span>,
    });
  }
  if (personalDetails.location?.trim()) {
    contactItems.push({
      key: "location",
      content: <span>{personalDetails.location.trim()}</span>,
    });
  }
  if (personalDetails.profileLink?.trim()) {
    contactItems.push({
      key: "profileLink",
      content: (
        <a
          href={normalizeHref(personalDetails.profileLink)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-black hover:underline"
        >
          {formatDisplayUrl(personalDetails.profileLink)}
        </a>
      ),
    });
  }

  const hasExperience = experiences.some(
    (exp) => exp.company.trim() || exp.position.trim() || exp.description.trim()
  );
  const hasProjects = projects.some(
    (proj) => proj.name.trim() || proj.technologies.trim() || proj.description.trim()
  );
  const hasEducation = educations.some(
    (edu) => edu.school.trim() || edu.degree.trim()
  );
  const hasSkills = Boolean(skills?.trim());

  return (
    <div
      id={id}
      className={cn(
        "relative w-full max-w-[210mm] min-h-0 sm:min-h-[297mm] overflow-visible break-words",
        "bg-white text-black px-4 py-6 sm:px-[14mm] sm:py-[12mm] shadow-lg ring-1 ring-slate-200",
        "font-['Times_New_Roman',Times,Georgia,serif] text-[10pt] sm:text-[10.5pt] leading-[1.35]",
        "print:h-[297mm] print:max-h-[297mm] print:min-h-[297mm] print:px-[14mm] print:py-[12mm] print:text-[10.5pt] print:overflow-hidden print:shadow-none print:ring-0 print:m-0 print:break-inside-avoid exact-print",
        className
      )}
      style={{ color: "#000000" }}
    >
      {/* Harvard Header: Pure Black Only */}
      <header className="text-center mb-4">
        <h1 className="text-[18pt] font-bold tracking-tight leading-tight text-black">
          {personalDetails.fullName?.trim() || "Your Name"}
        </h1>

        {contactItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 mt-1 text-[10pt] text-black">
            {contactItems.map((item, idx) => (
              <React.Fragment key={item.key}>
                {idx > 0 && <span aria-hidden="true">|</span>}
                {item.content}
              </React.Fragment>
            ))}
          </div>
        )}
      </header>

      {/* Single-Column ATS Body */}
      <div className="text-left space-y-3.5 text-black">
        {/* Experience */}
        {hasExperience && (
          <section>
            <h2 className="text-[10.5pt] font-bold uppercase tracking-[0.04em] text-black border-b border-black pb-0.5 mb-1.5">
              Experience
            </h2>
            <div className="space-y-2.5">
              {experiences
                .filter(
                  (exp) =>
                    exp.company.trim() || exp.position.trim() || exp.description.trim()
                )
                .map((exp) => {
                  const bullets = parseBulletLines(exp.description);
                  const dateRange = [exp.startDate.trim(), exp.endDate.trim()]
                    .filter(Boolean)
                    .join(" – ");

                  return (
                    <div key={exp.id}>
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-baseline gap-0.5 sm:gap-4 font-bold text-black">
                        <span>{exp.position}</span>
                        {dateRange && (
                          <span className="shrink-0 font-normal text-[10pt] text-black">
                            {dateRange}
                          </span>
                        )}
                      </div>
                      {exp.company.trim() && (
                        <div className="italic text-black">{exp.company}</div>
                      )}
                      {bullets.length > 0 && (
                        <ul className="list-disc pl-5 mt-1 space-y-0.5 text-[10pt] leading-[1.3] text-black marker:text-black">
                          {bullets.map((bullet, idx) => (
                            <li key={idx}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Projects */}
        {hasProjects && (
          <section>
            <h2 className="text-[10.5pt] font-bold uppercase tracking-[0.04em] text-black border-b border-black pb-0.5 mb-1.5">
              Projects
            </h2>
            <div className="space-y-2.5">
              {projects
                .filter(
                  (proj) =>
                    proj.name.trim() ||
                    proj.technologies.trim() ||
                    proj.description.trim()
                )
                .map((proj) => {
                  const bullets = parseBulletLines(proj.description);

                  return (
                    <div key={proj.id}>
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-baseline gap-0.5 sm:gap-4 text-black">
                        <div>
                          <span className="font-bold text-black">{proj.name}</span>
                          {proj.technologies.trim() && (
                            <span className="italic text-[10pt] text-black">
                              {proj.name.trim() ? " | " : ""}
                              {proj.technologies}
                            </span>
                          )}
                        </div>
                        {proj.link.trim() && (
                          <a
                            href={normalizeHref(proj.link)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-[9.5pt] font-normal text-black hover:underline break-all sm:break-normal"
                          >
                            {formatDisplayUrl(proj.link)}
                          </a>
                        )}
                      </div>
                      {bullets.length > 0 && (
                        <ul className="list-disc pl-5 mt-1 space-y-0.5 text-[10pt] leading-[1.3] text-black marker:text-black">
                          {bullets.map((bullet, idx) => (
                            <li key={idx}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Education */}
        {hasEducation && (
          <section>
            <h2 className="text-[10.5pt] font-bold uppercase tracking-[0.04em] text-black border-b border-black pb-0.5 mb-1.5">
              Education
            </h2>
            <div className="space-y-1.5">
              {educations
                .filter((edu) => edu.school.trim() || edu.degree.trim())
                .map((edu) => {
                  const dateRange = [edu.startDate.trim(), edu.endDate.trim()]
                    .filter(Boolean)
                    .join(" – ");

                  return (
                    <div key={edu.id}>
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-baseline gap-0.5 sm:gap-4 font-bold text-black">
                        <span>{edu.school}</span>
                        {dateRange && (
                          <span className="shrink-0 font-normal text-[10pt] text-black">
                            {dateRange}
                          </span>
                        )}
                      </div>
                      {edu.degree.trim() && (
                        <div className="italic text-black">{edu.degree}</div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Skills */}
        {hasSkills && (
          <section>
            <h2 className="text-[10.5pt] font-bold uppercase tracking-[0.04em] text-black border-b border-black pb-0.5 mb-1.5">
              Skills
            </h2>
            <p className="text-[10pt] leading-[1.35] text-black whitespace-pre-line">
              {skills.trim()}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
