"use client";

import React from "react";
import { normalizeDisplayUrl } from "@/lib/resumeValidation";
import { DEFAULT_SECTION_ORDER, PaperSize, ResumeContent, SectionKey } from "@/types";

interface ResumeSheetProps {
  content: ResumeContent;
  templateId: string;
  paperSize?: PaperSize;
  atsSafeMode?: boolean;
  sectionOrder?: SectionKey[];
}

interface TemplateVisualStyle {
  primary: string;
  accent: string;
  serif: boolean;
  centeredHeader: boolean;
  headerBand: boolean;
  twoColumnVisual: boolean;
  pillSkills: boolean;
  leftAccentBar: boolean;
}

const STYLES: Record<string, TemplateVisualStyle> = {
  "modern-professional": {
    primary: "#1D2226",
    accent: "#0A66C2",
    serif: false,
    centeredHeader: false,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: true,
    leftAccentBar: true,
  },
  "minimal-ats": {
    primary: "#0F172A",
    accent: "#0F172A",
    serif: false,
    centeredHeader: false,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: false,
    leftAccentBar: false,
  },
  "software-developer": {
    primary: "#0F172A",
    accent: "#0A66C2",
    serif: false,
    centeredHeader: false,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: true,
    leftAccentBar: false,
  },
  executive: {
    primary: "#101B35",
    accent: "#1E3A8A",
    serif: true,
    centeredHeader: true,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: false,
    leftAccentBar: false,
  },
  "fresh-graduate": {
    primary: "#0F172A",
    accent: "#0284C7",
    serif: false,
    centeredHeader: false,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: true,
    leftAccentBar: false,
  },
  "creative-professional": {
    primary: "#0A66C2",
    accent: "#0077B5",
    serif: false,
    centeredHeader: false,
    headerBand: true,
    twoColumnVisual: true,
    pillSkills: true,
    leftAccentBar: false,
  },
  "technical-engineer": {
    primary: "#111827",
    accent: "#1D4ED8",
    serif: false,
    centeredHeader: false,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: true,
    leftAccentBar: true,
  },
  "corporate-classic": {
    primary: "#111827",
    accent: "#334155",
    serif: true,
    centeredHeader: true,
    headerBand: false,
    twoColumnVisual: false,
    pillSkills: false,
    leftAccentBar: false,
  },
};

const HEADING_TITLES: Record<SectionKey, string> = {
  personal_info: "CONTACT INFORMATION",
  professional_summary: "PROFESSIONAL SUMMARY",
  work_experience: "EXPERIENCE",
  education: "EDUCATION",
  technical_skills: "SKILLS",
  projects: "PROJECTS",
  certifications: "CERTIFICATIONS",
  achievements: "ACHIEVEMENTS",
  languages: "LANGUAGES",
  additional_info: "ADDITIONAL INFORMATION",
};

