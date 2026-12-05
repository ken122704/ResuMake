import React from "react";
import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  type ResumeContent,
  formatDisplayUrl,
  normalizeHref,
  parseBulletLines,
} from "@/types/resume";

const BLACK = "#000000";

const styles = StyleSheet.create({
  page: {
    backgroundColor: "#FFFFFF",
    color: BLACK,
    fontFamily: "Times-Roman",
    fontSize: 10.5,
    lineHeight: 1.35,
    paddingTop: 34,
    paddingBottom: 34,
    paddingHorizontal: 40,
  },
  header: {
    textAlign: "center",
    marginBottom: 12,
  },
  name: {
    fontFamily: "Times-Bold",
    fontSize: 18,
    color: BLACK,
    marginBottom: 4,
  },
  contactRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    fontSize: 10,
    color: BLACK,
  },
  contactSeparator: {
    marginHorizontal: 5,
    color: BLACK,
  },
  link: {
    color: BLACK,
    textDecoration: "none",
  },
  section: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: "Times-Bold",
    fontSize: 10.5,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: BLACK,
    borderBottomWidth: 1,
    borderBottomColor: BLACK,
    borderBottomStyle: "solid",
    paddingBottom: 2,
    marginBottom: 5,
  },
  entry: {
    marginBottom: 7,
  },
  entryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  entryTitle: {
    fontFamily: "Times-Bold",
    fontSize: 10.5,
    color: BLACK,
  },
  entryTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    flexShrink: 1,
    paddingRight: 8,
  },
  entryDate: {
    fontFamily: "Times-Roman",
    fontSize: 10,
    color: BLACK,
  },
  entrySubtitle: {
    fontFamily: "Times-Italic",
    fontSize: 10,
    color: BLACK,
    marginTop: 1,
  },
  projectLink: {
    fontFamily: "Times-Roman",
    fontSize: 9.5,
    color: BLACK,
    textDecoration: "none",
  },
  bulletList: {
    marginTop: 3,
    paddingLeft: 12,
  },
  bulletRow: {
    flexDirection: "row",
    marginBottom: 2,
  },
  bulletSymbol: {
    width: 10,
    fontSize: 10,
    color: BLACK,
  },
  bulletText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 1.3,
    color: BLACK,
  },
  skillsText: {
    fontSize: 10,
    lineHeight: 1.35,
    color: BLACK,
  },
});

export interface ResumePdfDocumentProps {
  resume: ResumeContent;
}

export function ResumePdfDocument({ resume }: ResumePdfDocumentProps) {
  const { personalDetails, experiences, projects, educations, skills } = resume;

  const contactItems: Array<{ key: string; label: string; href?: string }> = [];
  if (personalDetails.email?.trim()) {
    contactItems.push({ key: "email", label: personalDetails.email.trim() });
  }
  if (personalDetails.phone?.trim()) {
    contactItems.push({ key: "phone", label: personalDetails.phone.trim() });
  }
  if (personalDetails.location?.trim()) {
    contactItems.push({ key: "location", label: personalDetails.location.trim() });
  }
  if (personalDetails.profileLink?.trim()) {
    contactItems.push({
      key: "profileLink",
      label: formatDisplayUrl(personalDetails.profileLink),
      href: normalizeHref(personalDetails.profileLink),
    });
  }

  const validExperiences = experiences.filter(
    (exp) => exp.company.trim() || exp.position.trim() || exp.description.trim()
  );
  const validProjects = projects.filter(
    (proj) => proj.name.trim() || proj.technologies.trim() || proj.description.trim()
  );
  const validEducations = educations.filter(
    (edu) => edu.school.trim() || edu.degree.trim()
  );

  return (
    <Document title={resume.title || "Resume"} author={personalDetails.fullName || ""}>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.name}>
            {personalDetails.fullName?.trim() || "Your Name"}
          </Text>
          {contactItems.length > 0 && (
            <View style={styles.contactRow}>
              {contactItems.map((item, idx) => (
                <React.Fragment key={item.key}>
                  {idx > 0 && <Text style={styles.contactSeparator}>|</Text>}
                  {item.href ? (
                    <Link src={item.href} style={styles.link}>
                      {item.label}
                    </Link>
                  ) : (
                    <Text>{item.label}</Text>
                  )}
                </React.Fragment>
              ))}
            </View>
          )}
        </View>

        {/* Experience */}
        {validExperiences.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Experience</Text>
            {validExperiences.map((exp) => {
              const bullets = parseBulletLines(exp.description);
              const dateRange = [exp.startDate.trim(), exp.endDate.trim()]
                .filter(Boolean)
                .join(" - ");

              return (
                <View key={exp.id} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryTitle}>{exp.position}</Text>
                    {dateRange ? <Text style={styles.entryDate}>{dateRange}</Text> : null}
                  </View>
                  {exp.company.trim() ? (
                    <Text style={styles.entrySubtitle}>{exp.company}</Text>
                  ) : null}
                  {bullets.length > 0 && (
                    <View style={styles.bulletList}>
                      {bullets.map((bullet, idx) => (
                        <View key={idx} style={styles.bulletRow}>
                          <Text style={styles.bulletSymbol}>•</Text>
                          <Text style={styles.bulletText}>{bullet}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* Projects */}
        {validProjects.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Projects</Text>
            {validProjects.map((proj) => {
              const bullets = parseBulletLines(proj.description);

              return (
                <View key={proj.id} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <View style={styles.entryTitleRow}>
                      <Text style={styles.entryTitle}>{proj.name}</Text>
                      {proj.technologies.trim() ? (
                        <Text style={styles.entrySubtitle}>
                          {proj.name.trim() ? " | " : ""}
                          {proj.technologies}
                        </Text>
                      ) : null}
                    </View>
                    {proj.link.trim() ? (
                      <Link src={normalizeHref(proj.link)} style={styles.projectLink}>
                        {formatDisplayUrl(proj.link)}
                      </Link>
                    ) : null}
                  </View>
                  {bullets.length > 0 && (
                    <View style={styles.bulletList}>
                      {bullets.map((bullet, idx) => (
                        <View key={idx} style={styles.bulletRow}>
                          <Text style={styles.bulletSymbol}>•</Text>
                          <Text style={styles.bulletText}>{bullet}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* Education */}
        {validEducations.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Education</Text>
            {validEducations.map((edu) => {
              const dateRange = [edu.startDate.trim(), edu.endDate.trim()]
                .filter(Boolean)
                .join(" - ");

              return (
                <View key={edu.id} style={styles.entry} wrap={false}>
                  <View style={styles.entryHeader}>
                    <Text style={styles.entryTitle}>{edu.school}</Text>
                    {dateRange ? <Text style={styles.entryDate}>{dateRange}</Text> : null}
                  </View>
                  {edu.degree.trim() ? (
                    <Text style={styles.entrySubtitle}>{edu.degree}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        {/* Skills */}
        {skills?.trim() ? (
          <View style={styles.section} wrap={false}>
            <Text style={styles.sectionTitle}>Skills</Text>
            <Text style={styles.skillsText}>{skills.trim()}</Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