function cleanLinkLabel(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

export function ResumeSheet({
  content,
  templateId,
  paperSize = "A4",
  atsSafeMode = false,
  sectionOrder = DEFAULT_SECTION_ORDER,
}: ResumeSheetProps) {
  const baseStyle = STYLES[templateId] || STYLES["modern-professional"];
  const design = content.design;
  const customAccent =
    !atsSafeMode && design?.accent_color && /^#[0-9A-Fa-f]{6}$/.test(design.accent_color)
      ? design.accent_color
      : "";

  const style: TemplateVisualStyle = atsSafeMode
    ? {
        primary: "#0F172A",
        accent: "#0F172A",
        serif: false,
        centeredHeader: false,
        headerBand: false,
        twoColumnVisual: false,
        pillSkills: false,
        leftAccentBar: false,
      }
    : customAccent
    ? {
        ...baseStyle,
        primary: baseStyle.headerBand ? customAccent : baseStyle.primary,
        accent: customAccent,
      }
    : baseStyle;

  const useSerif = atsSafeMode
    ? false
    : design?.font_family === "serif"
    ? true
    : design?.font_family === "sans"
    ? false
    : style.serif;

  const density = atsSafeMode ? "standard" : design?.density || "standard";
  const hiddenSet = new Set<SectionKey>(design?.hidden_sections || []);
  const visibleSections = sectionOrder.filter((k) => !hiddenSet.has(k));

  const paddingX = density === "compact" ? "px-7" : density === "relaxed" ? "px-10" : "px-9";
  const headingMargin =
    density === "compact" ? "mb-1.5 mt-3" : density === "relaxed" ? "mb-2.5 mt-5" : "mb-2 mt-4";
  const itemSpacing =
    density === "compact" ? "space-y-2" : density === "relaxed" ? "space-y-4" : "space-y-3";
  const bodyLeading = density === "compact" ? "leading-snug" : "leading-relaxed";

  const p = content.personal_info;
  const showPhoto = Boolean(p.profile_photo && !atsSafeMode && design?.show_photo !== false);
  const photoShapeClass = design?.photo_shape === "rounded" ? "rounded-xl" : "rounded-full";

  const basicContacts = [p.email, p.phone, p.location].filter(Boolean);
  const socialLinks = [
    p.linkedin ? { label: "LinkedIn", value: p.linkedin } : null,
    p.github ? { label: "GitHub", value: p.github } : null,
    p.portfolio ? { label: "Portfolio", value: p.portfolio } : null,
    p.website ? { label: "Website", value: p.website } : null,
  ].filter(Boolean) as Array<{ label: string; value: string }>;

  const aspectClass =
    paperSize === "A4" ? "min-h-[1060px] w-full max-w-[794px]" : "min-h-[1000px] w-full max-w-[816px]";

  const renderSectionHeading = (key: SectionKey) => (
    <div className={`${headingMargin} flex items-center gap-2 border-b border-slate-200 pb-1`}>
      {style.leftAccentBar && (
        <span
          className="inline-block h-3.5 w-1 rounded-full"
          style={{ backgroundColor: style.accent }}
        />
      )}
      <h2
        className="text-[11px] font-bold tracking-[0.09em]"
        style={{ color: style.accent }}
      >
        {HEADING_TITLES[key]}
      </h2>
    </div>
  );

  const renderSection = (key: SectionKey) => {
    switch (key) {
      case "personal_info":
        return null;
      case "professional_summary":
        if (!content.professional_summary?.trim()) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <p className={`whitespace-pre-line text-[12px] ${bodyLeading} text-slate-800`}>
              {content.professional_summary}
            </p>
          </section>
        );
      case "work_experience": {
        const items = (content.work_experience || []).filter(
          (e) => e.job_title.trim() || e.company.trim() || e.bullets.some((b) => b.trim())
        );
        if (!items.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <div className={itemSpacing}>
              {items.map((exp) => {
                const dates = `${exp.start_date} - ${exp.is_current ? "Present" : exp.end_date}`.replace(
                  /^ - | - $/g,
                  ""
                );
                return (
                  <div key={exp.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="text-[13px] font-bold text-slate-900">
                        {exp.job_title || "Role Title"}
                        {exp.company ? (
                          <span className="font-semibold text-slate-700"> — {exp.company}</span>
                        ) : null}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {[exp.location, dates].filter(Boolean).join(" • ")}
                      </div>
                    </div>
                    {exp.bullets?.some((b) => b.trim()) && (
                      <ul className={`mt-1 list-disc space-y-1 pl-4 text-[11.8px] ${bodyLeading} text-slate-800`}>
                        {exp.bullets
                          .filter((b) => b.trim())
                          .map((bullet, idx) => (
                            <li key={idx}>{bullet}</li>
                          ))}
                      </ul>
                    )}
                    {exp.technologies?.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-600">
                        <span className="font-semibold">Technologies:</span>{" "}
                        {exp.technologies.join(", ")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      }
      case "education": {
        const items = (content.education || []).filter(
          (e) => e.degree.trim() || e.institution.trim() || e.gpa.trim() || e.end_date.trim()
        );
        if (!items.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <div className="space-y-2.5">
              {items.map((edu) => {
                const dates = `${edu.start_date} - ${edu.end_date}`.replace(/^ - | - $/g, "");
                return (
                  <div key={edu.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="text-[13px] font-bold text-slate-900">
                        {edu.degree || "Degree"}
                        {edu.institution ? (
                          <span className="font-semibold text-slate-700"> — {edu.institution}</span>
                        ) : null}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {[edu.location, dates].filter(Boolean).join(" • ")}
                      </div>
                    </div>
                    {(edu.gpa || edu.honors || edu.coursework) && (
                      <p className="mt-0.5 text-[11.5px] text-slate-700">
                        {[
                          edu.gpa ? `CGPA: ${edu.gpa}` : "",
                          edu.honors,
                          edu.coursework ? `Coursework: ${edu.coursework}` : "",
                        ]
                          .filter(Boolean)
                          .join(" | ")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      }
      case "technical_skills": {
        const nonEmpty = (content.technical_skills || []).filter((c) => c.skills?.length > 0);
        if (!nonEmpty.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <div className="space-y-1.5 text-[11.8px] text-slate-800">
              {nonEmpty.map((cat) => (
                <div key={cat.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-bold text-slate-900">{cat.category_name}:</span>
                  {style.pillSkills ? (
                    <span className="inline-flex flex-wrap gap-1 align-middle">
                      {cat.skills.map((sk, idx) => (
                        <span
                          key={idx}
                          className="rounded border px-1.5 py-0.5 text-[10.5px] font-medium"
                          style={{
                            borderColor: `${style.accent}33`,
                            backgroundColor: `${style.accent}0D`,
                            color: style.primary,
                          }}
                        >
                          {sk}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span>{cat.skills.join(", ")}</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }
      case "projects": {
        const items = (content.projects || []).filter(
          (pr) => pr.name.trim() || pr.description.trim() || pr.technologies.length > 0
        );
        if (!items.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <div className="space-y-2.5">
              {items.map((proj) => (
                <div key={proj.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="text-[13px] font-bold text-slate-900">
                      {proj.name || "Project"}
                      {proj.role ? (
                        <span className="font-normal text-slate-600"> | {proj.role}</span>
                      ) : null}
                    </div>
                    {proj.url && (
                      <a
                        href={normalizeDisplayUrl(proj.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium underline-offset-2 hover:underline"
                        style={{ color: style.accent }}
                      >
                        {cleanLinkLabel(proj.url)}
                      </a>
                    )}
                  </div>
                  {proj.description && (
                    <p className="mt-0.5 text-[11.8px] leading-relaxed text-slate-800">
                      {proj.description}
                    </p>
                  )}
                  {proj.highlights?.some((h) => h.trim()) && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.8px] text-slate-800">
                      {proj.highlights
                        .filter((h) => h.trim())
                        .map((h, idx) => (
                          <li key={idx}>{h}</li>
                        ))}
                    </ul>
                  )}
                  {proj.technologies?.length > 0 && (
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      <span className="font-semibold">Technologies:</span>{" "}
                      {proj.technologies.join(", ")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }
      case "certifications": {
        const items = (content.certifications || []).filter((c) => c.name.trim());
        if (!items.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <ul className="list-disc space-y-1 pl-4 text-[11.8px] text-slate-800">
              {items.map((cert) => (
                <li key={cert.id}>
                  <span className="font-semibold text-slate-900">{cert.name}</span>
                  {cert.issuer ? ` — ${cert.issuer}` : ""}
                  {cert.issue_date ? ` (${cert.issue_date})` : ""}
                  {cert.credential_id ? ` • ID: ${cert.credential_id}` : ""}
                </li>
              ))}
            </ul>
          </section>
        );
      }
      case "achievements": {
        const items = (content.achievements || []).filter((a) => a.title.trim());
        if (!items.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <ul className="list-disc space-y-1 pl-4 text-[11.8px] text-slate-800">
              {items.map((ach) => (
                <li key={ach.id}>
                  <span className="font-semibold">{ach.title}</span>
                  {ach.issuer ? ` — ${ach.issuer}` : ""}
                  {ach.date ? ` (${ach.date})` : ""}
                  {ach.description ? `: ${ach.description}` : ""}
                </li>
              ))}
            </ul>
          </section>
        );
      }
      case "languages": {
        const items = (content.languages || []).filter((l) => l.language.trim());
        if (!items.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <p className="text-[11.8px] text-slate-800">
              {items.map((l) => `${l.language} (${l.proficiency})`).join("  •  ")}
            </p>
          </section>
        );
      }
      case "additional_info": {
        const add = content.additional_info;
        const rows = [
          add?.volunteer ? `Volunteer: ${add.volunteer}` : "",
          add?.publications ? `Publications: ${add.publications}` : "",
          add?.interests ? `Interests: ${add.interests}` : "",
          add?.awards_note ? `Awards: ${add.awards_note}` : "",
          add?.availability ? `Availability: ${add.availability}` : "",
          add?.custom_notes || "",
        ].filter(Boolean);
        if (!rows.length) return null;
        return (
          <section key={key}>
            {renderSectionHeading(key)}
            <div className="space-y-1 text-[11.8px] text-slate-800">
              {rows.map((r, i) => (
                <p key={i}>{r}</p>
              ))}
            </div>
          </section>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div
      className={`print-only-sheet mx-auto overflow-hidden rounded-sm bg-white text-slate-900 shadow-lg ring-1 ring-slate-200 ${aspectClass} ${
        useSerif ? "font-serif" : "font-sans"
      }`}
    >
      {/* Top Header */}
      {style.headerBand ? (
        <div
          className={`${paddingX} ${density === "compact" ? "py-4" : density === "relaxed" ? "py-7" : "py-6"} text-white`}
          style={{
            background: customAccent
              ? `linear-gradient(135deg, ${customAccent} 0%, #0F172A 140%)`
              : `linear-gradient(135deg, #004182 0%, ${style.primary} 100%)`,
          }}
        >
          <div className="flex flex-wrap items-center gap-5">
            {showPhoto && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.profile_photo}
                alt={p.full_name || "Profile"}
                className={`h-20 w-20 shrink-0 ${photoShapeClass} border-2 border-white/80 object-cover shadow-md`}
              />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {p.full_name || "Your Full Name"}
              </h1>
              {p.target_title && (
                <p className="mt-0.5 text-sm font-semibold text-blue-100">{p.target_title}</p>
              )}
              {basicContacts.length > 0 && (
                <p className="mt-2 text-xs text-white/90">{basicContacts.join("  •  ")}</p>
              )}
              {socialLinks.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-blue-100">
                  {socialLinks.map((lnk) => (
                    <a
                      key={lnk.label}
                      href={normalizeDisplayUrl(lnk.value)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-white/40 underline-offset-2 hover:text-white"
                    >
                      {lnk.label}: {cleanLinkLabel(lnk.value)}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`${paddingX} ${density === "compact" ? "pb-2 pt-5" : density === "relaxed" ? "pb-4 pt-9" : "pb-3 pt-8"} ${
            style.centeredHeader ? "text-center" : "text-left"
          }`}
        >
          <div
            className={`flex items-center gap-5 ${
              style.centeredHeader ? "flex-col text-center" : "flex-row"
            }`}
          >
            {showPhoto && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.profile_photo}
                alt={p.full_name || "Profile"}
                className={`h-20 w-20 shrink-0 ${photoShapeClass} border-2 object-cover shadow-xs`}
                style={{ borderColor: style.accent }}
              />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight" style={{ color: style.primary }}>
                {p.full_name || "Your Full Name"}
              </h1>
              {p.target_title && (
                <p className="mt-0.5 text-sm font-semibold" style={{ color: style.accent }}>
                  {p.target_title}
                </p>
              )}
              {basicContacts.length > 0 && (
                <p className="mt-1.5 text-[11.5px] text-slate-600">
                  {basicContacts.join("  |  ")}
                </p>
              )}
              {socialLinks.length > 0 && (
                <div
                  className={`mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] ${
                    style.centeredHeader ? "justify-center" : "justify-start"
                  }`}
                >
                  {socialLinks.map((lnk) => (
                    <a
                      key={lnk.label}
                      href={normalizeDisplayUrl(lnk.value)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium hover:underline"
                      style={{ color: style.accent }}
                    >
                      {lnk.label}: {cleanLinkLabel(lnk.value)}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="mt-3.5 h-[2px] w-full" style={{ backgroundColor: style.accent }} />
        </div>
      )}

      {/* Body Sections */}
      <div className={`${paddingX} ${density === "compact" ? "pb-6 pt-0.5" : density === "relaxed" ? "pb-10 pt-2" : "pb-9 pt-1"}`}>
        {style.twoColumnVisual && !atsSafeMode ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="md:col-span-2">
              {visibleSections
                .filter((k) =>
                  ["professional_summary", "work_experience", "projects", "achievements"].includes(k)
                )
                .map((k) => renderSection(k))}
            </div>
            <div className="border-t border-slate-200 pt-2 md:border-l md:border-t-0 md:pl-5 md:pt-0">
              {visibleSections
                .filter((k) =>
                  [
                    "technical_skills",
                    "education",
                    "certifications",
                    "languages",
                    "additional_info",
                  ].includes(k)
                )
                .map((k) => renderSection(k))}
            </div>
          </div>
        ) : (
          <div>{visibleSections.map((k) => renderSection(k))}</div>
        )}
      </div>
    </div>
  );
}
